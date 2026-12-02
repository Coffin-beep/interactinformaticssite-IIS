# Scraper: запуск, проверка и публикация данных

Эта инструкция описывает текущую работу scraper и границы импорта в сайт. **Сбор в JSON и публикация на сайте — разные операции.** Парсер сам не меняет файлы сайта и не записывает данные в PostgreSQL.

## 1. Установка

Создайте виртуальное окружение и установите зависимости из корня репозитория.

Windows PowerShell:

```powershell
py -m venv scripts/scraper/.venv
.\scripts\scraper\.venv\Scripts\Activate.ps1
python -m pip install -r scripts/scraper/requirements.txt
```

Если PowerShell сообщает, что выполнение сценариев запрещено, разрешите его только для текущего окна и повторите активацию:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\scraper\.venv\Scripts\Activate.ps1
```

Linux/macOS (bash или zsh):

```bash
python3 -m venv scripts/scraper/.venv
source scripts/scraper/.venv/bin/activate
python -m pip install -r scripts/scraper/requirements.txt
```

Для разбора сохранённого HTML Chromium не нужен: этот режим полностью офлайн.

## 2. Разобрать сохранённую страницу Полякова

```bash
python scripts/scraper/main.py \
  --saved-polyakov-html "/полный/путь/к/странице.html" \
  --output scripts/scraper/data/review/polyakov-review.json
```

Чтобы оставить только официальный номер задания ЕГЭ, например № 1:

```bash
python scripts/scraper/main.py \
  --saved-polyakov-html "/полный/путь/к/странице.html" \
  --task-number 1 \
  --output scripts/scraper/data/review/polyakov-task-1-review.json
```

Без `--task-number` парсер обработает все варианты, которые есть в этом HTML-файле. Для нескольких локально сохранённых страниц запускайте команду для каждой страницы с **одним и тем же новым `--output`**: записи будут объединяться по `source` и `external_id`, а уже назначенные внутренние номера сохранятся. Новый файл в `data/review/` начинает чистый набор. Сам каталог `data/review/` исключён из Git, поскольку там может находиться скопированный текст источника.

Режим не делает сетевых запросов и не требует папки `*_files`: парсер восстанавливает поддерживаемую статическую разметку из HTML, а изображения и файлы записывает как ссылки. Он не скачивает изображения. `--task-number` означает официальный номер ЕГЭ (1–27), а не внутренний номер варианта.

> Не запускайте `python scripts/scraper/main.py` без offline-флага, если нужен только локальный разбор: обычный режим выбирает сетевые источники. Живой сбор допустим только после отдельной проверки правил и прав источника. Не обходите CAPTCHA, авторизацию или ограничения сайта.

## 3. Что проверить в JSON

Каждая нормализованная запись содержит, среди прочего:

- `source` и `external_id` — источник и его ID варианта; у Полякова источник обозначается `kpolyakov`;
- `task_number` — официальный номер задания ЕГЭ;
- `catalog_number` — внутренний номер варианта в каталоге сайта, независимый от `task_number`;
- `condition`, `topic`, `difficulty` — условие и метаданные;
- `image_url` и `media_refs` — абсолютные ссылки и сведения об исходных файлах; сами файлы не скачиваются;
- `answer` и `solution_draft` — ответ/черновик разбора, если они действительно найдены; иначе значение остаётся `null`;
- `parsed_at` — время нормализации в ISO-8601 UTC.

Перед любым импортом проверьте число записей, уникальность `external_id`, официальные номера, условия, ссылки на изображения и наличие ответов. Например:

```bash
python - <<'PY'
import json
from pathlib import Path

path = Path("scripts/scraper/data/review/polyakov-review.json")
records = json.loads(path.read_text(encoding="utf-8"))
print("Записей:", len(records))
print("Уникальных ID:", len({r["external_id"] for r in records}))
print("С изображением:", sum(bool(r.get("image_url")) for r in records))
print("С ответом:", sum(r.get("answer") is not None for r in records))
print("Без ответа:", sum(r.get("answer") is None for r in records))
PY
```

Отсутствующий ответ не восстанавливается догадкой. В текущем сайте автоматическая проверка для задания без `expectedAnswer` недоступна; подробный разбор также не появится без отдельной проверенной записи решения.

## 4. Как запустить сайт

Локальный просмотр сайта:

```bash
cp .env.example .env
npm install
npm run dev
```

Если `DATABASE_URL` пустой, каталог сайта использует `scripts/scraper/data/authored_tasks.json` — локальный авторский набор. Он не читает JSON из `data/review/` или `data/tasks.json`.

Для локальной PostgreSQL-настройки задайте реальный `DATABASE_URL`, затем выполните начальную миграцию и seed:

```bash
npx prisma migrate dev --name init
npm run db:seed
```

В этом репозитории пока нет сохранённых Prisma-миграций. Seed загружает только проверенный авторский каталог из `scripts/scraper/data/authored_tasks.json` вместе с решениями из `data/solutions.json`; он не читает scraper review JSON и не запускает scraping. Не подставляйте внешние задачи в эти авторские файлы и не запускайте seed в ожидании импорта scraper-данных.

## 5. Импорт проверенных вариантов задания № 1

Для локального файла `scripts/scraper/data/review/polyakov-review.json` есть отдельный импортёр; он не меняет `prisma/seed.ts`. Сначала запустите в корне репозитория проверку без доступа к БД:

```bash
npm run db:import:polyakov-review -- --dry-run
```

Импортёр требует ровно 170 уникальных записей официального задания № 1, уникальные `external_id` и `catalog_number`, а также HTTPS-ссылки с домена `kpolyakov.spb.ru`. Отсутствующие изображения и ответы разрешены и сохраняются как `null`. Файл review игнорируется Git и не нужно копировать его в `tasks.json`, `authored_tasks.json` или `data/solutions.json`.

Перед первой записью проверьте точный целевой PostgreSQL URL в `.env` или окружении и обновите схему именно этой базы:

```bash
npm run db:generate
npx prisma db push
npm run db:import:polyakov-review -- --apply
```

**Не запускайте `npx prisma db push` с пустым или непроверенным `DATABASE_URL`**: Prisma CLI в этом проекте имеет локальный fallback. Сам импортёр отказывается писать без явного PostgreSQL URL; dry-run не подключается к БД. Каждая новая запись сохраняется как `Task` с `status=DRAFT`, `TaskSource.rightsStatus=UNKNOWN`, source ID и метаданными. Источник/ответы/условия не публикуются автоматически. Повтор с тем же содержимым идемпотентен; изменившаяся запись приводит к остановке без перезаписи существующих вариантов. Внутренние номера БД назначаются выше текущего максимума `Task.catalogNumber`, чтобы не столкнуться с авторскими заданиями; исходный `catalog_number` JSON сохраняется в метаданных источника. Официальный `TaskType.number=1` остаётся отдельным фильтром.

Публичные запросы сайта берут только `PUBLISHED` задания. Перед ручным переводом записей в `PUBLISHED` проверьте права на воспроизведение текста/изображений и корректность ответа; право нельзя отмечать как `PERMISSION_GRANTED` без подтверждения. Если `answer` равен `null`, автоматическая проверка ответа недоступна. Изображение отображается на странице задания только для безопасного HTTPS URL. Черновик решения не импортируется и не считается проверенным.

`npm run db:seed` по-прежнему загружает только авторский каталог и решения. Не используйте seed для внешних записей.

## 6. Синтетический режим для разработки

Чтобы проверить CLI без внешнего источника и без сохранённой страницы:

```bash
python scripts/scraper/main.py --offline-mock --output /tmp/scraper-mock.json
```

Это только синтетические данные для разработки; они также не загружаются в каталог сайта.
