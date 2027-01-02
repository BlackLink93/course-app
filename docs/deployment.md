# Публикация приложения (ЛР 10)

- Сайт: https://course-app-catalog.onrender.com
- Backend: https://course-app-api-pi2w.onrender.com
- Репозиторий: https://github.com/BlackLink93/course-app, ветка `main`

Обе части размещены на Render и обновляются после push в `main`.
База и вход — в Supabase. Версия Node указана в `.node-version`.

## Backend (Web Service)

- Root Directory: `backend`
- Build Command: `npm ci && npm run build`
- Start Command: `npm start`
- Переменные: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `FRONTEND_ORIGIN`
- Необязательная: `TMDB_TOKEN` — ключ TMDB (API Read Access Token) для поиска
  постеров. Это секрет: он хранится только здесь и в `backend/.env`.
- `YOUTUBE_API_KEY` — ключ YouTube Data API, необязательный. Ограничьте его одним API в Google Cloud.
- `KINOPOISK_API_KEY` — ключ API Кинопоиска, без него поиск фильмов не работает. Тоже секрет.

`PORT` задаёт Render. Сервер слушает `0.0.0.0`, иначе хостинг не сможет
передать ему запросы. `FRONTEND_ORIGIN` — точный адрес сайта без `/` в конце.

## Frontend (Static Site)

- Root Directory: `frontend`
- Build Command: `npm ci && npm run build`
- Publish Directory: `dist`
- Переменные: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
  `VITE_API_BASE_URL` (адрес backend без `/api` и без `/` в конце)

Значения `VITE_*` попадают в код сайта при сборке и видны всем, поэтому
секретов среди них нет. После их изменения сайт нужно собрать заново.

Правило для внутренних адресов: `/*` → `/index.html`, действие Rewrite.
Без него обновление страницы `/stats` дало бы 404.

Заголовки сайта (раздел Headers), путь `/*`:

- `X-Frame-Options`: `DENY` — сайт нельзя вставить в чужую страницу
- `X-Content-Type-Options`: `nosniff`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`

Остальные правила (CSP) сборка сама записывает в `index.html`.

## Supabase

1. В SQL Editor по порядку: три миграции с `202611…` и `202612141200…`,
   `supabase/seed.sql`, затем по порядку все миграции с `20261229…` и новее.
   Миграция `202612290300…` создаёт закрытое хранилище `posters`.
2. Authentication → URL Configuration:
   - Site URL: `https://course-app-catalog.onrender.com`
   - Redirect URLs: `https://course-app-catalog.onrender.com`,
     `https://course-app-catalog.onrender.com/**` и адреса localhost для разработки.
3. Подтверждение email включено.
4. Владелец сайта, чьи ссылки видят все, добавляется вручную в SQL Editor:
   `insert into public.catalog_admins (user_id) values ('<id из Authentication → Users>');`

## Обновление

Сначала выполните в Supabase новые миграции, потом отправляйте код в `main`.
Наоборот нельзя: новый сайт читает столбцы, которых в базе ещё нет.
Исключение — миграции, которые удаляют столбец или таблицу (`202612300400…`,
`202701020200…`): их выполняйте после того, как новый код заработал.

## Проверка после публикации

1. `/api/health` возвращает `{"status":"ok"}`.
2. Вход, создание записи и сводка работают на сайте.
3. Обновление `/stats` не даёт 404.

## Ограничения

- Backend засыпает после 15 минут без запросов, первый запрос после
  этого занимает около минуты.
- Встроенная почта Supabase отправляет не больше 2 писем в час и только
  на адреса участников проекта.
