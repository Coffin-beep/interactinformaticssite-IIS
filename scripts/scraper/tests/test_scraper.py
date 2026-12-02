"""Offline unit tests for parsing and normalization; no source website is contacted."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRAPER_DIR = Path(__file__).resolve().parents[1]
if str(SCRAPER_DIR) not in sys.path:
    sys.path.insert(0, str(SCRAPER_DIR))

from unittest.mock import patch

import main as scraper_main
from catalog_numbers import assign_catalog_numbers, preserve_catalog_numbers
from normalizer import TaskNormalizer
from parsers.common import extract_task_records
from parsers.polyakov import PolyakovParser, extract_saved_page_url
from utils import load_checkpoint, save_checkpoint


SAVED_POLYAKOV_HTML = """<!doctype html>
<!-- saved from url=(0089)https://kpolyakov.spb.ru/school/ege/gen.php?action=viewAllEgeNo&egeId=1 -->
<html><body>
<input type="hidden" id="imagePath" value="../../cms/images/">
<input type="hidden" id="filePath" value="../../cms/files/">
<table class="vartopic"><tbody>
  <tr>
    <td class="egeno">1</td>
    <td class="topicview">
      <script>document.write('(№ 9999) generated script text must not be used');</script>
      (№&nbsp;9043) (Открытый вариант-2026)
      На рисунке справа схема дорог изображена в виде графа.
      <img src="9043.gif" alt="Граф дорог">
      Определите протяженность дороги из пункта В в пункт Д.
    </td>
  </tr>
  <tr>
    <td class="egeno">1</td>
    <td class="topicview">
      (№&nbsp;8145) (Открытый вариант-2025)
      На графе указаны дороги, а таблица содержит обозначения для пунктов.
      <table><tr><th>Пункт</th><th>A</th></tr><tr><td>A</td><td>—</td></tr></table>
      <img src="8145.gif">
      Определите, какие номера в таблице могут соответствовать пунктам A и B.
      <a href="data.txt">файл с данными</a>
    </td>
  </tr>
</tbody></table>
</body></html>
"""


class NormalizerTests(unittest.TestCase):
    def test_normalizer_fills_optional_fields_and_uses_iso_timestamp(self) -> None:
        records = TaskNormalizer().normalize(
            [
                {
                    "task_number": "3",
                    "condition": "Демонстрационное условие задачи.",
                    "difficulty": "легкий",
                }
            ],
            source="test-source",
        )
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["source"], "test-source")
        self.assertEqual(records[0]["task_number"], 3)
        self.assertEqual(records[0]["difficulty"], "easy")
        self.assertIsNone(records[0]["answer"])
        self.assertIsNone(records[0]["image_url"])
        self.assertEqual(records[0]["media_refs"], [])
        self.assertTrue(records[0]["parsed_at"].endswith("Z"))

    def test_normalizer_preserves_catalog_number_and_asset_metadata(self) -> None:
        records = TaskNormalizer().normalize(
            [{
                "external_id": "polyakov:9043",
                "catalog_number": "17",
                "task_number": 1,
                "condition": "Условие с прикреплённой иллюстрацией и достаточным текстом.",
                "image_url": "https://kpolyakov.spb.ru/cms/images/9043.gif",
                "media_refs": [{
                    "kind": "image",
                    "filename": "9043.gif",
                    "saved_path": "./page_files/9043.gif",
                    "source_path": "../../cms/images/9043.gif",
                    "source_url": "https://kpolyakov.spb.ru/cms/images/9043.gif",
                    "alt": "Граф дорог",
                }],
            }],
            source="kpolyakov",
        )
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["catalog_number"], 17)
        self.assertEqual(records[0]["task_number"], 1)
        self.assertEqual(records[0]["image_url"], "https://kpolyakov.spb.ru/cms/images/9043.gif")
        self.assertEqual(records[0]["media_refs"][0]["filename"], "9043.gif")
        self.assertEqual(records[0]["media_refs"][0]["kind"], "image")

    def test_normalizer_skips_missing_statement_and_invalid_task_number(self) -> None:
        records = TaskNormalizer().normalize(
            [
                {"task_number": 2},
                {"task_number": "not-a-number", "condition": "Условие"},
            ],
            source="test-source",
        )
        self.assertEqual(records, [])

    def test_normalizer_rejects_numbers_outside_ege_range(self) -> None:
        records = TaskNormalizer().normalize(
            [{"task_number": 28, "condition": "Условие с достаточным текстом."}],
            source="test-source",
        )
        self.assertEqual(records, [])


class HtmlExtractionTests(unittest.TestCase):
    def test_extracts_labeled_answer_and_solution_from_simple_html(self) -> None:
        html = """
        <html><body>
          <article class="ege-task" id="task-2">
            <h2>Задание № 2</h2>
            <p>Найдите количество строк таблицы истинности функции F.</p>
            <p>Тема: логические выражения.</p>
            <p>Ответ: 4</p>
            <p>Решение: переберите все возможные наборы.</p>
          </article>
        </body></html>
        """
        records = extract_task_records(html, "test-source", "https://example.test/ege")
        self.assertEqual(len(records), 1)
        record = records[0]
        self.assertEqual(record["task_number"], 2)
        self.assertEqual(record["topic"], "логические выражения")
        self.assertEqual(record["answer"], "4")
        self.assertIn("переберите", record["solution_draft"] or "")
        self.assertIsNone(record["raw_html"])

    def test_preserves_html_tables_as_aligned_pipe_table_conditions(self) -> None:
        html = """
        <html><body>
          <article class="task" id="task-1">
            <h2>Задание № 1</h2>
            <p>Найдите количество дорог по данным таблицы.</p>
            <table>
              <thead><tr><th>Пункт</th><th align="center">A</th><th> B </th></tr></thead>
              <tbody><tr><td>A</td><td>—</td><td>2</td></tr><tr><td>B</td><td>2</td><td>—</td></tr></tbody>
            </table>
          </article>
        </body></html>
        """
        records = extract_task_records(html, "test-source", "https://example.test/ege/1")
        self.assertEqual(len(records), 1)
        condition = records[0]["condition"]
        self.assertIn("| Пункт | A | B |", condition)
        self.assertIn("| --- | :---: | --- |", condition)
        self.assertIn("| A | — | 2 |", condition)

    def test_ignores_page_without_explicit_exam_task_number(self) -> None:
        html = "<html><body><article><h2>Алгоритм</h2><p>Обычный текст.</p></article></body></html>"
        self.assertEqual(extract_task_records(html, "test-source", "https://example.test/"), [])

    def test_keeps_distinct_variants_with_the_same_exam_number(self) -> None:
        html = """
        <html><body><div class="task-list">
          <article class="task"><h2>Задание № 5</h2><p>Вариант A: вычислите 2 в степени 5 и запишите ответ.</p></article>
          <article class="task"><h2>Задание № 5</h2><p>Вариант B: вычислите 3 в степени 4 и запишите ответ.</p></article>
        </div></body></html>
        """
        records = extract_task_records(html, "test-source", "https://example.test/")
        self.assertEqual(len(records), 2)
        self.assertEqual({record["task_number"] for record in records}, {5})
        self.assertEqual(len({record["external_id"] for record in records}), 2)


class PolyakovSavedHtmlTests(unittest.TestCase):
    def test_parses_polyakov_variants_by_official_number_and_source_id_offline(self) -> None:
        parser = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm")
        with patch("parsers.polyakov.make_request") as make_request:
            records = parser.parse_html(SAVED_POLYAKOV_HTML)
        make_request.assert_not_called()

        self.assertEqual(extract_saved_page_url(SAVED_POLYAKOV_HTML),
                         "https://kpolyakov.spb.ru/school/ege/gen.php?action=viewAllEgeNo&egeId=1")
        self.assertEqual(len(records), 2)
        by_id = {record["external_id"]: record for record in records}
        self.assertEqual(set(by_id), {"9043", "8145"})
        self.assertEqual({record["task_number"] for record in records}, {1})
        self.assertEqual({record["difficulty"] for record in records}, {"medium"})
        self.assertTrue(all(record["parsed_at"].endswith("Z") for record in records))
        self.assertEqual(by_id["9043"]["variant_label"], "Открытый вариант-2026")
        self.assertEqual(by_id["9043"]["variant_type"], "graph-distance")
        self.assertEqual(by_id["8145"]["variant_label"], "Открытый вариант-2025")
        self.assertEqual(by_id["8145"]["variant_type"], "graph-table-mapping")
        self.assertIn("| Пункт | A |", by_id["8145"]["condition"])
        self.assertIn("[Иллюстрация: Граф дорог]", by_id["9043"]["condition"])
        self.assertNotIn("generated script text", by_id["9043"]["condition"])
        self.assertEqual(by_id["9043"]["image_url"], "https://kpolyakov.spb.ru/cms/images/9043.gif")
        self.assertEqual(by_id["9043"]["media_refs"][0]["source_url"],
                         "https://kpolyakov.spb.ru/cms/images/9043.gif")
        self.assertEqual(by_id["8145"]["media_refs"][1]["kind"], "file")
        self.assertEqual(by_id["8145"]["media_refs"][1]["source_url"],
                         "https://kpolyakov.spb.ru/cms/files/data.txt")

    def test_saved_page_can_be_filtered_by_official_number_and_rejects_other_hosts(self) -> None:
        parser = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm")
        self.assertEqual(parser.parse_html(SAVED_POLYAKOV_HTML, task_number=2), [])
        with self.assertRaises(ValueError):
            parser.parse_html(SAVED_POLYAKOV_HTML, page_url="https://example.test/saved.html")
        with self.assertRaises(ValueError):
            parser.parse_html(SAVED_POLYAKOV_HTML, task_number=28)

    def test_extracts_answers_from_answer_table_and_bottom_answer_section(self) -> None:
        html = SAVED_POLYAKOV_HTML.replace(
            "</body>",
            """
            <section id="answer-key">
              <h2>Ответы</h2>
              <table>
                <tr><th>Вариант</th><th>Ответ</th></tr>
                <tr><td>9043</td><td>14</td></tr>
              </table>
              <p>Вариант № 8145 — 7</p>
              <p>Вариант № 1234 — 99</p>
            </section>
            </body>
            """,
        )
        records = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm").parse_html(html)
        answers = {record["external_id"]: record["answer"] for record in records}
        self.assertEqual(answers["9043"], "14")
        self.assertEqual(answers["8145"], "7")

    def test_reads_an_answer_next_to_its_variant_without_leaking_it_into_condition(self) -> None:
        html = SAVED_POLYAKOV_HTML.replace(
            "Определите протяженность дороги из пункта В в пункт Д.",
            "Определите протяженность дороги из пункта В в пункт Д.<br/>Ответ: 12",
        )
        records = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm").parse_html(html)
        record = next(item for item in records if item["external_id"] == "9043")
        self.assertEqual(record["answer"], "12")
        self.assertNotIn("Ответ: 12", record["condition"])

    def test_parses_compact_answer_key_with_multiple_variant_ids(self) -> None:
        html = SAVED_POLYAKOV_HTML.replace(
            "</body>",
            "<div class='answers'><h2>Ответы</h2><p>Ответы: 9043 — 14; 8145 — 7</p></div></body>",
        )
        records = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm").parse_html(html)
        answers = {record["external_id"]: record["answer"] for record in records}
        self.assertEqual(answers["9043"], "14")
        self.assertEqual(answers["8145"], "7")

    def test_missing_image_logs_warning_and_keeps_statement_and_null_image_url(self) -> None:
        html = SAVED_POLYAKOV_HTML.replace('<img src="9043.gif" alt="Граф дорог">', "")
        with self.assertLogs("parsers.polyakov", level="WARNING") as captured:
            records = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm").parse_html(html)
        record = next(item for item in records if item["external_id"] == "9043")
        self.assertIsNone(record["image_url"])
        self.assertIn("Определите протяженность дороги", record["condition"])
        self.assertTrue(any("No image found for variant 9043" in message for message in captured.output))

    def test_reconstructs_document_write_html_without_executing_javascript(self) -> None:
        html = """<html><body>
        <input type="hidden" id="imagePath" value="../../cms/images/">
        <table class="vartopic"><tr>
          <td class="egeno">1</td>
          <td class="topicview"><script>
            document.write('(№&nbsp;9043) ');
            document.write(changeImageFilePath('(Открытый вариант-2026) На рисунке показана схема дорог.<br/><img src="9043.gif">Определите длину дороги по таблице и запишите ответ.'));
          </script></td>
        </tr></table></body></html>"""
        record = PolyakovParser("https://kpolyakov.spb.ru/school/ege.htm").parse_html(
            html,
            page_url="https://kpolyakov.spb.ru/school/ege/gen.php?action=viewAllEgeNo&egeId=1",
        )[0]
        self.assertEqual(record["external_id"], "9043")
        self.assertEqual(record["image_url"], "https://kpolyakov.spb.ru/cms/images/9043.gif")
        self.assertIn("Определите длину дороги", record["condition"])

    def test_distinct_source_ids_survive_even_when_statement_text_matches(self) -> None:
        condition = "Одинаковое условие варианта для проверки различий по исходным идентификаторам."
        records = PolyakovParser._deduplicate([
            {"source_task_id": "10", "external_id": "10", "task_number": 1, "condition": condition},
            {"source_task_id": "11", "external_id": "11", "task_number": 1, "condition": condition},
            {"source_task_id": "10", "external_id": "10", "task_number": 1, "condition": condition},
        ])
        self.assertEqual({record["external_id"] for record in records}, {"10", "11"})


class CatalogNumberTests(unittest.TestCase):
    def test_assignment_keeps_existing_numbers_and_fills_new_variants(self) -> None:
        records = [
            {"source": "kpolyakov", "external_id": "9043", "catalog_number": 12},
            {"source": "kpolyakov", "external_id": "8145", "catalog_number": None},
            {"source": "fipi", "external_id": "task-1", "catalog_number": 20},
        ]
        assigned = assign_catalog_numbers(records)
        self.assertEqual([record["catalog_number"] for record in assigned], [12, 21, 20])

    def test_refresh_keeps_same_variations_catalog_number(self) -> None:
        existing = [{"source": "kpolyakov", "external_id": "9043", "catalog_number": 7}]
        incoming = [{"source": "kpolyakov", "external_id": "9043", "catalog_number": None}]
        self.assertEqual(preserve_catalog_numbers(existing, incoming)[0]["catalog_number"], 7)


class CheckpointTests(unittest.TestCase):
    def test_checkpoint_round_trip_is_atomic_json(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "checkpoints.json"
            save_checkpoint("polyakov", "task-27", path=path)
            save_checkpoint("yandex", 12, path=path)
            self.assertEqual(load_checkpoint("polyakov", path=path), "task-27")
            self.assertEqual(load_checkpoint("yandex", path=path), "12")
            self.assertEqual(
                json.loads(path.read_text(encoding="utf-8")),
                {"polyakov": "task-27", "yandex": "12"},
            )
            save_checkpoint("polyakov", None, path=path)
            self.assertIsNone(load_checkpoint("polyakov", path=path))


class MainRunnerTests(unittest.TestCase):
    def test_no_source_data_writes_27_mock_records_and_returns_success(self) -> None:
        class EmptyParser:
            def fetch_tasks(self) -> list[dict[str, object]]:
                return []

        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "data" / "tasks.json"
            args = scraper_main._build_parser().parse_args(["--output", str(output)])
            with patch.object(scraper_main, "_select_sources", return_value=[("test", EmptyParser())]):
                result = scraper_main._run(args)

            data = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(result, 0)
            self.assertEqual(len(data), 27)
            self.assertEqual({record["source"] for record in data}, {"mock"})
            self.assertEqual([record["catalog_number"] for record in data], list(range(1, 28)))

    def test_saved_polyakov_cli_requires_a_separate_output_path(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            saved_html = Path(tmp) / "polyakov.html"
            saved_html.write_text(SAVED_POLYAKOV_HTML, encoding="utf-8")
            with self.assertRaises(SystemExit) as error:
                scraper_main.main(["--saved-polyakov-html", str(saved_html)])
            self.assertEqual(error.exception.code, 2)

    def test_saved_polyakov_cli_never_selects_live_sources_and_assigns_internal_numbers(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            saved_html = Path(tmp) / "polyakov.html"
            saved_html.write_text(SAVED_POLYAKOV_HTML, encoding="utf-8")
            output = Path(tmp) / "tasks.json"
            args = scraper_main._build_parser().parse_args([
                "--saved-polyakov-html", str(saved_html),
                "--task-number", "1",
                "--output", str(output),
            ])
            with patch.object(scraper_main, "_select_sources", side_effect=AssertionError("live parser selected")), \
                    patch("parsers.polyakov.make_request", side_effect=AssertionError("network call")):
                result = scraper_main._run(args)

            data = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(result, 0)
            self.assertEqual(len(data), 2)
            self.assertEqual({record["task_number"] for record in data}, {1})
            self.assertEqual({record["external_id"] for record in data}, {"9043", "8145"})
            self.assertEqual([record["catalog_number"] for record in data], [1, 2])

    def test_successful_source_is_saved_before_a_later_parser_fails(self) -> None:
        class SuccessfulParser:
            def fetch_tasks(self) -> list[dict[str, object]]:
                return [{
                    "external_id": "https://example.test/ege/task-1",
                    "task_number": 1,
                    "condition": "Синтетическое условие для проверки частичного сохранения.",
                    "answer": "13",
                }]

        class FailingParser:
            def fetch_tasks(self) -> list[dict[str, object]]:
                raise RuntimeError("simulated source markup failure")

        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "data" / "tasks.json"
            args = scraper_main._build_parser().parse_args(["--output", str(output)])
            patches = (
                patch.object(scraper_main, "_select_sources", return_value=[
                    ("kpolyakov", SuccessfulParser()),
                    ("yandex_ege", FailingParser()),
                ]),
                patch.object(scraper_main, "load_checkpoint", return_value=None),
                patch.object(scraper_main, "save_checkpoint"),
            )
            with patches[0], patches[1], patches[2]:
                result = scraper_main._run(args)

            data = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(result, 0)
            self.assertEqual(len(data), 1)
            self.assertEqual(data[0]["source"], "kpolyakov")
            self.assertEqual(data[0]["answer"], "13")

    def test_source_failure_retains_existing_cache_without_replacing_it_with_mocks(self) -> None:
        class EmptyParser:
            def fetch_tasks(self) -> list[dict[str, object]]:
                return []

        class FailingParser:
            def fetch_tasks(self) -> list[dict[str, object]]:
                raise RuntimeError("simulated access block")

        cached = [{
            "source": "kpolyakov",
            "external_id": "https://example.test/cached-task",
            "task_number": 1,
            "condition": "Previously saved statement.",
            "answer": "42",
        }]
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "data" / "tasks.json"
            output.parent.mkdir(parents=True)
            output.write_text(json.dumps(cached), encoding="utf-8")
            args = scraper_main._build_parser().parse_args(["--output", str(output)])
            patches = (
                patch.object(scraper_main, "_select_sources", return_value=[
                    ("kpolyakov", EmptyParser()),
                    ("yandex_ege", FailingParser()),
                ]),
                patch.object(scraper_main, "load_checkpoint", return_value=None),
            )
            with patches[0], patches[1]:
                result = scraper_main._run(args)

            self.assertEqual(result, 0)
            self.assertEqual(json.loads(output.read_text(encoding="utf-8")), cached)


if __name__ == "__main__":
    unittest.main()
