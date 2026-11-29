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
from normalizer import TaskNormalizer
from parsers.common import extract_task_records
from utils import load_checkpoint, save_checkpoint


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
        self.assertTrue(records[0]["parsed_at"].endswith("Z"))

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
