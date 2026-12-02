"""Conservative, layout-tolerant HTML extraction helpers shared by parsers."""

from __future__ import annotations

import hashlib
import logging
import re
from typing import Any
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup, NavigableString, Tag

try:
    from ..config import MAX_RAW_HTML_CHARS, STORE_RAW_HTML
except ImportError:  # pragma: no cover - direct invocation from scraper folder
    from config import MAX_RAW_HTML_CHARS, STORE_RAW_HTML  # type: ignore[no-redef]

logger = logging.getLogger(__name__)

_TASK_MARKER_RE = re.compile(
    r"(?:\b(?:задани[еяй]|задач[аиу]|номер(?:\s+задания)?|task|problem)"
    r"\s*(?:№|#|no\.?\s*)?|№\s*)(\d{1,2})\b",
    flags=re.IGNORECASE,
)
_URL_TASK_RE = re.compile(r"(?:task|zadani[eiye]?|problem)[_=/\-](\d{1,2})(?:\D|$)", re.I)
_ANSWER_LINE_RE = re.compile(
    r"^\s*(?:(?:официальный|правильный|краткий)\s+)?ответ"
    r"(?:\s+к\s+заданию\s*№?\s*\d{1,2})?\s*[:—–-]\s*(.*)$",
    re.IGNORECASE,
)
_SOLUTION_LINE_RE = re.compile(
    r"^\s*(?:(?:подробное|пошаговое)\s+)?(?:решение|ход\s+решения)\s*[:—–-]?\s*(.*)$",
    re.IGNORECASE,
)

_TOPIC_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Электронные таблицы", ("электронн\w* таблиц", "excel", "ячейк", "диапазон ячеек")),
    ("Теория игр", ("теори\w* игр", "выигрышн\w* стратег", "позици\w* в игре")),
    ("Комбинаторика", ("комбинатор", "перестанов", "сочетан", "размещен", "сколькими способами")),
    ("Системы счисления", ("систем\w* счислен", "двоичн\w*", "восьмеричн\w*", "шестнадцатеричн\w*")),
    ("Графы", ("граф", "кратчайш\w* путь", "ребр\w* графа", "матриц\w* смежности")),
    ("Логика", ("таблиц\w* истинности", "логическ\w* выражен", "булев\w*", "предикат")),
    ("Программирование", ("программ", "исполнитель", "алгоритм", "цикл", "массив", "python", "c\+\+")),
    ("Информация и кодирование", ("информац\w* объем", "кодирован", "алфавит", "бит\w* на символ")),
    ("Поиск информации", ("поисков\w* запрос", "поисков\w* систем", "страниц\w* найден")),
)


def normalize_whitespace(value: str) -> str:
    """Normalize line endings and repeated whitespace while preserving paragraphs."""
    value = value.replace("\xa0", " ").replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[\t ]+", " ", line).strip() for line in value.split("\n")]
    compact: list[str] = []
    previous_blank = False
    for line in lines:
        is_blank = not line
        if is_blank and previous_blank:
            continue
        compact.append(line)
        previous_blank = is_blank
    return "\n".join(compact).strip()


def extract_task_numbers(value: str) -> set[int]:
    """Find explicit exam-task numbers (1–27) in visible text or a URL."""
    numbers = {int(match.group(1)) for match in _TASK_MARKER_RE.finditer(value)}
    if not numbers:
        numbers.update(int(match.group(1)) for match in _URL_TASK_RE.finditer(value))
    return {number for number in numbers if 1 <= number <= 27}


def extract_task_number(value: str) -> int | None:
    """Return the first explicit task number in a block or URL."""
    numbers = extract_task_numbers(value)
    return min(numbers) if len(numbers) == 1 else None


def infer_topic(text: str) -> str | None:
    """Infer a broad topic from common Russian EGE vocabulary."""
    lowered = text.casefold()
    for topic, patterns in _TOPIC_RULES:
        if any(re.search(pattern, lowered, re.IGNORECASE) for pattern in patterns):
            return topic
    return None


def extract_topic(text: str) -> str | None:
    """Read an explicit topic label or infer one from the task statement."""
    for line in normalize_whitespace(text).splitlines():
        match = re.match(r"^\s*(?:тема|раздел|тип задания)\s*[:—–-]\s*(.+)$", line, re.I)
        if match:
            explicit = match.group(1).strip()
            if explicit:
                return explicit.rstrip(" .;,:—–-")[:250]
    return infer_topic(text)


def _extract_labeled_section(text: str, kind: str) -> str | None:
    lines = [line.strip() for line in normalize_whitespace(text).splitlines()]
    start_index: int | None = None
    first_value = ""

    for index, line in enumerate(lines):
        match = _ANSWER_LINE_RE.match(line) if kind == "answer" else _SOLUTION_LINE_RE.match(line)
        if match:
            start_index = index
            first_value = match.group(1).strip()
            break

    if start_index is None:
        # Some source pages put labels in the middle of a paragraph/table cell.
        pattern = _ANSWER_LINE_RE if kind == "answer" else _SOLUTION_LINE_RE
        match = pattern.search(normalize_whitespace(text))
        if not match:
            return None
        value = match.group(1).strip()
        return value or None

    collected: list[str] = [first_value] if first_value else []
    for line in lines[start_index + 1 :]:
        if _ANSWER_LINE_RE.match(line) or _SOLUTION_LINE_RE.match(line):
            break
        if line:
            collected.append(line)
    value = normalize_whitespace("\n".join(collected))
    return value or None


def extract_answer(text: str) -> str | None:
    """Extract an explicitly labeled answer; do not guess one from prose."""
    return _extract_labeled_section(text, "answer")


def extract_solution_draft(text: str) -> str | None:
    """Extract an explicitly labeled source solution, if present."""
    return _extract_labeled_section(text, "solution")


def extract_condition(text: str) -> str:
    """Return the task statement, stopping before a labeled answer/solution."""
    kept: list[str] = []
    for line in normalize_whitespace(text).splitlines():
        if _ANSWER_LINE_RE.match(line) or _SOLUTION_LINE_RE.match(line):
            break
        kept.append(line)
    return normalize_whitespace("\n".join(kept))


def _cell_alignment(cell: Tag) -> str | None:
    """Read simple HTML table alignment from an attribute or inline style."""
    alignment = str(cell.get("align", "")).strip().casefold()
    if alignment in {"left", "center", "right"}:
        return alignment
    style = str(cell.get("style", ""))
    match = re.search(r"text-align\s*:\s*(left|center|right)", style, re.IGNORECASE)
    return match.group(1).casefold() if match else None


def _html_table_to_markdown(table: Tag) -> str:
    """Serialize a basic HTML table as pipe-table text for the UI renderer."""
    rows: list[list[str]] = []
    source_rows: list[list[Tag]] = []
    for row in table.find_all("tr"):
        if row.find_parent("table") is not table:
            continue
        cells = row.find_all(["th", "td"], recursive=False)
        if not cells:
            continue
        source_rows.append(cells)
        values: list[str] = []
        for cell in cells:
            value = normalize_whitespace(cell.get_text(" ", strip=True))
            value = value.replace("\\", "\\\\").replace("|", "\\|")
            values.append(value)
        rows.append(values)

    if not rows:
        return normalize_whitespace(table.get_text("\n", strip=True))
    column_count = max(len(row) for row in rows)
    if column_count < 2:
        return normalize_whitespace(table.get_text("\n", strip=True))

    rows = [row + [""] * (column_count - len(row)) for row in rows]
    alignment_markers: list[str] = []
    for column in range(column_count):
        alignment = _cell_alignment(source_rows[0][column]) if column < len(source_rows[0]) else None
        alignment_markers.append({"left": ":---", "center": ":---:", "right": "---:"}.get(alignment, "---"))

    def render_row(cells: list[str]) -> str:
        return "| " + " | ".join(cells) + " |"

    rendered = [render_row(rows[0]), render_row(alignment_markers)]
    rendered.extend(render_row(row) for row in rows[1:])
    markdown = "\n".join(rendered)
    caption = table.find("caption", recursive=False)
    caption_text = normalize_whitespace(caption.get_text(" ", strip=True)) if caption else ""
    return f"{caption_text}\n\n{markdown}" if caption_text else markdown


def html_fragment_to_text(tag: Tag) -> str:
    """Read visible text and preserve HTML tables in a renderable text format."""
    fragment = BeautifulSoup(str(tag), "html.parser")
    for unwanted in fragment.find_all(
        ["script", "style", "noscript", "svg", "iframe", "nav", "footer", "form"]
    ):
        unwanted.decompose()
    for table in list(fragment.find_all("table")):
        if table.parent is not None:
            table.replace_with(NavigableString(f"\n{_html_table_to_markdown(table)}\n"))
    return normalize_whitespace(fragment.get_text("\n", strip=True))


def _tag_text(tag: Tag) -> str:
    """Internal alias retained for the generic candidate extractor."""
    return html_fragment_to_text(tag)


def _candidate_score(tag: Tag, text: str) -> int:
    """Prefer task-marked containers and headings over page-level ancestors."""
    attrs = " ".join(
        [str(tag.get("id", "")), " ".join(tag.get("class", []))]
    ).casefold()
    score = 0
    if re.search(r"task|zadani|problem|exercise|ege", attrs):
        score += 5
    heading = tag.find(["h1", "h2", "h3", "h4", "strong", "b"])
    if heading and extract_task_numbers(_tag_text(heading)):
        score += 4
    if _ANSWER_LINE_RE.search(text):
        score += 1
    if 150 <= len(text) <= 6000:
        score += 2
    return score


def extract_task_records(
    html: str,
    source: str,
    page_url: str,
) -> list[dict[str, Any]]:
    """Extract task-like content blocks from HTML without assuming one CSS layout.

    Only blocks with one explicit task number and meaningful text are returned.
    Source-specific markup changes therefore produce an empty/partial result,
    rather than fabricated tasks.
    """
    soup = BeautifulSoup(html, "html.parser")
    for unwanted in soup.find_all(
        ["script", "style", "noscript", "svg", "iframe", "nav", "footer", "form"]
    ):
        unwanted.decompose()

    tags = soup.find_all(["article", "section", "tr", "li", "div", "td"])
    if not tags and soup.body:
        tags = [soup.body]

    best_by_task: dict[tuple[int, str], tuple[tuple[int, int, int], Tag, str]] = {}
    for tag in tags:
        text = _tag_text(tag)
        if len(text) < 60 or len(text) > 20_000:
            continue

        numbers = extract_task_numbers(text)
        if len(numbers) != 1:
            continue
        number = next(iter(numbers))
        condition = extract_condition(text)
        if len(condition) < 20:
            continue
        marker_count = len(list(_TASK_MARKER_RE.finditer(condition)))
        if marker_count > 1:
            # A parent wrapper can contain several variants of the same exam
            # type. Skip that combined wrapper; child blocks will be inspected
            # separately and retain their own external IDs.
            continue

        fingerprint = hashlib.sha256(condition.casefold().encode("utf-8")).hexdigest()
        key = (number, fingerprint)
        score = _candidate_score(tag, text)
        # Keep different variants of one EGE type; collapse nested DOM wrappers
        # around the same condition. Prefer task-specific containers and useful
        # statement length, with a smaller ancestor winning on equal scores.
        rank = (score, min(len(text), 6000), -len(text))
        existing = best_by_task.get(key)
        if existing is None or rank > existing[0]:
            best_by_task[key] = (rank, tag, text)

    records: list[dict[str, Any]] = []
    for (number, fingerprint), (_, tag, text) in best_by_task.items():
        condition = extract_condition(text)
        anchor_id = str(tag.get("id", "")).strip()
        suffix = anchor_id or f"task-{number}-{fingerprint[:12]}"
        external_id = f"{page_url}#{suffix}"
        raw_html: str | None = None
        if STORE_RAW_HTML:
            raw_html = str(tag)[:MAX_RAW_HTML_CHARS]

        records.append(
            {
                "source": source,
                "external_id": external_id,
                "task_number": number,
                "topic": extract_topic(text),
                "condition": condition,
                "answer": extract_answer(text),
                "solution_draft": extract_solution_draft(text),
                "raw_html": raw_html,
            }
        )

    records.sort(key=lambda record: (record["task_number"], record["external_id"]))

    if records:
        logger.info("Extracted %s task block(s) from %s", len(records), page_url)
    else:
        logger.warning("No task blocks matched known patterns on %s", page_url)
    return records


def discover_same_host_task_links(html: str, base_url: str, limit: int = 27) -> list[str]:
    """Find a small set of likely task detail links on the same host only."""
    soup = BeautifulSoup(html, "html.parser")
    base_host = (urlparse(base_url).hostname or "").casefold()
    candidates: list[str] = []
    seen: set[str] = set()
    link_hint = re.compile(r"ege|task|zadani|zadach|problem|номер|задани|задач|вариант", re.I)

    for anchor in soup.find_all("a", href=True):
        raw_href = str(anchor.get("href", "")).strip()
        if not raw_href or raw_href.startswith(("mailto:", "javascript:", "tel:")):
            continue
        resolved = urljoin(base_url, raw_href)
        parsed = urlparse(resolved)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").casefold() != base_host:
            continue
        if parsed.path.lower().endswith((".pdf", ".zip", ".rar", ".jpg", ".png", ".gif")):
            continue
        if resolved.split("#", maxsplit=1)[0] == base_url.split("#", maxsplit=1)[0]:
            continue

        label = _tag_text(anchor)
        if not link_hint.search(f"{raw_href} {label}") and not extract_task_numbers(label):
            continue
        if resolved not in seen:
            seen.add(resolved)
            candidates.append(resolved)
        if len(candidates) >= max(0, limit):
            break

    return candidates
