"""Configuration for the EGE task scraper.

All source-specific limits are intentionally conservative. Set SCRAPER_CONTACT
(or SCRAPER_USER_AGENT) before running against a public site so the maintainer
can identify and contact the crawler owner.
"""

from __future__ import annotations

import os
import random
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
CHECKPOINT_FILE = BASE_DIR / "checkpoints.json"
DATA_DIR = BASE_DIR / "data"
DEFAULT_OUTPUT_FILE = DATA_DIR / "tasks.json"

MIN_DELAY = float(os.getenv("SCRAPER_MIN_DELAY", "1.5"))
MAX_DELAY = float(os.getenv("SCRAPER_MAX_DELAY", "3.5"))
REQUEST_TIMEOUT = int(os.getenv("SCRAPER_REQUEST_TIMEOUT", "15"))
MAX_RETRIES = int(os.getenv("SCRAPER_MAX_RETRIES", "3"))
MAX_DETAIL_PAGES = int(os.getenv("SCRAPER_MAX_DETAIL_PAGES", "27"))
MAX_RAW_HTML_CHARS = int(os.getenv("SCRAPER_MAX_RAW_HTML_CHARS", "20000"))

SCRAPER_CONTACT = os.getenv(
    "SCRAPER_CONTACT",
    "https://github.com/Coffin-beep/interactinformaticssite-IIS/issues",
).strip()
SCRAPER_USER_AGENT = os.getenv(
    "SCRAPER_USER_AGENT",
    f"EGEPrepScraper/1.0 (+{SCRAPER_CONTACT}; respects robots.txt)",
).strip()

# Do not impersonate browsers or rotate identities to evade bot protections.
# The single, identifying User-Agent is intentional; delay is randomized instead.
USER_AGENTS: tuple[str, ...] = (SCRAPER_USER_AGENT,)

# Raw fragments are disabled by default. Enable only when the source's terms
# permit retaining them: SCRAPER_STORE_RAW_HTML=1.
STORE_RAW_HTML = os.getenv("SCRAPER_STORE_RAW_HTML", "0").strip().lower() in {
    "1",
    "true",
    "yes",
}

URLS = {
    "POLYAKOV_BASE": "https://kpolyakov.spb.ru/school/ege.htm",
    "YANDEX_EGE": "https://education.yandex.ru/ege/",
}

if MIN_DELAY < 0 or MAX_DELAY < MIN_DELAY:
    raise ValueError("SCRAPER_MIN_DELAY/MAX_DELAY must satisfy 0 <= MIN_DELAY <= MAX_DELAY")
if REQUEST_TIMEOUT <= 0:
    raise ValueError("SCRAPER_REQUEST_TIMEOUT must be a positive integer")
if MAX_RETRIES < 1:
    raise ValueError("SCRAPER_MAX_RETRIES must be at least 1")


def get_random_user_agent() -> str:
    """Return the stable crawler identity used for every request.

    The historical function name is kept for the requested module interface.
    A stable identity is more transparent than rotating browser User-Agents.
    """
    return SCRAPER_USER_AGENT


def get_random_delay() -> float:
    """Return a polite random delay in seconds between requests."""
    return random.uniform(MIN_DELAY, MAX_DELAY)
