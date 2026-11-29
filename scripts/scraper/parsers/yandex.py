"""Playwright-based parser for the Yandex EGE landing page."""

from __future__ import annotations

import logging
import random
import re
import time
from datetime import timezone
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import urlparse

from tenacity import (
    RetryCallState,
    before_sleep_log,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
)

try:
    from playwright.sync_api import Error as PlaywrightError
    from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
    from playwright.sync_api import sync_playwright
except ImportError:  # Keep the Polyakov parser and mock mode usable without Playwright.
    PlaywrightError = RuntimeError  # type: ignore[assignment,misc]
    PlaywrightTimeoutError = TimeoutError  # type: ignore[assignment,misc]
    sync_playwright = None  # type: ignore[assignment]

try:
    from ..config import MAX_RETRIES, REQUEST_TIMEOUT, SCRAPER_USER_AGENT
    from ..utils import is_allowed_by_robots, wait_between_requests
    from .common import extract_task_records
except ImportError:  # pragma: no cover - direct invocation from scraper folder
    from config import MAX_RETRIES, REQUEST_TIMEOUT, SCRAPER_USER_AGENT  # type: ignore[no-redef]
    from utils import is_allowed_by_robots, wait_between_requests  # type: ignore[no-redef]
    from parsers.common import extract_task_records  # type: ignore[no-redef]

logger = logging.getLogger(__name__)
_CHALLENGE_RE = re.compile(
    r"captcha|капч[аиу]|проверка\s+(?:браузера|что\s+вы)|verify\s+you\s+are\s+human|access\s+denied",
    re.IGNORECASE,
)


class TransientNavigationError(RuntimeError):
    """Temporary response error from a browser navigation."""

    def __init__(self, message: str, retry_after: str | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class PermanentNavigationError(RuntimeError):
    """Non-retryable HTTP/redirect error from a browser navigation."""


def _navigation_retry_wait(retry_state: RetryCallState) -> float:
    """Honor a numeric/date Retry-After value, otherwise use exponential backoff."""
    exception = retry_state.outcome.exception() if retry_state.outcome else None
    retry_after = getattr(exception, "retry_after", None)
    if retry_after:
        try:
            return max(0.0, float(retry_after))
        except (TypeError, ValueError):
            try:
                retry_at = parsedate_to_datetime(str(retry_after))
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                return max(0.0, retry_at.timestamp() - time.time())
            except (TypeError, ValueError, OverflowError):
                logger.warning("Could not parse Playwright Retry-After value %r", retry_after)

    attempt = max(1, retry_state.attempt_number)
    return float(min(2 ** (attempt - 1), 30)) + random.uniform(0.0, 0.5)


def _abort_non_text_resource(route: Any) -> None:
    """Avoid unnecessary image, media, and font downloads during text extraction."""
    if route.request.resource_type in {"image", "media", "font"}:
        route.abort()
    else:
        route.continue_()


class YandexParser:
    """Render the Yandex EGE page headlessly and extract visible task blocks.

    The parser does not click through challenges, log in, hide automation, or
    retry a CAPTCHA. If the source changes to an unsupported layout, it returns
    no records so the caller can retain its last good cache or use demo data.
    """

    source_key = "yandex_ege"

    def __init__(self, base_url: str) -> None:
        """Create the parser.

        Args:
            base_url: Yandex EGE landing page URL.
        """
        self.base_url = base_url
        self._host = (urlparse(base_url).hostname or "").casefold()

    def fetch_tasks(self) -> list[dict[str, Any]]:
        """Check robots.txt, render the page, and extract task-shaped blocks."""
        if not is_allowed_by_robots(self.base_url):
            logger.warning("Skipping Yandex source because robots.txt did not allow access")
            return []
        if sync_playwright is None:
            logger.error("Playwright is not installed; install requirements and browser binaries")
            return []

        try:
            html = self._fetch_html_with_retry()
        except (PlaywrightError, TransientNavigationError, PermanentNavigationError) as exc:
            logger.warning(
                "Could not render Yandex EGE page %s; returning no new records so the runner can retain its cache: %s",
                self.base_url,
                exc,
            )
            return []
        except Exception as exc:  # Keep one source failure from stopping the other.
            logger.warning("Unexpected Yandex parser failure; the runner will retain its cache: %s", exc, exc_info=True)
            return []

        if not html:
            return []
        return extract_task_records(html, source=self.source_key, page_url=self.base_url)

    @retry(
        stop=stop_after_attempt(MAX_RETRIES),
        wait=_navigation_retry_wait,
        retry=retry_if_exception_type((PlaywrightError, TransientNavigationError)),
        before_sleep=before_sleep_log(logger, logging.WARNING),
        reraise=True,
    )
    def _fetch_html_with_retry(self) -> str:
        """Render one page attempt; retry only transient browser/navigation errors."""
        if sync_playwright is None:
            raise RuntimeError("Playwright is not installed")

        wait_between_requests()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            context = None
            try:
                context = browser.new_context(
                    user_agent=SCRAPER_USER_AGENT,
                    locale="ru-RU",
                    extra_http_headers={"Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8"},
                    java_script_enabled=True,
                    accept_downloads=False,
                )
                page = context.new_page()
                page.route("**/*", _abort_non_text_resource)
                page.set_default_navigation_timeout(REQUEST_TIMEOUT * 1000)
                page.set_default_timeout(min(REQUEST_TIMEOUT, 10) * 1000)

                response = page.goto(self.base_url, wait_until="domcontentloaded")
                if response is not None:
                    status = response.status
                    if status == 429 or 500 <= status <= 599:
                        headers = response.headers
                        raise TransientNavigationError(
                            f"Transient HTTP {status} while opening {self.base_url}",
                            retry_after=headers.get("retry-after"),
                        )
                    if status >= 400:
                        raise PermanentNavigationError(
                            f"HTTP {status} while opening {self.base_url}; not retrying"
                        )

                final_host = (urlparse(page.url).hostname or "").casefold()
                if final_host != self._host:
                    raise PermanentNavigationError(
                        f"Navigation left the configured host ({self._host} -> {final_host}); refusing"
                    )
                if not is_allowed_by_robots(page.url):
                    raise PermanentNavigationError(
                        f"Redirected Yandex path is disallowed by robots.txt: {page.url}"
                    )

                # Let client-rendered content settle, but cap the wait. A timeout
                # here is not fatal if the page has already rendered useful DOM.
                try:
                    page.wait_for_load_state("networkidle", timeout=min(REQUEST_TIMEOUT, 8) * 1000)
                except PlaywrightTimeoutError:
                    logger.debug("Yandex page did not reach networkidle before the cap")
                try:
                    page.locator("body").wait_for(state="attached", timeout=3000)
                except PlaywrightTimeoutError:
                    logger.warning("Yandex page has no attached body after navigation")
                    return ""

                visible_text = page.locator("body").inner_text(timeout=3000)
                if _CHALLENGE_RE.search(visible_text):
                    logger.warning(
                        "Yandex returned a CAPTCHA/anti-bot or access-denied screen; stopping without bypass"
                    )
                    return ""

                html = page.content()
                if len(html) < 200:
                    logger.warning("Yandex returned unusually short HTML (%d chars)", len(html))
                    return ""
                return html
            finally:
                # Close the browser resources before the Playwright runtime exits.
                if context is not None:
                    try:
                        context.close()
                    except Exception:
                        logger.debug("Ignoring error while closing Playwright context", exc_info=True)
                try:
                    browser.close()
                except Exception:
                    logger.debug("Ignoring error while closing Playwright browser", exc_info=True)
