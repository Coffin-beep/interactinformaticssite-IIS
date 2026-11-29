"""Parser for K. Yu. Polyakov's publicly accessible EGE index pages."""

from __future__ import annotations

import hashlib
import logging
from typing import Any
from urllib.parse import urlparse

import requests

try:
    from ..config import MAX_DETAIL_PAGES
    from ..utils import is_allowed_by_robots, make_request
    from .common import discover_same_host_task_links, extract_task_records
except ImportError:  # pragma: no cover - direct invocation from scraper folder
    from config import MAX_DETAIL_PAGES  # type: ignore[no-redef]
    from utils import is_allowed_by_robots, make_request  # type: ignore[no-redef]
    from parsers.common import (  # type: ignore[no-redef]
        discover_same_host_task_links,
        extract_task_records,
    )

logger = logging.getLogger(__name__)


class PolyakovParser:
    """Fetch and extract task blocks from the Polyakov EGE index and linked pages.

    The parser stays on the source's host, checks robots.txt for each URL, and
    limits detail-page requests. Markup-specific selectors can be added here
    after a current page snapshot is reviewed; the generic extractor is the
    conservative fallback for older table-based HTML.
    """

    source_key = "kpolyakov"

    def __init__(self, base_url: str) -> None:
        """Create the parser.

        Args:
            base_url: The Polyakov EGE index URL.
        """
        self.base_url = base_url
        self._host = (urlparse(base_url).hostname or "").casefold()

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
            records: list[dict[str, Any]] = extract_task_records(
                index_html,
                source=self.source_key,
                page_url=index_response.url,
            )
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
                records.extend(
                    extract_task_records(
                        response.text,
                        source=self.source_key,
                        page_url=response.url,
                    )
                )
            except Exception as exc:
                logger.warning("Polyakov detail page markup changed; skipping %s and keeping other records: %s", response.url, exc)

        deduplicated = self._deduplicate(records)
        logger.info("Polyakov parser produced %d unique task block(s)", len(deduplicated))
        return deduplicated

    @staticmethod
    def _deduplicate(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Deduplicate repeated task blocks by number and normalized condition.

        Distinct variants of the same EGE type remain separate. When duplicate
        blocks are found, prefer the one with an answer or solution text.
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
            fingerprint = hashlib.sha256(condition.encode("utf-8")).hexdigest()
            key = (task_number, fingerprint)
            existing = chosen.get(key)
            if existing is None:
                chosen[key] = record
                continue
            current_quality = sum(bool(existing.get(field)) for field in ("answer", "solution_draft"))
            new_quality = sum(bool(record.get(field)) for field in ("answer", "solution_draft"))
            if new_quality > current_quality:
                chosen[key] = record
        return list(chosen.values())
