"""Shared HTTP, robots.txt, logging, and checkpoint utilities."""

from __future__ import annotations

import json
import logging
import random
import threading
import time
from datetime import timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import requests
from tenacity import RetryCallState, retry, retry_if_exception_type, stop_after_attempt

try:  # Support both `python main.py` and `python -m scripts.scraper.main`.
    from .config import (
        CHECKPOINT_FILE,
        MAX_RETRIES,
        REQUEST_TIMEOUT,
        SCRAPER_USER_AGENT,
        get_random_delay,
        get_random_user_agent,
    )
except ImportError:  # pragma: no cover - exercised by direct script invocation
    from config import (  # type: ignore[no-redef]
        CHECKPOINT_FILE,
        MAX_RETRIES,
        REQUEST_TIMEOUT,
        SCRAPER_USER_AGENT,
        get_random_delay,
        get_random_user_agent,
    )

LOG_FORMAT = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
logger = logging.getLogger(__name__)

_SESSION = requests.Session()
_DELAY_LOCK = threading.Lock()
_CHECKPOINT_LOCK = threading.Lock()
_ROBOTS_LOCK = threading.Lock()
_LAST_REQUEST_AT = 0.0
_ROBOTS_CACHE: dict[str, RobotFileParser] = {}

_RETRYABLE_STATUS_CODES = {408, 425, 429, 500, 502, 503, 504}


class RetryableHTTPStatusError(requests.RequestException):
    """HTTP response error that is safe to retry after waiting."""

    def __init__(self, response: requests.Response) -> None:
        self.response = response
        super().__init__(
            f"Transient HTTP {response.status_code} for {response.url}",
            response=response,
        )


def configure_logging(level: str | int = logging.INFO) -> None:
    """Configure process-wide console logging with the requested format.

    Args:
        level: Logging level name or numeric logging level.
    """
    resolved_level: int
    if isinstance(level, str):
        resolved_level = getattr(logging, level.upper(), logging.INFO)
    else:
        resolved_level = level

    logging.basicConfig(
        level=resolved_level,
        format=LOG_FORMAT,
        handlers=[logging.StreamHandler()],
        force=True,
    )


def _polite_wait() -> None:
    """Enforce a randomized minimum interval, including across threads."""
    global _LAST_REQUEST_AT

    with _DELAY_LOCK:
        now = time.monotonic()
        delay = get_random_delay()
        remaining = delay - (now - _LAST_REQUEST_AT)
        if remaining > 0:
            time.sleep(remaining)
        _LAST_REQUEST_AT = time.monotonic()


def wait_between_requests() -> None:
    """Wait the configured randomized interval before a non-requests fetch.

    Playwright navigation uses this public helper so browser and HTTP requests
    share the same conservative minimum-spacing rule.
    """
    _polite_wait()


def _retry_wait(retry_state: RetryCallState) -> float:
    """Use Retry-After when supplied, otherwise exponential backoff + jitter."""
    exception = retry_state.outcome.exception() if retry_state.outcome else None
    response = getattr(exception, "response", None)
    retry_after = response.headers.get("Retry-After") if response is not None else None

    if retry_after:
        try:
            return max(0.0, float(retry_after))
        except ValueError:
            try:
                retry_at = parsedate_to_datetime(retry_after)
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                return max(0.0, retry_at.timestamp() - time.time())
            except (TypeError, ValueError, OverflowError):
                logger.warning("Could not parse Retry-After header %r", retry_after)

    attempt = max(1, retry_state.attempt_number)
    base = min(2 ** (attempt - 1), 30)
    return float(base) + random.uniform(0.0, 0.5)


def _log_retry(retry_state: RetryCallState) -> None:
    """Log a retry without hiding the original error."""
    exception = retry_state.outcome.exception() if retry_state.outcome else None
    sleep_for = retry_state.next_action.sleep if retry_state.next_action else 0.0
    logger.warning(
        "Request failed (attempt %s/%s); retrying in %.2fs: %s",
        retry_state.attempt_number,
        MAX_RETRIES,
        sleep_for,
        exception,
    )


@retry(
    stop=stop_after_attempt(MAX_RETRIES),
    wait=_retry_wait,
    retry=retry_if_exception_type(
        (requests.Timeout, requests.ConnectionError, RetryableHTTPStatusError)
    ),
    before_sleep=_log_retry,
    reraise=True,
)
def make_request(url: str, method: str = "GET", **kwargs: Any) -> requests.Response:
    """Make a rate-limited HTTP request with a stable identifying User-Agent.

    Transient network failures and selected 5xx/429 responses are retried up to
    ``MAX_RETRIES`` times. Permanent 4xx responses are returned as exceptions;
    this function never changes proxies, cookies, or browser fingerprints.

    Args:
        url: Absolute HTTP or HTTPS URL.
        method: HTTP method; defaults to GET.
        **kwargs: Keyword arguments forwarded to ``requests.Session.request``.

    Returns:
        The successful ``requests.Response``.

    Raises:
        requests.RequestException: On a permanent HTTP or network failure.
    """
    if not url.lower().startswith(("http://", "https://")):
        raise ValueError(f"Expected an absolute HTTP(S) URL, got {url!r}")

    _polite_wait()
    request_kwargs = dict(kwargs)
    headers = dict(request_kwargs.pop("headers", {}))
    headers.setdefault("User-Agent", get_random_user_agent())
    headers.setdefault(
        "Accept",
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    )
    headers.setdefault("Accept-Language", "ru-RU,ru;q=0.9,en;q=0.8")
    request_kwargs["headers"] = headers
    request_kwargs.setdefault("timeout", REQUEST_TIMEOUT)

    logger.debug("HTTP %s %s", method.upper(), url)
    response = _SESSION.request(method.upper(), url, **request_kwargs)
    if response.status_code in _RETRYABLE_STATUS_CODES:
        raise RetryableHTTPStatusError(response)
    response.raise_for_status()
    logger.info("HTTP %s %s -> %s", method.upper(), url, response.status_code)
    return response


def _robots_url_for(url: str) -> tuple[str, str]:
    """Return origin and robots.txt URL for an absolute URL."""
    parts = urlsplit(url)
    if parts.scheme not in {"http", "https"} or not parts.netloc:
        raise ValueError(f"Expected an absolute HTTP(S) URL, got {url!r}")
    origin = urlunsplit((parts.scheme, parts.netloc, "", "", ""))
    return origin, f"{origin}/robots.txt"


def is_allowed_by_robots(url: str) -> bool:
    """Check robots.txt before fetching a page; fail closed on uncertainty.

    A missing robots.txt (HTTP 404) is treated as no published disallow rules.
    A 401/403, timeout, network error, or unreadable robots.txt denies crawling.
    The decision is cached per origin for this process.

    Args:
        url: URL that the scraper intends to fetch.

    Returns:
        True when the URL is permitted by robots.txt, otherwise False.
    """
    try:
        origin, robots_url = _robots_url_for(url)
    except ValueError:
        logger.error("Refusing invalid URL in robots check: %s", url)
        return False

    with _ROBOTS_LOCK:
        parser = _ROBOTS_CACHE.get(origin)
    if parser is None:
        parser = RobotFileParser()
        parser.set_url(robots_url)
        try:
            response = make_request(robots_url)
            parser.parse(response.text.splitlines())
        except requests.HTTPError as exc:
            if exc.response is not None and exc.response.status_code == 404:
                logger.info("No robots.txt at %s; treating as no published rules", robots_url)
                parser.parse([])
            else:
                logger.warning("Cannot verify robots.txt for %s; refusing to crawl", origin)
                return False
        except (requests.RequestException, ValueError) as exc:
            logger.warning(
                "Could not fetch robots.txt for %s (%s); refusing to crawl",
                origin,
                exc,
            )
            return False

        with _ROBOTS_LOCK:
            _ROBOTS_CACHE[origin] = parser

    allowed = parser.can_fetch(SCRAPER_USER_AGENT.split("/", maxsplit=1)[0], url)
    if not allowed:
        logger.warning("robots.txt disallows %s", url)
    else:
        logger.debug("robots.txt allows %s", url)
    return allowed


def save_checkpoint(
    source_name: str,
    last_id: str | int | None,
    path: str | Path = CHECKPOINT_FILE,
) -> None:
    """Atomically save the last successfully processed ID for one source.

    Args:
        source_name: Stable source key (for example ``kpolyakov``).
        last_id: Last completed external ID, or ``None`` to clear it.
        path: Optional checkpoint file override, useful in tests.
    """
    checkpoint_path = Path(path)
    with _CHECKPOINT_LOCK:
        checkpoint_path.parent.mkdir(parents=True, exist_ok=True)
        data: dict[str, Any] = {}
        if checkpoint_path.exists():
            try:
                loaded = json.loads(checkpoint_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    data = loaded
            except (OSError, json.JSONDecodeError) as exc:
                logger.warning("Ignoring malformed checkpoint file %s: %s", checkpoint_path, exc)

        if last_id is None:
            data.pop(source_name, None)
        else:
            data[source_name] = str(last_id)

        temp_path = checkpoint_path.with_suffix(checkpoint_path.suffix + ".tmp")
        temp_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        temp_path.replace(checkpoint_path)
        logger.debug("Saved checkpoint for %s: %s", source_name, last_id)


def load_checkpoint(
    source_name: str,
    path: str | Path = CHECKPOINT_FILE,
) -> str | None:
    """Load the last processed ID for a source, if present.

    Args:
        source_name: Stable source key.
        path: Optional checkpoint file override, useful in tests.

    Returns:
        The stored ID as a string, or ``None`` when no checkpoint exists.
    """
    checkpoint_path = Path(path)
    with _CHECKPOINT_LOCK:
        if not checkpoint_path.exists():
            return None
        try:
            data = json.loads(checkpoint_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Could not read checkpoint file %s: %s", checkpoint_path, exc)
            return None

    if not isinstance(data, dict):
        logger.warning("Checkpoint file %s must contain a JSON object", checkpoint_path)
        return None
    value = data.get(source_name)
    return str(value) if value is not None else None
