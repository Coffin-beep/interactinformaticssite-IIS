# EGE task scraper

This package creates a normalized JSON interchange file for the task catalog. It does **not** write to PostgreSQL; a separate trusted Prisma import step should map the JSON records into `Task`, `TaskType`, `Topic`, `TaskSource`, and `Solution` rows.

## Install and run

```bash
cd scripts/scraper
python -m venv .venv
. .venv/bin/activate        # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
playwright install chromium
python main.py
```

Useful options:

```bash
python main.py --polyakov-only
python main.py --yandex-only
python main.py --offline-mock
python main.py --fresh --log-level DEBUG
python main.py --output /tmp/ege-tasks.json
python -m unittest discover -s tests -v
```

The default output is `scripts/scraper/data/tasks.json`; progress is stored in `scripts/scraper/checkpoints.json`. Checkpoints are ignored. The repository tracks a 27-record `mock` dataset at the default output path for local UI development; it contains synthetic examples, not copied source content. Do not commit live-scraped records until source terms and redistribution rights have been reviewed.

## Important source and access rules

- The crawler checks each origin's `robots.txt` before requesting a page and fails closed if it cannot verify the rules. HTTP 404 for `robots.txt` means there are no published rules; 401/403, network failures, and disallowed paths stop that fetch.
- Review each site's terms and permissions before retaining or republishing task text or answers. A public URL alone is not permission to republish copyrighted content. `SCRAPER_STORE_RAW_HTML=1` is off by default and should only be enabled when permitted.
- The scraper uses one stable, identifying `User-Agent`, randomized 1.5–3.5 second minimum spacing, timeouts, a small request cap, and bounded retries. It does not rotate identities, use proxies, log in, click CAPTCHAs, or evade rate limits. `Retry-After` is honored.
- If a source blocks access or its markup no longer matches the conservative extractor, the parser reports the issue and returns no records. It does not manufacture source data. When neither source produces data and no previous cache exists, the CLI writes 27 clearly labeled synthetic `mock` records for development only.

## JSON-to-Prisma mapping

The output follows the snake_case DTO requested by the project. `normalizer.prisma_field_mapping()` documents the field mapping. In short:

- `task_number` → `TaskType.number`
- `condition` → `Task.statement`
- `answer` → server-only `Task.expectedAnswer` and/or source-level `TaskSource.officialAnswer`
- `source` + `external_id` → `Source.key` + `TaskSource.externalId`
- `topic` → `Topic` through `TaskTopic`
- `easy / medium / hard` → `BASIC / STANDARD / ADVANCED`
- `solution_draft` → a `DRAFT` `Solution`; never publish without review
- `raw_html` → optional audit fragment only, not canonical task content

The Yandex and Polyakov websites can change their markup. Generic extraction selectors and same-host link discovery are included, but site-specific selectors should only be added after reviewing a current page snapshot and verifying that collection is permitted. Simple HTML tables are retained as pipe-table text so the app can render them as accessible, horizontally scrollable tables. No bypass logic is included.
