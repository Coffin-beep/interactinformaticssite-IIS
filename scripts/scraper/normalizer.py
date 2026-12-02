"""Normalize parser output into a validated JSON DTO for the Prisma importer."""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

logger = logging.getLogger(__name__)

DifficultyValue = Literal["easy", "medium", "hard"]


class TaskMediaReference(BaseModel):
    """A source-side asset reference; the scraper records it but never downloads it."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: Literal["image", "file"] = "image"
    filename: str = Field(min_length=1, max_length=255)
    saved_path: str = Field(min_length=1, max_length=2000)
    source_path: str = Field(min_length=1, max_length=2000)
    source_url: str = Field(max_length=2000)
    alt: str | None = Field(default=None, max_length=500)


class NormalizedTask(BaseModel):
    """Validated, source-attributed task record written to the JSON interchange file."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source: str = Field(min_length=1, max_length=100)
    external_id: str = Field(min_length=1, max_length=2000)
    source_task_id: str | None = Field(default=None, max_length=200)
    source_page_url: str | None = Field(default=None, max_length=2000)
    catalog_number: int | None = Field(default=None, ge=1)
    task_number: int = Field(ge=1, le=27)
    topic: str | None = Field(default=None, max_length=250)
    variant_label: str | None = Field(default=None, max_length=300)
    variant_type: str | None = Field(default=None, max_length=120)
    image_url: str | None = Field(default=None, max_length=2000)
    media_refs: list[TaskMediaReference] = Field(default_factory=list, max_length=30)
    difficulty: DifficultyValue = "medium"
    condition: str = Field(min_length=1, max_length=100_000)
    answer: str | None = Field(default=None, max_length=10_000)
    solution_draft: str | None = Field(default=None, max_length=50_000)
    raw_html: str | None = Field(default=None, max_length=20_000)
    parsed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("condition")
    @classmethod
    def condition_must_have_visible_content(cls, value: str) -> str:
        """Reject blank and whitespace-only statements."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("condition cannot be blank")
        return cleaned

    @field_validator("parsed_at")
    @classmethod
    def parsed_at_must_be_timezone_aware(cls, value: datetime) -> datetime:
        """Normalize timestamps to UTC for stable JSON output."""
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


_DIFFICULTY_MAP = {
    "easy": "easy",
    "легкий": "easy",
    "лёгкий": "easy",
    "базовый": "easy",
    "medium": "medium",
    "средний": "medium",
    "стандартный": "medium",
    "hard": "hard",
    "сложный": "hard",
    "высокий": "hard",
}


def _string_or_none(value: Any) -> str | None:
    """Convert optional source values to non-empty strings."""
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip()
    else:
        cleaned = str(value).strip()
    return cleaned or None


class TaskNormalizer:
    """Convert loosely structured parser records into the agreed Prisma DTO."""

    def normalize(self, raw_tasks: list[dict[str, Any]], source: str) -> list[dict[str, Any]]:
        """Normalize and validate raw records; invalid records are logged and skipped.

        Args:
            raw_tasks: Records emitted by a source parser.
            source: Stable source key, e.g. ``kpolyakov`` or ``yandex_ege``.

        Returns:
            Valid records as JSON-compatible dictionaries. ``parsed_at`` is ISO-8601.
        """
        normalized: list[dict[str, Any]] = []
        for index, raw in enumerate(raw_tasks):
            if not isinstance(raw, dict):
                logger.error("Skipping %s record %d: expected a dictionary", source, index)
                continue

            condition = _string_or_none(
                raw.get("condition", raw.get("statement", raw.get("text")))
            )
            if condition is None:
                logger.warning("Skipping %s record %d: condition is missing", source, index)
                continue

            try:
                task_number = int(raw.get("task_number", raw.get("number")))
            except (TypeError, ValueError):
                logger.warning("Skipping %s record %d: invalid task_number", source, index)
                continue

            external_id = _string_or_none(raw.get("external_id", raw.get("id")))
            if external_id is None:
                digest = hashlib.sha256(
                    f"{source}\0{task_number}\0{condition}".encode("utf-8")
                ).hexdigest()[:20]
                external_id = f"{source}:{task_number}:{digest}"

            difficulty_raw = _string_or_none(raw.get("difficulty")) or "medium"
            difficulty = _DIFFICULTY_MAP.get(difficulty_raw.casefold(), "medium")
            if difficulty_raw.casefold() not in _DIFFICULTY_MAP:
                logger.debug(
                    "Unknown difficulty %r for %s record %s; defaulting to medium",
                    difficulty_raw,
                    source,
                    external_id,
                )

            parsed_at_raw = raw.get("parsed_at")
            if isinstance(parsed_at_raw, datetime):
                parsed_at = parsed_at_raw
            elif isinstance(parsed_at_raw, str):
                try:
                    parsed_at = datetime.fromisoformat(parsed_at_raw.replace("Z", "+00:00"))
                except ValueError:
                    logger.warning("Invalid parsed_at for %s; using current UTC time", external_id)
                    parsed_at = datetime.now(timezone.utc)
            else:
                parsed_at = datetime.now(timezone.utc)

            catalog_number = raw.get("catalog_number")
            if isinstance(catalog_number, str) and catalog_number.strip().isdigit():
                catalog_number = int(catalog_number.strip())
            if isinstance(catalog_number, bool) or not isinstance(catalog_number, int) or catalog_number < 1:
                catalog_number = None
            media_refs = raw.get("media_refs")
            if not isinstance(media_refs, list):
                media_refs = []

            candidate = {
                "source": _string_or_none(raw.get("source")) or source,
                "external_id": external_id,
                "source_task_id": _string_or_none(raw.get("source_task_id")),
                "source_page_url": _string_or_none(raw.get("source_page_url")),
                "catalog_number": catalog_number,
                "task_number": task_number,
                "topic": _string_or_none(raw.get("topic")),
                "variant_label": _string_or_none(raw.get("variant_label")),
                "variant_type": _string_or_none(raw.get("variant_type")),
                "image_url": _string_or_none(raw.get("image_url")),
                "media_refs": media_refs,
                "difficulty": difficulty,
                "condition": condition,
                "answer": _string_or_none(raw.get("answer")),
                "solution_draft": _string_or_none(
                    raw.get("solution_draft", raw.get("solution"))
                ),
                "raw_html": _string_or_none(raw.get("raw_html")),
                "parsed_at": parsed_at,
            }

            try:
                validated = NormalizedTask.model_validate(candidate)
            except ValidationError as exc:
                logger.warning(
                    "Skipping invalid %s record %s: %s",
                    source,
                    external_id,
                    exc.errors(include_url=False),
                )
                continue
            normalized.append(validated.model_dump(mode="json"))

        logger.info("Normalized %d/%d records from %s", len(normalized), len(raw_tasks), source)
        return normalized


def prisma_field_mapping() -> dict[str, str]:
    """Return the mapping from this JSON DTO to the documented Prisma models.

    The DTO is intentionally source-oriented. The task-1 importer resolves the
    referenced ``TaskType`` and ``Topic`` rows, assigns a globally unique internal
    catalog number, and preserves the original source attribution.
    """
    return {
        "source": "Source.key / TaskSource.sourceId",
        "external_id": "TaskSource.externalId",
        "source_page_url": "TaskSource.adapterMetadata.sourcePageUrl / per-variant TaskSource.canonicalUrl",
        "catalog_number": "TaskSource.adapterMetadata.sourceCatalogNumber; DB importer assigns a globally unique Task.catalogNumber",
        "task_number": "TaskType.number (official EGE task number)",
        "topic": "Topic.name (through TaskTopic)",
        "source_task_id": "TaskSource.adapterMetadata.sourceTaskId",
        "variant_label / variant_type": "TaskSource.adapterMetadata",
        "image_url": "Task.imageUrl (optional source image URL; not downloaded)",
        "media_refs": "TaskSource.adapterMetadata (source asset references; not downloaded)",
        "difficulty": "Task.difficulty: easy→BASIC, medium→STANDARD, hard→ADVANCED",
        "condition": "Task.statement",
        "answer": "Task.expectedAnswer and TaskSource.officialAnswer",
        "solution_draft": "not imported by the Polyakov task-1 importer",
        "raw_html": "not stored by the Polyakov task-1 importer",
        "parsed_at": "TaskSource.fetchedAt",
    }
