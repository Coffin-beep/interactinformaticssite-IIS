"""Command-line runner for the EGE task scraper."""

from __future__ import annotations

import argparse
import json
import logging
import os
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any, Sequence

try:  # Support both direct invocation and package invocation.
    from .catalog_numbers import assign_catalog_numbers, preserve_catalog_numbers
    from .config import DEFAULT_OUTPUT_FILE, URLS
    from .mock_data import MOCK_TASKS
    from .normalizer import TaskNormalizer
    from .parsers import PolyakovParser, YandexParser
    from .utils import configure_logging, load_checkpoint, save_checkpoint
except ImportError:  # pragma: no cover - direct `python main.py` invocation
    from catalog_numbers import assign_catalog_numbers, preserve_catalog_numbers  # type: ignore[no-redef]
    from config import DEFAULT_OUTPUT_FILE, URLS  # type: ignore[no-redef]
    from mock_data import MOCK_TASKS  # type: ignore[no-redef]
    from normalizer import TaskNormalizer  # type: ignore[no-redef]
    from parsers import PolyakovParser, YandexParser  # type: ignore[no-redef]
    from utils import configure_logging, load_checkpoint, save_checkpoint  # type: ignore[no-redef]

logger = logging.getLogger("scraper.main")


def _build_parser() -> argparse.ArgumentParser:
    """Create the CLI argument parser."""
    parser = argparse.ArgumentParser(
        description="Collect permitted EGE task records into a normalized JSON file."
    )
    source_group = parser.add_mutually_exclusive_group()
    source_group.add_argument(
        "--polyakov-only",
        action="store_true",
        help="Fetch only the Polyakov source.",
    )
    source_group.add_argument(
        "--yandex-only",
        action="store_true",
        help="Fetch only the Yandex EGE source.",
    )
    offline_group = parser.add_mutually_exclusive_group()
    offline_group.add_argument(
        "--offline-mock",
        action="store_true",
        help="Skip network access and write the 27 synthetic development records.",
    )
    offline_group.add_argument(
        "--saved-polyakov-html",
        type=Path,
        help="Parse a locally saved Polyakov HTML page without making any network requests.",
    )
    parser.add_argument(
        "--task-number",
        type=int,
        help="With --saved-polyakov-html, retain only this official EGE task number (1–27).",
    )
    parser.add_argument(
        "--fresh",
        action="store_true",
        help="Ignore saved per-source checkpoints and process all returned records.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help=f"Output JSON path (default: {DEFAULT_OUTPUT_FILE}; required with --saved-polyakov-html).",
    )
    parser.add_argument(
        "--log-level",
        choices=("DEBUG", "INFO", "WARNING", "ERROR"),
        default="INFO",
        help="Console logging level.",
    )
    return parser


def _load_existing_tasks(output_path: Path) -> list[dict[str, Any]]:
    """Read a previous output file so a partial run does not erase good data."""
    if not output_path.exists():
        return []
    try:
        data = json.loads(output_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning("Could not read prior output %s: %s", output_path, exc)
        return []
    if not isinstance(data, list):
        logger.warning("Prior output %s is not a JSON array; starting a clean output", output_path)
        return []

    valid = [item for item in data if isinstance(item, dict)]
    if len(valid) != len(data):
        logger.warning("Ignored %d malformed record(s) in %s", len(data) - len(valid), output_path)
    return valid


def _write_tasks_atomic(output_path: Path, tasks: list[dict[str, Any]]) -> None:
    """Write tasks atomically to avoid leaving truncated JSON after interruption."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(tasks, ensure_ascii=False, indent=2) + "\n"
    file_descriptor, temp_name = tempfile.mkstemp(
        prefix=f".{output_path.name}.",
        suffix=".tmp",
        dir=str(output_path.parent),
    )
    temp_path = Path(temp_name)
    try:
        with os.fdopen(file_descriptor, "w", encoding="utf-8") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        temp_path.replace(output_path)
    except Exception:
        try:
            temp_path.unlink(missing_ok=True)
        except OSError:
            logger.debug("Could not remove temporary output %s", temp_path, exc_info=True)
        raise


def _filter_after_checkpoint(
    raw_tasks: list[dict[str, Any]],
    last_id: str | None,
    source_name: str,
) -> list[dict[str, Any]]:
    """Return records after the last ID; reprocess all if the checkpoint vanished."""
    if not last_id:
        return raw_tasks

    ids = [str(record.get("external_id", "")) for record in raw_tasks]
    try:
        checkpoint_index = ids.index(last_id)
    except ValueError:
        logger.warning(
            "Checkpoint %r is absent from the current %s page set; reprocessing all returned records",
            last_id,
            source_name,
        )
        return raw_tasks
    return raw_tasks[checkpoint_index + 1 :]


def _merge_tasks(
    existing: list[dict[str, Any]],
    new_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Upsert by source + external ID while preserving prior source cache records."""
    real_sources = {record.get("source") for record in new_records if record.get("source") != "mock"}
    if real_sources:
        existing = [record for record in existing if record.get("source") != "mock"]

    merged: dict[tuple[str, str], dict[str, Any]] = {}
    anonymous: list[dict[str, Any]] = []
    for record in existing + new_records:
        source = str(record.get("source", ""))
        external_id = str(record.get("external_id", ""))
        if source and external_id:
            merged[(source, external_id)] = record
        else:
            anonymous.append(record)
    return list(merged.values()) + anonymous


def _select_sources(args: argparse.Namespace) -> list[tuple[str, Any]]:
    """Construct only the parsers selected by CLI flags."""
    available: list[tuple[str, Any]] = [
        ("kpolyakov", PolyakovParser(URLS["POLYAKOV_BASE"])),
        ("yandex_ege", YandexParser(URLS["YANDEX_EGE"])),
    ]
    if args.polyakov_only:
        return [item for item in available if item[0] == "kpolyakov"]
    if args.yandex_only:
        return [item for item in available if item[0] == "yandex_ege"]
    return available


def _write_mock_output(output_path: Path, normalizer: TaskNormalizer) -> list[dict[str, Any]]:
    """Write synthetic demo tasks when there is no source data or prior cache."""
    records = assign_catalog_numbers(normalizer.normalize(MOCK_TASKS, source="mock"))
    _write_tasks_atomic(output_path, records)
    logger.warning(
        "No source records or previous cache were available; wrote %d synthetic mock task(s) to %s",
        len(records),
        output_path,
    )
    return records


def _run_saved_polyakov_html(
    saved_html_path: Path,
    output_path: Path,
    normalizer: TaskNormalizer,
    task_number: int | None = None,
) -> int:
    """Parse a local Polyakov snapshot and merge it without network access."""
    try:
        html = saved_html_path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError) as exc:
        logger.error("Could not read saved Polyakov HTML %s: %s", saved_html_path, exc)
        return 2

    parser = PolyakovParser(URLS["POLYAKOV_BASE"])
    try:
        raw_tasks = parser.parse_html(html, task_number=task_number)
    except (ValueError, TypeError) as exc:
        logger.error("Saved Polyakov HTML could not be parsed: %s", exc)
        return 2
    if not raw_tasks:
        logger.warning("Saved Polyakov HTML yielded no supported task variants; output cache was left unchanged")
        return 1

    normalized = normalizer.normalize(raw_tasks, source=parser.source_key)
    if not normalized:
        logger.warning("All saved Polyakov variants failed validation; output cache was left unchanged")
        return 1

    existing = _load_existing_tasks(output_path)
    preserve_catalog_numbers(existing, normalized)
    merged = assign_catalog_numbers(_merge_tasks(existing, normalized))
    try:
        _write_tasks_atomic(output_path, merged)
    except OSError as exc:
        logger.error("Could not save parsed Polyakov variants to %s: %s", output_path, exc)
        return 1

    logger.info(
        "Offline Polyakov import: parsed=%d, catalog_total=%d, official_numbers=%s, output=%s",
        len(normalized),
        len(merged),
        sorted({record["task_number"] for record in normalized}),
        output_path,
    )
    return 0


def _run(args: argparse.Namespace) -> int:
    """Run parsers, normalize records, preserve prior data, and report statistics."""
    normalizer = TaskNormalizer()
    if args.saved_polyakov_html is not None:
        return _run_saved_polyakov_html(
            args.saved_polyakov_html,
            args.output,
            normalizer,
            task_number=args.task_number,
        )
    if args.offline_mock:
        records = assign_catalog_numbers(normalizer.normalize(MOCK_TASKS, source="mock"))
        _write_tasks_atomic(args.output, records)
        logger.info("Offline mock mode wrote %d synthetic records to %s", len(records), args.output)
        return 0

    existing = _load_existing_tasks(args.output)
    total_new: list[dict[str, Any]] = []
    parser_errors = 0

    for source_name, parser in _select_sources(args):
        checkpoint = None if args.fresh else load_checkpoint(source_name)
        # A checkpoint without the corresponding local cache cannot be safely
        # resumed because earlier normalized records would be lost.
        has_cached_source = any(record.get("source") == source_name for record in existing)
        if checkpoint and not has_cached_source:
            logger.warning(
                "Checkpoint exists for %s but output has no cached records; doing a full pass",
                source_name,
            )
            checkpoint = None

        logger.info("Starting source: %s", source_name)
        try:
            raw_tasks = parser.fetch_tasks()
        except Exception as exc:
            parser_errors += 1
            logger.warning("Unhandled failure in %s parser; continuing and retaining its cache: %s", source_name, exc, exc_info=True)
            continue

        if not raw_tasks:
            logger.warning("Source %s returned no task records", source_name)
            continue

        pending_raw = _filter_after_checkpoint(raw_tasks, checkpoint, source_name)
        if not pending_raw:
            logger.info("No records after checkpoint for %s", source_name)
            continue

        try:
            normalized = normalizer.normalize(pending_raw, source=source_name)
        except Exception as exc:
            parser_errors += 1
            logger.warning("Could not normalize records from %s; keeping the existing cache: %s", source_name, exc, exc_info=True)
            continue
        if not normalized:
            logger.warning("All returned records from %s failed validation; keeping the existing cache", source_name)
            continue

        preserve_catalog_numbers(existing, normalized)
        merged = assign_catalog_numbers(_merge_tasks(existing, normalized))
        try:
            # Persist each successful source before fetching the next one. If a
            # later parser is blocked or interrupted, this partial progress stays safe.
            _write_tasks_atomic(args.output, merged)
        except OSError as exc:
            parser_errors += 1
            logger.warning("Could not persist records from %s; leaving its checkpoint unchanged: %s", source_name, exc, exc_info=True)
            continue

        existing = merged
        total_new.extend(normalized)
        last_id = normalized[-1].get("external_id")
        if last_id:
            try:
                save_checkpoint(source_name, str(last_id))
            except OSError as exc:
                logger.warning(
                    "Records from %s were saved, but its checkpoint could not be written; the next run may repeat them: %s",
                    source_name,
                    exc,
                )
        logger.info("Accepted %d new record(s) from %s", len(normalized), source_name)

    if not existing:
        existing = _write_mock_output(args.output, normalizer)
    elif not total_new:
        # Do not replace a good cache with mock content just because the source
        # is temporarily unavailable or its markup has changed.
        logger.warning("No new records; retaining %d cached record(s) in %s", len(existing), args.output)

    counts = Counter(str(record.get("source", "unknown")) for record in existing)
    logger.info(
        "Run complete: new=%d, cached_total=%d, parser_errors=%d, by_source=%s, output=%s",
        len(total_new),
        len(existing),
        parser_errors,
        dict(counts),
        args.output,
    )
    return 0 if total_new or existing else 1


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entry point with a final error boundary.

    Args:
        argv: Optional argument list for tests; defaults to ``sys.argv``.

    Returns:
        Process exit code.
    """
    cli_parser = _build_parser()
    args = cli_parser.parse_args(argv)
    if args.task_number is not None:
        if args.saved_polyakov_html is None:
            cli_parser.error("--task-number can only be used with --saved-polyakov-html")
        if not 1 <= args.task_number <= 27:
            cli_parser.error("--task-number must be between 1 and 27")
    if args.saved_polyakov_html is not None and (args.polyakov_only or args.yandex_only):
        cli_parser.error("--saved-polyakov-html cannot be combined with live source flags")
    if args.saved_polyakov_html is not None and args.output is None:
        cli_parser.error("--output is required with --saved-polyakov-html; choose a review path outside tracked fixtures")
    args.output = args.output or DEFAULT_OUTPUT_FILE
    configure_logging(args.log_level)
    try:
        return _run(args)
    except KeyboardInterrupt:
        logger.warning("Scraping interrupted by user; last good output remains untouched")
        return 130
    except Exception as exc:
        logger.exception("Fatal scraper error: %s", exc)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
