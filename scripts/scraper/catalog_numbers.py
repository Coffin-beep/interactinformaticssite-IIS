"""Stable internal numbers for reviewed task variants in the local interchange file."""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


def _positive_int(value: Any) -> int | None:
    """Accept positive integer catalog numbers without treating booleans as integers."""
    if isinstance(value, str) and value.strip().isdigit():
        value = int(value.strip())
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        return None
    return value


def preserve_catalog_numbers(
    existing: list[dict[str, Any]],
    incoming: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Carry a variant's prior internal number forward when it is refreshed."""
    numbers_by_identity: dict[tuple[str, str], int] = {}
    for record in existing:
        source = record.get("source")
        external_id = record.get("external_id")
        number = _positive_int(record.get("catalog_number"))
        if isinstance(source, str) and isinstance(external_id, str) and number is not None:
            numbers_by_identity.setdefault((source, external_id), number)

    for record in incoming:
        if _positive_int(record.get("catalog_number")) is not None:
            continue
        source = record.get("source")
        external_id = record.get("external_id")
        if isinstance(source, str) and isinstance(external_id, str):
            previous = numbers_by_identity.get((source, external_id))
            if previous is not None:
                record["catalog_number"] = previous
    return incoming


def assign_catalog_numbers(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Preserve unique positive numbers and assign new ones to unnumbered records.

    Numbers are scoped to the output catalog, not the official EGE task number
    or the source's own item ID. Existing numbers are retained between imports.
    """
    used: set[int] = set()
    for record in records:
        value = _positive_int(record.get("catalog_number"))
        if value is None or value in used:
            original = record.get("catalog_number")
            if original is not None:
                logger.warning("Reassigning invalid or duplicate catalog_number %r", original)
            record["catalog_number"] = None
            continue
        record["catalog_number"] = value
        used.add(value)

    next_number = max(used, default=0) + 1
    for record in records:
        if record.get("catalog_number") is not None:
            continue
        while next_number in used:
            next_number += 1
        record["catalog_number"] = next_number
        used.add(next_number)
        next_number += 1
    return records
