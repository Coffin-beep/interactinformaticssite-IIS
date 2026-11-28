# Этап 1 — архитектура платформы подготовки к ЕГЭ по информатике

**Статус на 28.11.2026:** этапы 1–2 завершены, UI/API-прототип этапа 3 добавлен в `src/`; модуль импорта остаётся отдельным в `scripts/scraper/`. Это всё ещё прототип, а не production-система: авторизация не подключена, PostgreSQL в среде разработки недоступен, поэтому seed и применение миграций здесь не подтверждены. Архитектурные решения ниже остаются ориентиром для дальнейшей работы.

## 1. Применённые Skills и рабочие допущения

В указанном репозитории Claude-Skills точных имён `system-architect`, `frontend-expert`, `data-scraper` и `educational-content-designer` нет. Для проектирования использованы ближайшие реальные Skills:

- [`engineering/senior-architect`](https://github.com/borghei/Claude-Skills/tree/main/engineering/senior-architect) — выбор модульного монолита, БД, сущностей, связей и индексов.
- [`engineering/senior-frontend`](https://github.com/borghei/Claude-Skills/tree/main/engineering/senior-frontend) и [`engineering/a11y-audit`](https://github.com/borghei/Claude-Skills/tree/main/engineering/a11y-audit) — Server Components по умолчанию, адаптивность, клавиатурное управление, семантика, контраст и уменьшение анимации.
- [`engineering/browser-automation`](https://github.com/borghei/Claude-Skills/tree/main/engineering/browser-automation) — только разрешённый, идентифицирующийся и ограниченный по частоте сбор данных; без обхода CAPTCHA, авторизации, антибот-защиты и лимитов.
- [`personal-productivity/learning-workspace`](https://github.com/borghei/Claude-Skills/tree/main/personal-productivity/learning-workspace) — педагогические принципы: retrieval practice, разобранный пример, постепенное снятие подсказок, мгновенная обратная связь и повторная проверка ошибок.

**Предположения для MVP:** один Next.js-проект; роли `STUDENT`, `TEACHER`, `ADMIN`; учитель назначает ученику набор задач; пользовательские данные не попадают в публичный кэш; внешний запуск кода не выполняется внутри процесса Next.js.

## 2. Ключевые архитектурные решения

| Решение | Выбор | Почему / цена решения |
|---|---|---|
| Приложение | Next.js App Router, TypeScript, Tailwind CSS; модульный монолит | Один deploy и одна граница авторизации проще для MVP. Домен разделён на features/services, чтобы позже отделять нагрузочные части без переписывания всего продукта. |
| API | Route Handlers `/api/*` и серверные сервисы; Zod для входных схем | UI и API используют один доменный слой. Не возвращать Prisma-модели напрямую: наружу отдавать отдельные DTO. |
| БД | PostgreSQL + Prisma; управляемый PostgreSQL можно разместить, например, в Supabase | Реляционные связи и транзакции подходят для заданий, назначений и истории попыток. Не открывать прямой доступ к БД из браузера; все проверки прав выполняются на сервере. |
| Аутентификация | Auth.js + серверная проверка роли и владельца каждой записи | Доступ к кабинету нельзя считать защищённым только из-за скрытой кнопки или middleware. Проверять полномочия при каждом серверном запросе. |
| Импорт источников | Отдельная Python CLI/плановая задача в том же репозитории, не публичный API | Для HTML использовать `requests` + BeautifulSoup; Playwright рассматривать только если страница действительно требует JS и автоматизация разрешена. При росте нагрузки импорт можно вынести в worker. |
| Запуск Python/C++ | Отдельный изолированный runner — только на последующем этапе | Нельзя запускать пользовательский код через `eval`, shell или обычный API-процесс Next.js. Нужны ограничения CPU/памяти/времени, отсутствие сети и одноразовая среда. |

**Отложенные альтернативы:** отдельный FastAPI для всего API сейчас добавил бы второй deploy, дублирование авторизации и контрактов без ясной выгоды для MVP. Python-парсер остаётся отдельной CLI/worker-задачей; если позже появится тяжёлый парсинг или раннер кода, соответствующий модуль можно вынести в сервис. Supabase можно использовать как управляемый PostgreSQL-хост, но клиент не получает прямого доступа к таблицам: серверный слой остаётся единой точкой авторизации.

### Поток данных

```text
Браузер
  └─ Next.js App Router (Server Components; небольшие Client Components для фильтров/форм)
       ├─ Route Handlers / серверные действия
       ├─ Auth + RBAC + валидация Zod
       ├─ доменные сервисы: каталог, ответы, решения, ДЗ, прогресс
       └─ Prisma → PostgreSQL

Плановый импорт (Python CLI/worker)
  ├─ адаптер Яндекс ЕГЭ
  ├─ адаптер сайта К.Ю. Полякова
  ├─ нормализация → проверка схемы → дедупликация → журнал ImportRun
  └─ черновики заданий → ручная проверка → публикация
```

Публичный каталог можно кэшировать и инвалидировать после публикации контента. Кабинет, ответы, попытки и ДЗ должны иметь приватные заголовки (`no-store`) и не использовать общий кэш между пользователями.

## 3. Предлагаемая структура проекта

```text
.
├── docs/
│   └── architecture.md
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── scripts/
│   └── scraper/
│       ├── .gitignore
│       ├── README.md
│       ├── requirements.txt
│       ├── config.py
│       ├── utils.py
│       ├── parsers/
│       │   ├── __init__.py
│       │   ├── common.py
│       │   ├── polyakov.py
│       │   └── yandex.py
│       ├── normalizer.py
│       ├── mock_data.py
│       ├── main.py
│       └── tests/test_scraper.py
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── (marketing)/page.tsx
│   │   ├── (student)/
│   │   │   ├── tasks/page.tsx
│   │   │   ├── tasks/[taskId]/page.tsx
│   │   │   └── dashboard/page.tsx
│   │   ├── (teacher)/
│   │   │   ├── homework/page.tsx
│   │   │   └── homework/new/page.tsx
│   │   └── api/
│   │       ├── tasks/route.ts
│   │       ├── tasks/[taskId]/route.ts
│   │       ├── tasks/[taskId]/attempts/route.ts
│   │       ├── tasks/[taskId]/solution/route.ts
│   │       ├── homework/route.ts
│   │       └── dashboard/route.ts
│   ├── components/
│   │   ├── ui/                 # базовые доступные компоненты и токены
│   │   ├── motion/             # локальные обёртки для React Bits
│   │   └── layout/
│   ├── features/
│   │   ├── tasks/              # каталог, фильтры, карточка, ответ
│   │   ├── solutions/          # шаги разбора, генерация, ревью
│   │   ├── homework/           # назначение и выполнение ДЗ
│   │   ├── progress/           # история попыток и агрегаты
│   │   └── code-editor/        # Monaco; execution — только отдельным runner
│   ├── server/
│   │   ├── auth/               # сессия, роли, ownership checks
│   │   ├── db/                 # Prisma client и репозитории
│   │   ├── services/           # бизнес-логика по доменам
│   │   └── validators/         # Zod-схемы API
│   ├── lib/
│   │   ├── constants/
│   │   ├── answer-normalization/
│   │   └── env.ts
│   └── types/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── .env.example
├── next.config.ts
├── package.json
└── tsconfig.json
```

Границы модулей — по предметной области. `app/` отвечает за маршруты и композицию страниц; `features/` — за UI предметных областей; доступ к БД и права пользователя остаются в `server/`.

## 4. Предлагаемая схема данных (Prisma/PostgreSQL)

Основные связи:

```text
User ──< HomeworkAssignment >── User
TaskType ──< Task >──< Topic
Task ──< TaskSource >── Source ──< ImportRun
Task ──< Solution
Task ──< Attempt >── User
User ──< Progress >── Task
HomeworkAssignment ──< HomeworkTask >── Task
HomeworkTask ──0..1 HomeworkTaskProgress
Task ──< CodeTestCase
```

Ниже — схема-основа для обсуждения. `Task.expectedAnswer` и скрытые тесты являются серверными данными и никогда не должны попадать в публичный DTO каталога.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserRole {
  STUDENT
  TEACHER
  ADMIN
}

enum Difficulty {
  BASIC
  STANDARD
  ADVANCED
}

enum AnswerFormat {
  TEXT
  INTEGER
  DECIMAL
  CODE
}

enum TaskPublicationStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}

enum ProgressStatus {
  NOT_STARTED
  IN_PROGRESS
  COMPLETED
  INCORRECT
}

enum AttemptResult {
  CORRECT
  INCORRECT
  EXECUTION_ERROR
}

enum SolutionOrigin {
  EDITORIAL
  AI_GENERATED
  IMPORTED
}

enum SolutionStatus {
  DRAFT
  IN_REVIEW
  VERIFIED
  PUBLISHED
  REJECTED
}

enum RightsStatus {
  UNKNOWN
  LINK_ONLY
  ATTRIBUTION_REQUIRED
  PERMISSION_GRANTED
  RESTRICTED
}

enum ImportRunStatus {
  RUNNING
  SUCCEEDED
  PARTIAL
  FAILED
}

enum HomeworkStatus {
  DRAFT
  ASSIGNED
  CLOSED
  ARCHIVED
}

enum TestVisibility {
  PUBLIC
  HIDDEN
}

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  role          UserRole  @default(STUDENT)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  accounts          Account[]
  sessions          Session[]
  authoredHomework  HomeworkAssignment[] @relation("HomeworkAuthor")
  assignedHomework HomeworkAssignment[] @relation("HomeworkStudent")
  attempts          Attempt[]
  progress          Progress[]
  reviewedSolutions Solution[]           @relation("SolutionReviewer")
}

// Стандартные таблицы Auth.js Prisma Adapter.
model Account {
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([provider, providerAccountId])
}

model Session {
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

model TaskType {
  id          String   @id @default(cuid())
  number      Int      @unique // тип задания ЕГЭ: 1–27
  slug        String   @unique
  title       String
  description String?  @db.Text
  tasks       Task[]
  createdAt   DateTime @default(now())
}

model Topic {
  id        String      @id @default(cuid())
  slug      String      @unique
  name      String      @unique
  taskLinks TaskTopic[]
}

model Task {
  id             String                @id @default(cuid())
  taskTypeId     String
  statement      String                @db.Text
  answerFormat   AnswerFormat           @default(TEXT)
  expectedAnswer String?               @db.Text
  difficulty     Difficulty             @default(STANDARD)
  status         TaskPublicationStatus  @default(DRAFT)
  createdAt      DateTime               @default(now())
  updatedAt      DateTime               @updatedAt

  taskType      TaskType       @relation(fields: [taskTypeId], references: [id], onDelete: Restrict)
  topicLinks    TaskTopic[]
  sourceRecords TaskSource[]
  solutions     Solution[]
  homeworkLinks HomeworkTask[]
  codeTests     CodeTestCase[]
  attempts      Attempt[]
  progress      Progress[]

  @@index([taskTypeId, status, difficulty])
  @@index([status, createdAt])
}

model TaskTopic {
  taskId  String
  topicId String
  task    Task  @relation(fields: [taskId], references: [id], onDelete: Cascade)
  topic   Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@id([taskId, topicId])
  @@index([topicId])
}

model Source {
  id                String   @id @default(cuid())
  key               String   @unique // yandex_ege, kpolyakov, etc.
  displayName       String
  baseUrl           String
  termsUrl          String?
  crawlApproved     Boolean  @default(false)
  policyReviewedAt  DateTime?
  taskRecords       TaskSource[]
  importRuns        ImportRun[]
  createdAt         DateTime @default(now())
}

model TaskSource {
  id            String      @id @default(cuid())
  taskId        String
  sourceId      String
  canonicalUrl  String
  externalId    String?
  officialAnswer String?    @db.Text
  rightsStatus  RightsStatus @default(UNKNOWN)
  contentHash   String
  adapterMetadata Json?
  fetchedAt     DateTime    @default(now())

  task   Task   @relation(fields: [taskId], references: [id], onDelete: Restrict)
  source Source @relation(fields: [sourceId], references: [id], onDelete: Restrict)

  @@unique([sourceId, canonicalUrl])
  @@index([taskId])
  @@index([contentHash])
}

model ImportRun {
  id            String         @id @default(cuid())
  sourceId      String
  status        ImportRunStatus @default(RUNNING)
  startedAt     DateTime       @default(now())
  finishedAt    DateTime?
  recordsRead   Int            @default(0)
  createdCount  Int            @default(0)
  updatedCount  Int            @default(0)
  errorSummary  String?        @db.Text

  source Source @relation(fields: [sourceId], references: [id], onDelete: Restrict)

  @@index([sourceId, startedAt])
}

model Solution {
  id             String         @id @default(cuid())
  taskId         String
  version        Int
  origin         SolutionOrigin
  status         SolutionStatus @default(DRAFT)
  steps          Json           // структурированные шаги: цель, объяснение, формула, пример, типичная ошибка
  generationModel String?
  reviewerId     String?
  reviewedAt     DateTime?
  publishedAt    DateTime?
  createdAt      DateTime       @default(now())
  updatedAt      DateTime       @updatedAt

  task     Task  @relation(fields: [taskId], references: [id], onDelete: Restrict)
  reviewer User? @relation("SolutionReviewer", fields: [reviewerId], references: [id], onDelete: SetNull)

  @@unique([taskId, version])
  @@index([taskId, status])
}

model HomeworkAssignment {
  id          String        @id @default(cuid())
  teacherId   String
  studentId   String
  title       String
  instructions String?     @db.Text
  status      HomeworkStatus @default(DRAFT)
  assignedAt  DateTime?
  dueAt       DateTime?
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt

  teacher  User          @relation("HomeworkAuthor", fields: [teacherId], references: [id], onDelete: Restrict)
  student  User          @relation("HomeworkStudent", fields: [studentId], references: [id], onDelete: Restrict)
  tasks    HomeworkTask[]
  attempts Attempt[]

  @@index([studentId, dueAt])
  @@index([teacherId, createdAt])
}

model HomeworkTask {
  assignmentId String
  taskId       String
  position     Int
  points       Int                   @default(1)
  assignment   HomeworkAssignment    @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  task         Task                  @relation(fields: [taskId], references: [id], onDelete: Restrict)
  progress     HomeworkTaskProgress?

  @@id([assignmentId, taskId])
  @@unique([assignmentId, position])
  @@index([taskId])
}

// Прогресс по задаче именно в контексте конкретного ДЗ.
model HomeworkTaskProgress {
  assignmentId String
  taskId       String
  status       ProgressStatus @default(NOT_STARTED)
  attemptCount Int            @default(0)
  lastAttemptAt DateTime?
  completedAt  DateTime?
  updatedAt    DateTime       @updatedAt

  homeworkTask HomeworkTask @relation(fields: [assignmentId, taskId], references: [assignmentId, taskId], onDelete: Cascade)

  @@id([assignmentId, taskId])
}

// Агрегированный прогресс ученика по задаче вне привязки к одному ДЗ.
model Progress {
  id            String         @id @default(cuid())
  userId        String
  taskId        String
  status        ProgressStatus @default(NOT_STARTED)
  attemptCount  Int            @default(0)
  lastAttemptAt DateTime?
  completedAt   DateTime?
  updatedAt     DateTime       @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  task Task @relation(fields: [taskId], references: [id], onDelete: Restrict)

  @@unique([userId, taskId])
  @@index([userId, status])
}

model Attempt {
  id                   String        @id @default(cuid())
  userId               String
  taskId               String
  homeworkAssignmentId String?
  submittedAnswer      String?       @db.Text
  submittedCode        String?       @db.Text
  codeLanguage         String?
  result               AttemptResult
  feedback             String?       @db.Text
  durationSeconds      Int?
  createdAt            DateTime      @default(now())

  user               User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  task               Task                @relation(fields: [taskId], references: [id], onDelete: Restrict)
  homeworkAssignment HomeworkAssignment? @relation(fields: [homeworkAssignmentId], references: [id], onDelete: Restrict)

  @@index([userId, taskId, createdAt])
  @@index([homeworkAssignmentId, taskId, createdAt])
}

model CodeTestCase {
  taskId         String
  position       Int
  visibility     TestVisibility @default(PUBLIC)
  inputData      String         @db.Text
  expectedOutput String         @db.Text
  task           Task           @relation(fields: [taskId], references: [id], onDelete: Cascade)

  @@id([taskId, position])
  @@index([taskId, visibility])
}
```

### Пояснения к схеме

- `TaskType` — тип ЕГЭ №1–27; `Topic` — дополнительная тема, поэтому одна задача может иметь несколько тем.
- `TaskSource` хранит происхождение и ссылку на оригинал; `ImportRun` делает импорт наблюдаемым и повторяемым. Полный исходный HTML не копируется автоматически.
- `Task.statement` рендерится как обычный текст или проверенный Markdown; произвольный HTML из источника нельзя вставлять через `dangerouslySetInnerHTML`.
- `Solution.steps` хранит последовательность шагов, а не один длинный текст. `AI_GENERATED` начинает как `DRAFT`; ученику показываются только решения со статусом `PUBLISHED`.
- `Attempt` — неизменяемая история ответов. `Progress` и `HomeworkTaskProgress` — агрегаты для кабинета; обновляются в одной транзакции с попыткой.
- Задачи, назначения и попытки архивируются статусом; физическое удаление не должно стирать историю прогресса. Для этого перед production миграцией нужно закрепить подходящие `onDelete` ограничения.
- `CodeTestCase.visibility = HIDDEN` означает, что тесты доступны только серверному проверяющему/изолированному runner, не API каталога.
- На следующем техническом проходе Prisma-схему нужно проверить командой `prisma validate`, а миграцию — прогнать на чистой PostgreSQL до реализации страниц.

## 5. Черновой контракт API

| Метод и маршрут | Назначение | Ограничения |
|---|---|---|
| `GET /api/tasks?number=&topic=&difficulty=&q=&cursor=` | Фильтрованный каталог с пагинацией | Возвращает только опубликованные задачи и публичные поля. |
| `GET /api/tasks/:taskId` | Условие, тип, темы, уровень и доступные примеры | Не содержит эталонный ответ, скрытые тесты или черновое решение. |
| `POST /api/tasks/:taskId/attempts` | Проверка ответа/кода и запись попытки | Авторизация, Zod-валидация, лимит частоты, нормализация ответа; транзакционно обновляет агрегаты. |
| `GET /api/tasks/:taskId/solution` | Получение пошагового разбора | Только опубликованное решение; сервер решает, когда оно доступно. |
| `GET /api/dashboard` | Прогресс, последние попытки, назначенное ДЗ | Только данные текущего пользователя; `private, no-store`. |
| `POST /api/homework` | Создание ДЗ учителем | Проверка роли `TEACHER`/`ADMIN`, ученика и существования каждого задания. |
| `GET /api/homework/:id` | Просмотр назначенного ДЗ | Только назначенный ученик, автор-учитель или администратор. |
| `PATCH /api/homework/:id` | Изменение статуса/состава до выдачи | Проверка владельца и запрет изменения закрытого ДЗ. |

Для ответов API использовать стабильные коды ошибок (`400`, `401`, `403`, `404`, `409`, `422`, `429`) и единый формат ошибки. Для каждого запроса отдельно проверять роль и ownership — одного middleware недостаточно.

## 6. React Bits: компоненты и места использования

Компоненты выбраны с официального каталога [React Bits](https://reactbits.dev/get-started/index); это локальные визуальные слои, а не фундаментальная логика продукта.

1. **[Soft Aurora](https://reactbits.dev/backgrounds/soft-aurora)** — мягкий фон первого экрана главной. Ограничить яркость и скорость, держать контраст текста, загружать как изолированный клиентский компонент; на мобильном/при `prefers-reduced-motion` показывать статичный CSS-градиент.
2. **[Blur Text](https://reactbits.dev/text-animations/blur-text)** — однократное появление заголовка/подзаголовка главной. Текст остаётся обычным HTML и полностью доступен до/без анимации; не запускать цикл.
3. **[Spotlight Card](https://reactbits.dev/components/spotlight-card)** — деликатная подсветка карточек каталога. Карточка остаётся семантической ссылкой/кнопкой; фокус с клавиатуры получает равноценное оформление, содержимое не зависит от hover.
4. **[Border Glow](https://reactbits.dev/components/border-glow)** — акцентная рамка блока обратной связи после верного ответа или карточки «решение проверено». Успех обозначать также текстом и иконкой, а не только цветом; не использовать постоянное сильное свечение по всей сетке.

Общие правила для анимаций: учитывать `prefers-reduced-motion`, не анимировать смысловую информацию вместо её показа, проверить контраст WCAG AA (не менее 4.5:1 для обычного текста) и клавиатурную навигацию; интерактивные зоны проектировать mobile-first с удобной областью касания. Крупные WebGL/canvas-фоны лениво загружать и заменять статическим fallback. По умолчанию страницы — Server Components; `use client` только там, где нужны состояние, события или browser API.

## 7. Педагогический сценарий и качество контента

- Разбор строится по шагам: цель → ключевое наблюдение → решение с формулой/кодом → контрольный вопрос → типичная ошибка → короткий итог.
- Сначала показывать одну разобранную модель, затем давать задачу с подсказкой, после чего убирать подсказку. Ошибка должна вести к объяснению конкретного шага, а не только к сообщению «неверно».
- Сохранять историю попыток; прогресс и текущий статус — отдельные агрегаты. Ученику доступна повторная попытка.
- Сгенерированные моделью решения маркируются как черновики и не публикуются автоматически. Перед публикацией — проверка ответа, вычислений/кода и методической ясности; для кода — тесты.
- Для №26/27 предусмотреть Monaco Editor и набор публичных примеров. Исполнение пользовательского кода — позже, только в отдельной изоляции; не в браузерном `eval` и не в API-процессе.

## 8. Импорт, отказоустойчивость и права на материалы

Целевые адаптеры Этапа 2: Яндекс ЕГЭ и сайт К.Ю. Полякова. До автоматического сбора необходимо отдельно проверить условия использования, `robots.txt` и допустимость хранения/повторной публикации условий и ответов. Ссылки и авторство сохраняются всегда; если право на копирование не подтверждено, хранить только разрешённые метаданные/ссылку или использовать отдельно подготовленный материал. Сам факт публичной доступности страницы не означает разрешение перепубликовывать её текст.

Для разрешённого импорта:

- идентифицирующий `User-Agent` с контактом проекта, таймауты, малый лимит страниц и задержки между запросами; для хрупких сайтов начать с интервала порядка нескольких секунд и уточнить его по правилам источника;
- уважать `robots.txt`, `Retry-After`, ограничение частоты и условия сайта; retries — с exponential backoff и jitter, с конечным числом попыток;
- не обходить CAPTCHA, логины, антибот-защиту, IP-блокировки или лимиты; при запрете/блокировке остановить сбор и перейти к разрешённому API/ручной процедуре;
- адаптер сначала выдаёт нормализованный JSON/JSONL и проходит валидацию; затем dry-run, проверка дублей по canonical URL/hash, идемпотентный upsert и журнал `ImportRun`;
- если селекторы не нашли ожидаемую структуру, импорт завершается `PARTIAL`/`FAILED`, задача не публикуется, администратору доступен отчёт; уже проверенный каталог остаётся доступен.

Нормализованная запись в обмене примерно такая: `sourceKey`, `sourceUrl`, `sourceTaskId`, `examNumber`, `statement`, `topics[]`, `difficulty`, `answerFormat`, `officialAnswer?`, `contentHash`, `rightsStatus`, `fetchedAt`. Это формат-предложение для Этапа 2, не контракт конкретного сайта.

## 9. Последовательность реализации и точка подтверждения

1. **Этап 1 — архитектура: завершён.** Зафиксированы дерево, схема, API и UI-паттерны (этот документ).
2. **Этап 2 — импорт: завершён как CLI-прототип.** Добавлены два адаптера, нормализация, JSON, dry-run/retry и тесты; offline mock проверен. Живой сбор не запускался, разрешённость источников и права на публикацию не подтверждены.
3. **Этап 3 — UI-прототип: реализован.** Добавлены главная, каталог, страница задания, кабинет, Route Handlers и Prisma seed. Seed и миграции требуют доступной PostgreSQL и не считаются выполненными до успешного запуска.
4. **Этап 4 — проверенные ответы и разборы:** следующий этап; добавить аутентификацию/RBAC, редактор и процесс проверки контента, сохранить пользовательский код вне API-процесса.
5. **Этап 5 — ДЗ:** выдача заданий учителем, кабинет, прогресс и история.

Перед production отдельно внедрить Auth.js и ownership checks из раздела 2. Сейчас кабинет использует анонимную cookie-сессию без персональных данных; демонстрационные попытки без PostgreSQL хранятся только в памяти процесса.
