# Инфо / 27 — подготовка к ЕГЭ по информатике

Next.js-прототип тренажёра с каталогом заданий, проверкой ответов, пошаговыми разборами и кабинетом прогресса. Архитектурные решения проекта описаны в [`docs/architecture.md`](docs/architecture.md), scraper находится в [`scripts/scraper/`](scripts/scraper/).

> В репозиторий включён небольшой **синтетический набор** для демонстрации интерфейса. Это не официальный банк заданий и не реальные ответы из источников. Основной каталог и прогресс работают с PostgreSQL через Prisma; при недоступной базе интерфейс явно обозначает локальный демонстрационный режим.

## Быстрый запуск

Требуются Node.js 20.19+ или 22.12+ и PostgreSQL.

```bash
npm install
cp .env.example .env
# Укажите DATABASE_URL в .env
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Откройте `http://localhost:3000`. Приложение также можно запустить без PostgreSQL: оно использует восемь синтетических задач из `scripts/scraper/data/tasks.json`; попытки в таком режиме хранятся только в памяти текущего процесса и разделены по анонимной HttpOnly-cookie сессии. При отсутствии seed или базы реальные задания не подменяются вымышленными. Авторизация Auth.js и RBAC здесь пока не реализованы — не храните персональные данные и не используйте прототип как production-систему.

### Проверки

```bash
npm run typecheck
npm run build
```

## Основные маршруты

- `/` — главная и статистика опубликованных заданий.
- `/tasks` — каталог с фильтрами по номеру, теме и сложности; 12 карточек на страницу.
- `/tasks/[id]` — условие, проверка ответа, разбор и переход к задаче той же темы.
- `/dashboard` — прогресс по темам, попытки, точность и блок домашних заданий.
- `GET /api/tasks?taskNumber=1&topic=...&difficulty=easy&page=1&limit=12` — фильтрация и пагинация.
- `GET /api/tasks/[id]` — публичное условие, метаданные и опубликованный разбор (без ожидаемого ответа).
- `POST /api/tasks/[id]/check` — проверка `{ "answer": "..." }`, запись попытки и прогресса.
- `GET /api/user/progress` — статистика и история анонимной cookie-сессии.

## Визуальные компоненты

В интерфейсе используются оригинальные React Bits registry-компоненты в варианте TypeScript + Tailwind: `SoftAurora`, `BlurText`, `SpotlightCard` и `BorderGlow`, согласно [официальной инструкции по установке](https://reactbits.dev/get-started/installation). Источники указаны в файлах компонентов; `SoftAurora` дополнен CSS-фоном на случай отсутствия WebGL, а анимации учитывают настройку reduced motion. Для `BlurText` используется официальный Motion API; проект подключает его через единую прямую зависимость `framer-motion`. Лицензионное уведомление React Bits сохранено в [`licenses/React-Bits-LICENSE.md`](licenses/React-Bits-LICENSE.md).

## Данные и seed

Seed читает `scripts/scraper/data/tasks.json` и идемпотентно обновляет `Task`, `TaskType`, `Topic`, `TaskSource`, `Source` и безопасные черновики/публикации `Solution`. Набор с `source: "mock"` публикуется как синтетический учебный материал; записи остальных источников остаются черновиками, пока права и решение не проверены. Seed **не запускает сетевой scraping**.

```bash
npm run db:seed
```

Для нового локального набора используйте разрешённый offline mock scraper:

```bash
scripts/scraper/.venv/bin/python scripts/scraper/main.py --offline-mock --output scripts/scraper/data/tasks.json
```

Соблюдайте правила и права источников. Scraper не пытается обходить CAPTCHA, авторизацию или антибот-защиту; перед живым сбором отдельно проверьте разрешённость источника.
