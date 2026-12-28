# Каталог фильмов и сериалов

Учебное веб-приложение для курса «Практический курс веб-разработки».

## Автор

Бабаджанян Арташ Григорьевич, группа ФТ24ДР62ПИ1.

## Тема и основной сценарий

Каталог фильмов и сериалов помогает зрителю вести личный список
просмотренного и запланированного. Пользователь регистрируется, добавляет
фильм или сериал, отмечает статус просмотра, ставит оценку и добавляет
понравившееся в избранное. Записи хранятся в Supabase и видны только
их владельцу.

## Опубликованное приложение

- Сайт: https://course-app-catalog.onrender.com
- Backend: https://course-app-api-pi2w.onrender.com/api/health

Бесплатный backend засыпает после 15 минут без запросов, первый запрос
после этого может занять около минуты. Как устроена публикация —
в `docs/deployment.md`.

## Стек

Frontend: React, TypeScript, Vite, Supabase (PostgreSQL).
Backend: Node.js, TypeScript, Express, supabase-js (папка `backend`, ЛР 8–10).

## Запуск

1. Создайте проект Supabase и выполните в SQL Editor по порядку:
   `supabase/migrations/202611082300_initial_schema.sql`,
   `supabase/migrations/202611082310_media_entries_owner_policies.sql`,
   `supabase/migrations/202612141200_media_genre_link.sql`,
   затем `supabase/seed.sql`.
2. В Authentication → URL Configuration добавьте адрес Vite
   (например `http://localhost:5173`) в Redirect URLs.
3. Скопируйте `frontend/.env.example` в `frontend/.env.local` и укажите
   URL проекта, publishable key и адрес backend.
4. Скопируйте `backend/.env.example` в `backend/.env` и укажите те же
   URL проекта и publishable key.
5. Запустите две программы в двух терминалах из корня проекта.

Backend (порт 3000):

```bash
cd backend
npm ci
npm run dev
```

Frontend (порт 5173):

```bash
cd frontend
npm ci
npm run dev
```

Проверка backend: `http://localhost:3000/api/health` возвращает `{"status":"ok"}`.

## Переменные окружения

- `VITE_SUPABASE_URL` — URL проекта Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — publishable key.
- `VITE_API_BASE_URL` — адрес backend, локально `http://localhost:3000`.

Backend (`backend/.env`):

- `SUPABASE_URL` — URL проекта Supabase, обязательная.
- `SUPABASE_PUBLISHABLE_KEY` — publishable key, обязательная.
- `PORT` — порт backend, по умолчанию `3000`.
- `FRONTEND_ORIGIN` — точный адрес сайта для CORS, обязательная.
- `HOST` — адрес, на котором слушает backend, по умолчанию `0.0.0.0`.

Без обязательных переменных backend не запускается и пишет, какой не хватает.
Значения хранятся только в `frontend/.env.local` и `backend/.env`, которые
не попадают в Git. Secret key, service_role и пароль базы не используются.

## Проверка сборки

Backend: в папке `backend` выполните `npm run typecheck`, `npm test`
и `npm run build`, затем `npm start` запускает собранный сервер.

Frontend: остановите dev через Ctrl+C. Выполните в `frontend`:
```bash
npm run build
npm run preview
```

## Что работает сейчас

Регистрация, вход и выход, личный каталог в Supabase. Список показывает
название жанра и фильтруется в запросе к базе по названию, статусу и жанру.
Адреса приложения:

- `/auth` — вход и регистрация
- `/media` — список записей с поиском по названию, фильтрами по статусу и жанру
- `/media/:id` — подробности записи, удаление с подтверждением
- `/media/new` — добавление записи через backend (`POST /api/media`)
- `/media/:id/edit` — редактирование записи
- `/summary` — сводка: всего записей, просмотрено и средняя оценка;
   считается на backend по базе (`GET /api/summary`), можно выбрать фильмы
  или сериалы. Описание API — в `docs/api.md`

Все адреса `/media` и `/summary` доступны только после входа.

## Схема данных и доступ

- `genres` — публичный справочник жанров. Читают все, изменять из браузера нельзя.
- `media_entries` — личные записи (`owner_id` → `auth.users.id`,
  `genre_id` → `genres.id`). Читает, создаёт, изменяет и удаляет только
  владелец: четыре политики RLS с условием `auth.uid() = owner_id`.

SQL схемы и прав — в `supabase/migrations`, начальные жанры — в `supabase/seed.sql`.
Скрытие маршрутов в интерфейсе (`RequireAuth`) — удобство, настоящую защиту
выполняют RLS и права PostgreSQL.

## Источник справочника жанров

Жанры загружаются из таблицы Supabase `genres` через сервис
`frontend/src/services/genres.ts`, который проверяет ошибку запроса и структуру
ответа. В записи хранится id жанра, в форме показывается его название.
Пока справочник не загружен или жанр не выбран, сохранить запись нельзя.
Кнопка «Обновить справочник» загружает жанры заново, не стирая черновик.

## Текущие ограничения

Жанры — общий справочник: через интерфейс они не изменяются, а жанр,
используемый в записях, база удалить не даёт (RESTRICT).
Через backend идут создание записи и сводка. Чтение списка, изменение
и удаление работают напрямую с Supabase под RLS. Если backend остановлен,
создать запись и рассчитать сводку нельзя, остальное продолжает работать.
Опубликованный backend размещён на бесплатном тарифе и засыпает без запросов.

## Использование ИИ

ИИ помогал разобрать ошибки при установке Node и npm и объяснял
назначение файлов проекта. Код, запуск приложения и сборку
я проверил самостоятельно.


