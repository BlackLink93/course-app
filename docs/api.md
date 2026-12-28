# API backend (ЛР 9–10)

Backend — отдельная программа на Node.js, TypeScript и Express в папке `backend`.
Адрес по умолчанию: `http://localhost:3000`. Настройки берутся из `backend/.env`
(образец — `backend/.env.example`).
Опубликованный адрес: `https://course-app-api-pi2w.onrender.com`.

Успешный ответ всегда в виде `{ "data": ... }`, ошибка —
`{ "error": { "code", "message", "fields" } }`. Поле `fields` необязательное:
в нём пояснения к отдельным полям. Исключение — `/api/health`, он без `data`.

## Токен

Маршруты `/api/media` и `/api/summary` доступны только вошедшему пользователю.
Сайт передаёт токен текущей сессии Supabase в заголовке:

```
Authorization: Bearer <access token>
```

Backend проверяет токен через Supabase (`getUser`) и обращается к базе
от имени этого пользователя, поэтому действует RLS.

```
Нет токена     → 401 { "error": { "code": "UNAUTHORIZED", "message": "Требуется вход" } }
Неверный токен → 401 { "error": { "code": "UNAUTHORIZED", "message": "Сессия недействительна" } }
```

## GET /api/health

Проверка, что сервер запущен. Токен не нужен.

```
200 { "status": "ok" }
```

## POST /api/media

Создаёт запись каталога. Владелец — пользователь из токена.

Тело (`Content-Type: application/json`), не больше 100 КБ:

```
{ "title": "Дюна", "description": "", "kind": "movie", "status": "planned",
  "year": 2021, "rating": 8, "genre": "sci-fi", "favorite": false }
```

- `title` — от 3 до 100 символов без пробелов по краям;
- `description` — строка до 500 символов, может быть пустой;
- `kind` — `movie` или `series`;
- `status` — `planned`, `watching` или `watched`;
- `year` — целое число от 1888 до 2100;
- `rating` — целое число от 1 до 10;
- `genre` — id жанра из таблицы `genres`;
- `favorite` — `true` или `false`.

Все поля обязательны. Другие поля, в том числе `owner_id`, не принимаются.

```
201 { "data": { "id": "...", "owner_id": "...", "title": "Дюна", ..., "genres": { "id": "sci-fi", "name": "..." } } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "Проверьте поля записи", "fields": { "rating": "Целое число от 1 до 10" } } }
400 { "error": { "code": "INVALID_JSON", "message": "Тело запроса — некорректный JSON" } }
409 { "error": { "code": "CONFLICT", "message": "Такая запись уже есть" } }
413 { "error": { "code": "PAYLOAD_TOO_LARGE", "message": "Тело запроса больше 100 КБ" } }
```

409 возвращается, если база сообщит о нарушении уникальности. Сейчас названия
могут повторяться, поэтому при обычной работе этот ответ не возникает.

## GET /api/summary

Сводка по записям пользователя. Сервер сам читает их из базы, частями
по 500 строк, пока не прочитает все.

- `/api/summary` — все записи;
- `/api/summary?kind=movie` — только фильмы;
- `/api/summary?kind=series` — только сериалы.

```
200 { "data": { "total": 4, "watched": 3, "averageRating": 7.3 } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "kind может быть только movie или series" } }
```

- `total` — всего записей;
- `watched` — сколько со статусом `watched`;
- `averageRating` — средняя оценка просмотренных, округлённая до одного знака;
  `null`, если просмотренных нет.

Маршрут ЛР 8 `POST /api/summary/media` удалён.

## Другие адреса и ошибки

```
Любой неизвестный маршрут → 404 { "error": { "code": "NOT_FOUND", "message": "Маршрут не найден" } }
Непредвиденная ошибка     → 500 { "error": { "code": "INTERNAL_ERROR", "message": "Ошибка сервера" } }
```