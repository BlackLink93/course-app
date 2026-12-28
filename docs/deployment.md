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
Без него обновление страницы `/summary` дало бы 404.

## Supabase

1. Схема создаётся файлами из `supabase/migrations` по порядку имён,
   затем `supabase/seed.sql`.
2. Authentication → URL Configuration:
   - Site URL: `https://course-app-catalog.onrender.com`
   - Redirect URLs: `https://course-app-catalog.onrender.com`,
     `https://course-app-catalog.onrender.com/**` и адреса localhost для разработки.
3. Подтверждение email включено.

## Проверка после публикации

1. `/api/health` возвращает `{"status":"ok"}`.
2. Вход, создание записи и сводка работают на сайте.
3. Обновление `/summary` не даёт 404.

## Ограничения

- Backend засыпает после 15 минут без запросов, первый запрос после
  этого занимает около минуты.
- Встроенная почта Supabase отправляет не больше 2 писем в час и только
  на адреса участников проекта.
