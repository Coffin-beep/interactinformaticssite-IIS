"""Parser for K. Yu. Polyakov's publicly accessible EGE index pages."""

from __future__ import annotations

import hashlib
import logging
import re
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup, NavigableString, Tag

try:
    from ..config import MAX_DETAIL_PAGES
    from ..utils import is_allowed_by_robots, make_request
    from .common import (
        discover_same_host_task_links,
        extract_answer,
        extract_condition,
        extract_task_records,
        extract_topic,
        html_fragment_to_text,
        normalize_whitespace,
    )
except ImportError:  # pragma: no cover - direct invocation from scraper folder
    from config import MAX_DETAIL_PAGES  # type: ignore[no-redef]
    from utils import is_allowed_by_robots, make_request  # type: ignore[no-redef]
    from parsers.common import (  # type: ignore[no-redef]
        discover_same_host_task_links,
        extract_answer,
        extract_condition,
        extract_task_records,
        extract_topic,
        html_fragment_to_text,
        normalize_whitespace,
    )

logger = logging.getLogger(__name__)

_SAVED_FROM_URL_RE = re.compile(
    r"saved from url=\(\d+\)(https?://[^\s<>]+?)(?:\s*-->|$)",
    re.IGNORECASE,
)
_POLYAKOV_SOURCE_ID_RE = re.compile(r"^\s*\(\s*№\s*(\d+)\s*\)\s*", re.IGNORECASE)
_VARIANT_LABEL_RE = re.compile(r"^\s*\(([^()]{1,160})\)\s*")
_DOCUMENT_WRITE_CALL_RE = re.compile(
    r"\bdocument\s*\.\s*write\s*\(\s*(?:changeImageFilePath\s*\(\s*)?",
    re.IGNORECASE,
)
_ANSWER_HEADING_RE = re.compile(
    r"^(?:(?:официальн\w*|правильн\w*|кратк\w*)\s+)?"
    r"(?:ответы?(?:\s+(?:к|для|по|на)\s+.+)?|ключи(?:\s+ответов)?)\s*[:.!]?$",
    re.IGNORECASE,
)
_ANSWER_LABEL_RE = re.compile(r"^(?:(?:официальный|правильный|краткий)\s+)?ответ(?:ы)?(?:\s*[:—–-]\s*|\s+)", re.IGNORECASE)
_ANSWER_COLUMN_RE = re.compile(r"\bответ(?:ы|а|ов)?\b", re.IGNORECASE)
_VARIANT_COLUMN_RE = re.compile(r"(?:вариант|номер|№|идентификатор|\bid\b)", re.IGNORECASE)
_ANSWER_KEY_VALUE_RE = re.compile(
    r"[\wА-Яа-яЁё.,+-]+(?:\s+[\wА-Яа-яЁё.,+-]+){0,7}",
    re.UNICODE,
)


def _read_js_string_literal(source: str, start: int) -> tuple[str, int] | None:
    """Decode one quoted JavaScript string without evaluating page scripts."""
    if start >= len(source) or source[start] not in {"'", '"'}:
        return None
    quote = source[start]
    cursor = start + 1
    chars: list[str] = []
    escapes = {"n": "\n", "r": "\r", "t": "\t", "b": "\b", "f": "\f", "v": "\v"}
    while cursor < len(source):
        char = source[cursor]
        cursor += 1
        if char == quote:
            return "".join(chars), cursor
        if char in "\r\n":
            return None
        if char != "\\":
            chars.append(char)
            continue
        if cursor >= len(source):
            break
        escaped = source[cursor]
        cursor += 1
        if escaped in escapes:
            chars.append(escapes[escaped])
        elif escaped in "\\/'\"":
            chars.append(escaped)
        elif escaped in {"\n", "\r"}:
            continue
        elif escaped == "x" and cursor + 2 <= len(source):
            digits = source[cursor : cursor + 2]
            if re.fullmatch(r"[0-9a-fA-F]{2}", digits):
                chars.append(chr(int(digits, 16)))
                cursor += 2
            else:
                chars.extend(("\\", escaped))
        elif escaped == "u" and cursor + 4 <= len(source):
            digits = source[cursor : cursor + 4]
            if re.fullmatch(r"[0-9a-fA-F]{4}", digits):
                chars.append(chr(int(digits, 16)))
                cursor += 4
            else:
                chars.extend(("\\", escaped))
        else:
            chars.append(escaped)
    return None


def _document_write_fragments(script: str) -> list[str]:
    """Recover static strings written by Polyakov's document.write calls."""
    fragments: list[str] = []
    for match in _DOCUMENT_WRITE_CALL_RE.finditer(script):
        decoded = _read_js_string_literal(script, match.end())
        if decoded is not None:
            fragments.append(decoded[0])
    return fragments


def _materialize_statement_cell(cell: Tag) -> Tag | None:
    """Use already-rendered HTML or safely reconstruct static document.write text."""
    clone = BeautifulSoup(str(cell), "html.parser").find("td")
    if not isinstance(clone, Tag):
        return None

    fragments: list[str] = []
    for script in clone.find_all("script"):
        fragments.extend(_document_write_fragments(script.get_text()))
        script.decompose()

    visible_text = html_fragment_to_text(clone)
    if _POLYAKOV_SOURCE_ID_RE.match(visible_text) and len(visible_text) >= 20:
        return clone
    if not fragments:
        return clone

    reconstructed = BeautifulSoup(f"<td>{''.join(fragments)}</td>", "html.parser").find("td")
    return reconstructed if isinstance(reconstructed, Tag) else clone


def _clean_answer(value: str) -> str | None:
    """Remove an answer label and reject empty or implausibly large values."""
    answer = normalize_whitespace(value).strip(" \t\r\n;|,")
    answer = _ANSWER_LABEL_RE.sub("", answer, count=1).strip(" \t\r\n;|,")
    return answer if answer and len(answer) <= 500 else None


def _source_id_in_text(value: str, source_ids: set[str]) -> str | None:
    """Find exactly one known Polyakov variation ID in a table cell."""
    text = normalize_whitespace(value)
    matches = [
        source_id
        for source_id in source_ids
        if re.search(rf"(?<!\d){re.escape(source_id)}(?!\d)", text)
    ]
    return matches[0] if len(matches) == 1 else None


def _parse_answer_line(
    line: str,
    source_ids: set[str],
    *,
    allow_unlabelled_value: bool,
) -> list[tuple[str, str]]:
    """Parse a single explicit or answer-key line keyed by a source variant ID."""
    text = normalize_whitespace(line).strip()
    if not text:
        return []

    # Markdown tables are emitted by the shared HTML-to-text converter.
    if "|" in text:
        cells = [cell.strip() for cell in text.strip().strip("|").split("|")]
        if len(cells) >= 2:
            source_id = _source_id_in_text(cells[0], source_ids)
            if source_id:
                answer = _clean_answer(cells[1])
                if answer and not _ANSWER_COLUMN_RE.search(cells[1]):
                    return [(source_id, answer)]

    explicit_answer_label = bool(
        re.search(r"\bответ(?:ы)?(?:\s*[:—–-]|\s+(?:для|к|по|на)\b)", text, re.I)
    )
    candidates: list[tuple[int, str, re.Match[str]]] = []
    for source_id in source_ids:
        marker = re.compile(
            rf"(?<!\d)(?:вариант(?:а|у|ом|е|ов)?\s*(?:№\s*)?|№\s*)"
            rf"{re.escape(source_id)}(?!\d)",
            re.IGNORECASE,
        )
        match = marker.search(text)
        if match is None and (explicit_answer_label or allow_unlabelled_value):
            match = re.search(rf"(?<!\d){re.escape(source_id)}(?!\d)", text)
        if match:
            candidates.append((match.start(), source_id, match))

    parsed_answers: list[tuple[str, str]] = []
    for _, source_id, match in sorted(candidates, key=lambda candidate: candidate[0]):
        prefix = text[: match.start()]
        tail = text[match.end() :]
        for other_id in source_ids:
            if other_id == source_id:
                continue
            next_key = re.compile(
                rf"(?:[;,]\s*|\s+)(?:вариант(?:а|у|ом|е|ов)?\s*(?:№\s*)?|№\s*)?"
                rf"{re.escape(other_id)}(?!\d)\s*[:—–-]",
                re.IGNORECASE,
            ).search(tail)
            if next_key:
                tail = tail[: next_key.start()]
        has_separator = bool(re.match(r"\s*[:.)—–-]", tail))
        payload = re.sub(r"^\s*[:.)—–-]+\s*", "", tail)
        payload = _ANSWER_LABEL_RE.sub("", payload, count=1).strip(" \t\r\n;|,")
        if not payload:
            continue

        if not explicit_answer_label:
            prefix_without_punctuation = re.sub(r"[\s(\[<{,:;]+", "", prefix)
            if prefix_without_punctuation or not has_separator:
                if not allow_unlabelled_value:
                    continue
            if not _ANSWER_KEY_VALUE_RE.fullmatch(payload):
                continue
        answer = _clean_answer(payload)
        if answer:
            parsed_answers.append((source_id, answer))
    return parsed_answers


def _source_id_only_line(line: str, source_ids: set[str]) -> str | None:
    """Return an ID when a line contains only a variant key such as ``№9043``."""
    text = normalize_whitespace(line).strip().strip("|").strip()
    for source_id in source_ids:
        pattern = re.compile(
            rf"^[\s(\[]*(?:вариант(?:а|у|ом|е|ов)?\s*)?(?:№\s*)?"
            rf"{re.escape(source_id)}[\s)\]]*$",
            re.IGNORECASE,
        )
        if pattern.fullmatch(text):
            return source_id
    return None


def _collect_answer_lines(
    lines: list[str],
    source_ids: set[str],
    answers: dict[str, str],
    *,
    allow_unlabelled_value: bool,
) -> None:
    """Collect answer pairs from labelled lines or adjacent ID/value lines."""
    for index, line in enumerate(lines):
        parsed = _parse_answer_line(
            line,
            source_ids,
            allow_unlabelled_value=allow_unlabelled_value,
        )
        if parsed:
            answers.update(parsed)
            continue
        if not allow_unlabelled_value:
            continue
        source_id = _source_id_only_line(line, source_ids)
        if source_id is None:
            continue
        for following in lines[index + 1 :]:
            candidate = normalize_whitespace(following)
            if not candidate:
                continue
            answer = _clean_answer(candidate)
            if answer and _ANSWER_KEY_VALUE_RE.fullmatch(answer):
                answers[source_id] = answer
            break


def _extract_answer_map(soup: BeautifulSoup, source_ids: set[str]) -> dict[str, str]:
    """Read answer tables and labelled answer-key blocks without guessing IDs."""
    if not source_ids:
        return {}
    answers: dict[str, str] = {}

    for table in soup.find_all("table"):
        rows = [
            row
            for row in table.find_all("tr")
            if row.find_parent("table") is table
        ]
        answer_column: int | None = None
        data_start = 0
        for row_index, row in enumerate(rows):
            cells = row.find_all(["th", "td"], recursive=False)
            labels = [normalize_whitespace(cell.get_text(" ", strip=True)).casefold() for cell in cells]
            candidate = next((index for index, label in enumerate(labels) if _ANSWER_COLUMN_RE.search(label)), None)
            if candidate is not None and any(_VARIANT_COLUMN_RE.search(label) for label in labels):
                answer_column = candidate
                data_start = row_index + 1
                break
        if answer_column is None:
            continue
        for row in rows[data_start:]:
            cells = row.find_all(["th", "td"], recursive=False)
            if answer_column >= len(cells):
                continue
            id_matches = {
                source_id
                for index, cell in enumerate(cells)
                if index != answer_column
                if (source_id := _source_id_in_text(cell.get_text(" ", strip=True), source_ids))
            }
            if len(id_matches) != 1:
                continue
            source_id = next(iter(id_matches))
            answer_text = html_fragment_to_text(cells[answer_column])
            answer = _clean_answer(answer_text)
            if answer and not _ANSWER_COLUMN_RE.fullmatch(answer.casefold()):
                answers[source_id] = answer

    root: Tag | BeautifulSoup = soup.body or soup
    lines = html_fragment_to_text(root).splitlines()
    # Some generator revisions document.write the footer or answer key; recover
    # only its static string literals and never execute arbitrary JavaScript.
    for script in soup.find_all("script"):
        fragments = _document_write_fragments(script.get_text())
        if fragments:
            rendered = BeautifulSoup("".join(fragments), "html.parser")
            lines.extend(html_fragment_to_text(rendered).splitlines())
    answer_section_lines: list[str] = []
    section_active = False
    for line in lines:
        cleaned_line = normalize_whitespace(line)
        if _ANSWER_HEADING_RE.fullmatch(cleaned_line):
            section_active = True
            continue
        if section_active and re.match(r"^#{1,6}\s+", cleaned_line):
            section_active = False
        if section_active:
            answer_section_lines.append(cleaned_line)
        else:
            _collect_answer_lines(
                [cleaned_line],
                source_ids,
                answers,
                allow_unlabelled_value=False,
            )
    if answer_section_lines:
        _collect_answer_lines(
            answer_section_lines,
            source_ids,
            answers,
            allow_unlabelled_value=True,
        )

    for container in soup.find_all(["div", "section", "td", "p", "li", "aside"]):
        classes = container.get("class", [])
        if not isinstance(classes, list):
            classes = [str(classes)]
        hint = " ".join([str(container.get("id", "")), *(str(value) for value in classes)])
        if not re.search(r"answer|ответ|ключ", hint, re.IGNORECASE):
            continue
        _collect_answer_lines(
            html_fragment_to_text(container).splitlines(),
            source_ids,
            answers,
            allow_unlabelled_value=True,
        )
    return answers


def _resolve_asset_url(
    saved_path: str,
    asset_base: str,
    filename: str,
    page_url: str,
    allowed_host: str,
) -> str | None:
    """Resolve a source image/file path to an absolute, same-host HTTP URL."""
    if not saved_path:
        return None
    parsed_path = urlparse(saved_path)
    if parsed_path.scheme or saved_path.startswith("//") or saved_path.startswith("/"):
        candidate = urljoin(page_url, saved_path)
    elif asset_base:
        relative_path = filename if "_files/" in saved_path.casefold() else saved_path
        if relative_path.startswith("./"):
            relative_path = relative_path[2:]
        candidate = urljoin(page_url, asset_base.rstrip("/") + "/" + relative_path)
    else:
        candidate = urljoin(page_url, saved_path)

    parsed_candidate = urlparse(candidate)
    if parsed_candidate.scheme not in {"http", "https"}:
        return None
    if (parsed_candidate.hostname or "").casefold() != allowed_host:
        logger.warning("Ignoring off-host Polyakov asset reference: %s", candidate)
        return None
    return candidate


def extract_saved_page_url(html: str) -> str | None:
    """Read the original page URL recorded by browsers in saved-HTML comments."""
    match = _SAVED_FROM_URL_RE.search(html)
    return match.group(1) if match else None


def _classify_variant(condition: str) -> str | None:
    """Assign a conservative subtype only when the statement has clear markers."""
    lowered = condition.casefold()
    if re.search(r"какие номера в таблице могут соответствовать|соответствовать .*пунктам", lowered):
        return "graph-table-mapping"
    if re.search(r"протяж[её]нност[ьи] дороги|длин[ау] (?:дороги|пути|маршрута)", lowered):
        return "graph-distance"
    if "граф" in lowered and ("таблиц" in lowered or "дорог" in lowered):
        return "graph-other"
    return None


class PolyakovParser:
    """Fetch and extract task blocks from the Polyakov EGE index and linked pages.

    The parser stays on the source's host, checks robots.txt for each URL, and
    limits detail-page requests. Generator snapshots use the reviewed
    ``table.vartopic`` adapter; the conservative generic extractor remains the
    fallback for other Polyakov pages. ``parse_html`` is strictly offline.
    """

    source_key = "kpolyakov"

    def __init__(self, base_url: str) -> None:
        """Create the parser.

        Args:
            base_url: The Polyakov EGE index URL.
        """
        self.base_url = base_url
        self._host = (urlparse(base_url).hostname or "").casefold()

    def parse_html(
        self,
        html: str,
        page_url: str | None = None,
        task_number: int | None = None,
    ) -> list[dict[str, Any]]:
        """Parse a user-saved Polyakov page without making any network requests.

        The generator identifies each EGE number in ``td.egeno`` and each source
        variant in the adjacent ``td.topicview``. This is deliberately separate
        from :meth:`fetch_tasks`, so offline snapshot parsing cannot accidentally
        contact a live site.
        """
        if task_number is not None and not 1 <= task_number <= 27:
            raise ValueError("task_number must be between 1 and 27")

        original_url = page_url or extract_saved_page_url(html) or self.base_url
        parsed_page = urlparse(original_url)
        if parsed_page.scheme not in {"http", "https"} or (parsed_page.hostname or "").casefold() != self._host:
            raise ValueError("Saved page URL must use the configured Polyakov host")

        soup = BeautifulSoup(html, "html.parser")
        tables = soup.select("table.vartopic")
        if not tables:
            logger.warning("Saved Polyakov HTML has no table.vartopic; no records extracted")
            return []

        image_path_input = soup.find("input", id="imagePath")
        image_base = str(image_path_input.get("value", "")).strip() if image_path_input else ""
        file_path_input = soup.find("input", id="filePath")
        file_base = str(file_path_input.get("value", "")).strip() if file_path_input else ""
        records: list[dict[str, Any]] = []
        for table in tables:
            for row in table.find_all("tr"):
                if row.find_parent("table") is not table:
                    continue
                number_cell = row.find("td", class_="egeno", recursive=False)
                statement_cell = row.find("td", class_="topicview", recursive=False)
                if not isinstance(number_cell, Tag) or not isinstance(statement_cell, Tag):
                    continue

                number_text = normalize_whitespace(number_cell.get_text(" ", strip=True))
                if not number_text.isdigit():
                    continue
                current_number = int(number_text)
                if not 1 <= current_number <= 27:
                    logger.warning("Skipping Polyakov row with invalid EGE number %s", number_text)
                    continue
                if task_number is not None and current_number != task_number:
                    continue

                parsed_cell = _materialize_statement_cell(statement_cell)
                if not isinstance(parsed_cell, Tag):
                    continue

                media_refs: list[dict[str, str | None]] = []
                for image in parsed_cell.find_all("img"):
                    saved_path = str(image.get("src", "")).strip()
                    filename = PurePosixPath(urlparse(saved_path).path).name
                    if not filename:
                        continue
                    alt = str(image.get("alt", "")).strip() or None
                    source_path = (
                        saved_path
                        if urlparse(saved_path).scheme or saved_path.startswith(("//", "/"))
                        else f"{image_base.rstrip('/')}/{filename}" if image_base else saved_path
                    )
                    image_url = _resolve_asset_url(
                        saved_path,
                        image_base,
                        filename,
                        original_url,
                        self._host,
                    )
                    media_refs.append({
                        "kind": "image",
                        "filename": filename,
                        "saved_path": saved_path,
                        "source_path": source_path,
                        "source_url": image_url or "",
                        "alt": alt,
                    })
                    image.replace_with(NavigableString(f" [Иллюстрация: {alt or filename}] "))

                for anchor in parsed_cell.find_all("a", href=True):
                    saved_path = str(anchor.get("href", "")).strip()
                    filename = PurePosixPath(urlparse(saved_path).path).name
                    if not filename:
                        continue
                    label = normalize_whitespace(anchor.get_text(" ", strip=True)) or filename
                    source_path = (
                        saved_path
                        if urlparse(saved_path).scheme or saved_path.startswith(("//", "/"))
                        else f"{file_base.rstrip('/')}/{filename}" if file_base else saved_path
                    )
                    file_url = _resolve_asset_url(
                        saved_path,
                        file_base,
                        filename,
                        original_url,
                        self._host,
                    )
                    media_refs.append({
                        "kind": "file",
                        "filename": filename,
                        "saved_path": saved_path,
                        "source_path": source_path,
                        "source_url": file_url or "",
                        "alt": label,
                    })
                    anchor.replace_with(NavigableString(f" [Файл: {label}] "))

                text = html_fragment_to_text(parsed_cell)
                source_id_match = _POLYAKOV_SOURCE_ID_RE.match(text)
                if not source_id_match:
                    logger.warning("Skipping Polyakov row without a source item number")
                    continue
                source_task_id = source_id_match.group(1)
                text = text[source_id_match.end():].strip()

                label_match = _VARIANT_LABEL_RE.match(text)
                variant_label = label_match.group(1).strip() if label_match else None
                if label_match:
                    text = text[label_match.end():].strip()

                local_answer = extract_answer(text) or extract_answer(html_fragment_to_text(row))
                condition = extract_condition(text)
                condition = normalize_whitespace(condition)
                if len(condition) < 20:
                    logger.warning("Skipping short Polyakov statement %s", source_task_id)
                    continue

                image_urls = [
                    reference["source_url"]
                    for reference in media_refs
                    if reference.get("kind") == "image" and reference.get("source_url")
                ]
                image_url = image_urls[0] if image_urls else None
                if image_url is None:
                    logger.warning("[WARNING] No image found for variant %s", source_task_id)

                records.append({
                    "source": self.source_key,
                    "external_id": source_task_id,
                    "source_task_id": source_task_id,
                    "source_page_url": original_url,
                    "task_number": current_number,
                    "topic": extract_topic(condition),
                    "difficulty": "medium",
                    "variant_label": variant_label,
                    "variant_type": _classify_variant(condition),
                    "condition": condition,
                    "image_url": image_url,
                    "answer": local_answer,
                    "solution_draft": None,
                    "parsed_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                    "media_refs": media_refs,
                })

        answer_map = _extract_answer_map(
            soup,
            {str(record["source_task_id"]) for record in records},
        )
        for record in records:
            if not record.get("answer"):
                record["answer"] = answer_map.get(str(record["source_task_id"]))

        records.sort(key=lambda record: (record["task_number"], record["external_id"]))
        logger.info("Parsed %d task variant(s) from saved Polyakov HTML", len(records))
        return records

    def _parse_page(self, html: str, page_url: str) -> list[dict[str, Any]]:
        """Dispatch generator snapshots to their source-specific row parser."""
        if BeautifulSoup(html, "html.parser").select_one("table.vartopic") is not None:
            return self.parse_html(html, page_url=page_url)
        return extract_task_records(html, source=self.source_key, page_url=page_url)

    def fetch_tasks(self) -> list[dict[str, Any]]:
        """Fetch the index and a bounded set of same-host task detail pages.

        Returns:
            Raw task dictionaries. Errors on individual detail pages are logged
            and skipped; an unavailable index returns an empty list.
        """
        if not is_allowed_by_robots(self.base_url):
            logger.warning("Skipping Polyakov source because robots.txt did not allow access")
            return []

        try:
            index_response = make_request(self.base_url)
        except (requests.RequestException, ValueError, RuntimeError) as exc:
            logger.warning(
                "Could not fetch Polyakov index %s; returning no new records so the runner can retain its cache: %s",
                self.base_url,
                exc,
            )
            return []

        final_index_host = (urlparse(index_response.url).hostname or "").casefold()
        if final_index_host != self._host:
            logger.warning(
                "Polyakov index redirected off the configured host (%s -> %s); refusing to parse",
                self._host,
                final_index_host,
            )
            return []
        if not is_allowed_by_robots(index_response.url):
            logger.warning("Redirected Polyakov index path is disallowed by robots.txt")
            return []

        index_html = index_response.text
        try:
            records: list[dict[str, Any]] = self._parse_page(index_html, index_response.url)
        except Exception as exc:
            logger.warning("Polyakov index markup could not be parsed; trying linked pages and preserving the cache: %s", exc)
            records = []

        try:
            links = discover_same_host_task_links(
                index_html,
                index_response.url,
                limit=MAX_DETAIL_PAGES,
            )
        except Exception as exc:
            logger.warning("Could not discover Polyakov detail links; retaining parsed index records: %s", exc)
            links = []
        logger.info("Polyakov index contains %d candidate detail link(s)", len(links))

        for page_url in links:
            parsed = urlparse(page_url)
            if (parsed.hostname or "").casefold() != self._host:
                logger.warning("Refusing cross-host Polyakov link: %s", page_url)
                continue
            if not is_allowed_by_robots(page_url):
                continue
            try:
                response = make_request(page_url)
            except requests.RequestException as exc:
                logger.warning("Skipping unavailable Polyakov page %s: %s", page_url, exc)
                continue
            except (ValueError, RuntimeError) as exc:
                logger.warning("Skipping malformed Polyakov page %s: %s", page_url, exc)
                continue

            final_page_host = (urlparse(response.url).hostname or "").casefold()
            if final_page_host != self._host:
                logger.warning("Detail page redirected off-host; refusing to parse %s", response.url)
                continue
            if not is_allowed_by_robots(response.url):
                logger.warning("Redirected detail path is disallowed by robots.txt: %s", response.url)
                continue

            try:
                records.extend(self._parse_page(response.text, response.url))
            except Exception as exc:
                logger.warning("Polyakov detail page markup changed; skipping %s and keeping other records: %s", response.url, exc)

        deduplicated = self._deduplicate(records)
        logger.info("Polyakov parser produced %d unique task block(s)", len(deduplicated))
        return deduplicated

    @staticmethod
    def _deduplicate(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Collapse duplicate blocks while retaining separately identified variants.

        Polyakov's source IDs are authoritative variation IDs, so two IDs stay
        distinct even if their statement text happens to match. Generic blocks
        without a source ID are deduplicated by their normalized condition.
        """
        chosen: dict[tuple[int, str], dict[str, Any]] = {}
        for record in records:
            condition = str(record.get("condition", "")).strip().casefold()
            if not condition:
                continue
            try:
                task_number = int(record.get("task_number", 0))
            except (TypeError, ValueError):
                logger.warning("Skipping Polyakov record without a valid task number")
                continue
            if not 1 <= task_number <= 27:
                logger.warning("Skipping Polyakov record with out-of-range task number %s", task_number)
                continue
            source_task_id = str(record.get("source_task_id", "")).strip()
            fingerprint = hashlib.sha256(condition.encode("utf-8")).hexdigest()
            identity = f"source:{source_task_id}" if source_task_id else f"condition:{fingerprint}"
            key = (task_number, identity)
            existing = chosen.get(key)
            if existing is None:
                chosen[key] = record
                continue
            current_quality = sum(bool(existing.get(field)) for field in ("answer", "solution_draft"))
            new_quality = sum(bool(record.get(field)) for field in ("answer", "solution_draft"))
            if new_quality > current_quality:
                chosen[key] = record
        return list(chosen.values())
