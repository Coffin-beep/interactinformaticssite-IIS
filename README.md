# Инфо / 27 — подготовка к ЕГЭ по информатике

Next.js-прототип тренажёра с каталогом заданий, проверкой ответов, пошаговыми разборами и кабинетом прогресса. Архитектурные решения проекта описаны в [`docs/architecture.md`](docs/architecture.md), scraper находится в [`scripts/scraper/`](scripts/scraper/).

> В проекте хранятся два независимых локальных набора: синтетические `mock`-записи для scraper/Prisma seed и авторский тренировочный каталог из 27 заданий с решениями (`scripts/scraper/data/authored_tasks.json` и `data/solutions.json`). Без PostgreSQL сайт использует только авторский каталог. Он составлен для этого проекта, не копирует задания внешних источников и не является официальным банком ЕГЭ. Личные данные, прогресс и домашние задания работают только через авторизованную PostgreSQL-базу и не сохраняются анонимно.

## Быстрый запуск

Требуются Node.js 20.19+ или 22.12+ и PostgreSQL.

```bash
npm install
cp .env.example .env
# Укажите DATABASE_URL и сгенерируйте NEXTAUTH_SECRET в .env
# Например: openssl rand -base64 32
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Откройте `http://localhost:3000`. Без PostgreSQL доступен локальный авторский каталог из 27 заданий и публичная проверка ответов; каталог читается из JSON и не импортируется в базу данных. Без входа попытки не сохраняются. Для регистрации, входа, кабинета, прогресса и домашних заданий нужна подключённая и заполненная PostgreSQL-база. Пароли хранятся только как bcrypt-хеши. Публичная регистрация создаёт аккаунты с ролью `STUDENT`; роли `TEACHER` и `ADMIN` назначаются отдельно доверенным администратором базы, например после регистрации учителя:

```sql
UPDATE "User" SET role = 'TEACHER' WHERE email = 'teacher@example.com';
```

Перед production задайте уникальный `NEXTAUTH_SECRET`, TLS, резервное копирование и ограничения доступа к PostgreSQL.

### Проверки

```bash
npm run test
npm run typecheck
npm run build
scripts/scraper/.venv/bin/python -m unittest discover -s scripts/scraper/tests -v
```

## Основные маршруты

- `/auth/signup`, `/auth/signin`, `/auth/signout` — регистрация, вход и подтверждение выхода через Credentials Auth.js.
- `/tasks` — публичный каталог с фильтрами по номеру, теме и сложности; API каталога не выдаёт ответы.
- `/tasks/[id]` — условие, проверка ответа, разбор и переход к задаче той же темы.
- `/dashboard` — только для вошедшего пользователя: его прогресс, попытки и домашние задания.
- `/homework` — личные назначения ученика либо созданные работы учителя; `/homework/create` и создание доступны только ролям `TEACHER`/`ADMIN`.
- `/homework/[id]` — детали только для назначенного ученика, автора-учителя или администратора.
- `/admin/*` — серверно защищённые страницы; требуют активную сессию с ролью `ADMIN`.
- `GET /api/tasks?taskNumber=1&topic=...&difficulty=easy&page=1&limit=12` — фильтрация и пагинация, без ожидаемых ответов.
- `GET /api/tasks/[id]` — публичное условие и метаданные задания, без ожидаемого ответа и текста разбора.
- `POST /api/tasks/[id]/check` — проверка `{ "answer": "..." }`; сохраняет попытку и прогресс только вошедшему пользователю. Для ответа из домашнего задания передаётся проверяемый сервером `homeworkAssignmentId`.
- `GET /api/tasks/[id]/solution` — структурированный разбор; интерфейс предлагает его после проверки ответа.
- `GET /api/user/progress` и `GET /api/user/homework` — только собственные данные текущего пользователя, иначе `401`.
- `GET/POST /api/homework` — учительский список и создание работы с непустым списком опубликованных заданий и будущим дедлайном.
- `GET /api/homework/students`, `GET /api/homework/[id]`, `POST /api/homework/[id]/assign`, `POST /api/homework/[id]/complete` — выбор учеников, проверка владельца/назначения и завершение после решения всех заданий.
- `GET/PUT /api/admin/solutions` — требует сессию администратора и `x-admin-secret`, равный `ADMIN_SECRET`.

## Визуальные компоненты

В интерфейсе используются оригинальные React Bits registry-компоненты в варианте TypeScript + Tailwind: `SoftAurora`, `BlurText`, `SpotlightCard` и `BorderGlow`, согласно [официальной инструкции по установке](https://reactbits.dev/get-started/installation). Источники указаны в файлах компонентов; `SoftAurora` дополнен CSS-фоном на случай отсутствия WebGL, а анимации учитывают настройку reduced motion. Для `BlurText` используется официальный Motion API; проект подключает его через единую прямую зависимость `framer-motion`. Dev-сервер запускается на Webpack, чтобы избежать устаревших клиентских модулей в preview при HMR. Лицензионное уведомление React Bits сохранено в [`licenses/React-Bits-LICENSE.md`](licenses/React-Bits-LICENSE.md).

## Данные и seed

Веб-приложение без PostgreSQL читает оригинальные условия из `scripts/scraper/data/authored_tasks.json`, а разборы — из `data/solutions.json`, где ключом служит уникальный `external_id`. Эти файлы — локальный источник данных сайта; они не импортируются в PostgreSQL. `source: "original"` означает, что задания написаны для этого проекта, а не взяты с внешних сайтов.

Отдельный Prisma seed читает scraper fixture `scripts/scraper/data/tasks.json` и `data/mock_solutions.json`. Для 27 записей `source: "mock"` он сохраняет разделы анализа, ключевую идею, шаги, код и объяснение ответа в поле `Solution.steps` типа JSON и публикует их как демонстрационный синтетический учебный материал; записи остальных источников остаются черновиками, пока права и решение не проверены. Seed **не запускает сетевой scraping** и не запускается автоматически при работе приложения.

Опциональный API редактирования авторских разборов требует одновременно роль `ADMIN`, сессию Auth.js и `ADMIN_SECRET` длиной не менее 32 байт. Укажите случайный секрет в `.env` (например, `openssl rand -hex 32`) и передавайте его в заголовке `x-admin-secret`. Endpoint сверяет решения со всеми идентификаторами в `authored_tasks.json` и записывает их в `data/solutions.json`. Этот файловый endpoint рассчитан на сервер с постоянной доступной для записи файловой системой; не помещайте секрет в клиентский код.

```bash
npm run db:seed
```

Для нового локального набора используйте разрешённый offline mock scraper:

```bash
scripts/scraper/.venv/bin/python scripts/scraper/main.py --offline-mock --output scripts/scraper/data/tasks.json
```

Соблюдайте правила и права источников. Scraper не пытается обходить CAPTCHA, авторизацию или антибот-защиту; перед живым сбором отдельно проверьте разрешённость источника.
