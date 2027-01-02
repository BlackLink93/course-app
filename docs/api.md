# API backend

Backend — отдельная программа на Node.js, TypeScript и Express в папке `backend`.
Адрес по умолчанию: `http://localhost:3000`. Настройки берутся из `backend/.env`
(образец — `backend/.env.example`).
Опубликованный адрес: `https://course-app-api-pi2w.onrender.com`.

Успешный ответ всегда в виде `{ "data": ... }`, ошибка —
`{ "error": { "code", "message", "fields" } }`. Поле `fields` необязательное:
в нём пояснения к отдельным полям. Исключение — `/api/health`, он без `data`.

## Токен

Все маршруты, кроме `/api/health`, доступны только вошедшему пользователю.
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

- `title` — от 1 до 150 символов без пробелов по краям;
- `description` — строка до 500 символов, может быть пустой;
- `kind` — `movie` или `series`;
- `status` — `planned`, `watching`, `watched` или `dropped`;
- `year` — целое число от 1888 до текущего года + 5;
- `rating` — целое число от 1 до 10 или `null`, если оценки нет;
- `genre` — основной id жанра из таблицы `genres`;
- `favorite` — `true` или `false`.

Необязательные поля, без значения — `null` (у строковых полей — `""`, у `extraGenres` — `[]`, у `rewatchCount` — `0`):

- `originalTitle` — оригинальное название до 150 символов;
- `extraGenres` — до 5 дополнительных id жанров;
- `tmdbId`, `tmdbRating`, `director`, `cast`, `rewatchCount`;
- `note` — личная заметка до 2000 символов;
- `watchedOn` — дата просмотра `ГГГГ-ММ-ДД`;
- `runtime` — длительность в минутах, 1–1000;
- `position` — минута, на которой остановился, 0–1000 (не больше `runtime`);
- `watchUrl` — ссылка на фильм: `https://` до 1000 символов;
- `sourceId` — номер на Кинопоиске, только цифры. Если не передан, сервер ищет его сам;
- `tmdbPoster` — имя картинки в TMDB, например `/abc123.jpg`. Если не передано,
  сервер сам ищет постер и `tmdbId` по названию, году и типу;
- `season`, `episode`, `seasonEpisodes` — сезон, просмотрено серий (не больше `seasonEpisodes`), серий в сезоне;
- `episodes` — отмеченные серии по сезонам, например `{ "1": [1, 2, 3] }`.

Другие поля, в том числе `owner_id`, не принимаются.

```
201 { "data": { "id": "...", "owner_id": "...", "title": "Дюна", ..., "genres": { "id": "sci-fi", "name": "..." } } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "Проверьте поля записи", "fields": { "rating": "Целое число от 1 до 10" } } }
400 { "error": { "code": "INVALID_JSON", "message": "Тело запроса — некорректный JSON" } }
409 { "error": { "code": "CONFLICT", "message": "Такая запись уже есть" } }
413 { "error": { "code": "PAYLOAD_TOO_LARGE", "message": "Слишком большой запрос" } }
```

409 возвращается, если база сообщит о нарушении уникальности. Сейчас названия
могут повторяться, поэтому при обычной работе этот ответ не возникает.

## POST /api/media/import

Загружает резервную копию: `{ "items": [ ... ] }`, от 1 до 500 записей в том же
виде, что в `POST /api/media`, тело не больше 3 МБ. Записи с тем же названием,
годом и типом пропускаются. Добавляются либо все новые записи, либо ни одной.

```
201 { "data": { "created": 12, "skipped": 3 } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "Запись 2: year: Год от 1888 до 2100" } }
```

## POST /api/media/posters

Ищет постеры для записей без картинки: `{ "ids": ["..."] }`, от 1 до 30 записей.
Постер ставится, только если совпало название, а год отличается не больше чем на 1.
Возвращает найденное: id записи и имя картинки.

```
200 { "data": { "<id записи>": "/abc123.jpg" } }
503 { "error": { "code": "CATALOG_DISABLED", "message": "Кинобаза не подключена" } }
```

## GET /api/media/:id/trailer

Трейлер к записи пользователя: ключ видео на YouTube. Берём из TMDB (поиск по названию
и году) и Кинопоиска: сначала русская озвучка, потом субтитры, потом язык оригинала.
Для фильма, которого нет в каталоге: `GET /api/catalog/movie/:id/trailer` (или `series`), `:id` — номер Кинопоиска. В `spare` — запасные, до пяти:
сайт включает их, если YouTube не показывает первый. Если трейлера нет — `null`.

```
200 { "data": { "key": "abcdefghijk", "russian": true, "spare": [{ "key": "lmnopqrstuv", "russian": false }] } }
404 { "error": { "code": "NOT_FOUND", "message": "Запись не найдена" } }
503 { "error": { "code": "CATALOG_DISABLED", "message": "Кинобаза не подключена" } }
```

## GET /api/media/:id/recommendations

Похожие фильмы или сериалы из TMDB (до 8 вариантов). Ответ кэшируется в памяти
сервера. При первом совпадении сервер заодно сохраняет `tmdb_id` у записи.

```
200 { "data": [ { "id": 2, "kind": "movie", "title": "...", "originalTitle": "...", "year": 2020, "poster": "/xyz.jpg", "tmdbRating": 8.1 } ] }
404 { "error": { "code": "NOT_FOUND", "message": "Запись не найдена" } }
503 { "error": { "code": "CATALOG_DISABLED", "message": "Кинобаза не подключена" } }
```

## GET /api/catalog?q=дюна

Подсказки из кинобазы TMDB, до 100 вариантов (пять страниц TMDB). Запрос — от 2 до 150 символов.
Если ключ TMDB не задан, список пустой.

```
200 { "data": [ { "id": 1, "kind": "movie", "title": "...", "originalTitle": "...", "year": 2021, "poster": "/abc123.jpg" } ] }
```

## GET /api/catalog/random

Случайные фильмы и сериалы из кинобазы Кинопоиска для «Кино на вечер», до 30 за раз.
Все параметры необязательные:

- `kind` — `movie` или `series`; `genre` — жанр, например `comedy`; `minutes` — длительность не больше;
- `fame` — известность по числу оценок: `hits` (от 250 000), `known` (от 100 000, по умолчанию),
  `any` (от 5 000), `rare` (от 2 000 до 30 000). Для `hits` и `known` без страны нужно ещё от 3 000 оценок IMDb;
- `country` — `foreign`, `usa`, `russia`, `ussr`, `europe`, `japan`, `korea`, `china`, `india`, `turkey`;
- `from` и `to` — годы выхода; `rating` — оценка не ниже, от 1 до 9, по умолчанию 7.

Пустой список — по фильтрам ничего нет. Ответ Кинопоиска хранится в памяти сервера 12 часов.

```
200 { "data": [ { "id": 1, "kind": "movie", "title": "...", "year": 2001, "genres": ["comedy"], "countries": ["США"], "runtime": 100, "votes": 412000, "description": "..." } ] }
400 { "error": { "code": "VALIDATION_ERROR", "message": "Проверьте фильтры" } }
```

## GET /api/catalog/movie/:id и /api/catalog/series/:id

Подробности варианта: дополнительно `genre`, `description`, `runtime`
`seasons` — число серий по сезонам и `kinopoiskId` — номер на Кинопоиске или `null`.

```
200 { "data": { ..., "genre": "sci-fi", "runtime": 155, "seasons": {} } }
404 { "error": { "code": "NOT_FOUND", "message": "Такого фильма нет в кинобазе" } }
503 { "error": { "code": "CATALOG_UNAVAILABLE", "message": "Кинобаза не отвечает. Попробуйте позже" } }
```

## GET /api/catalog/series/:id/seasons/:season

Серии сезона из TMDB: номер, название и дата выхода.

```
200 { "data": [ { "episode": 1, "name": "...", "date": "2026-01-10" } ] }
404 { "error": { "code": "NOT_FOUND", "message": "..." } }
```

## GET /api/media/:id/kinopoisk

Номер записи на Кинопоиске. Если его ещё нет, сервер находит его в Wikidata
по номеру TMDB и сохраняет. Если не нашёл — `null`.

```
200 { "data": "409424" }
```

## POST /api/media/enrich

Дозаполняет недостающие метаданные из TMDB (`tmdb_id`, постер, оригинальное название,
рейтинг TMDB, режиссёр, актёры, длительность, описание и дополнительные жанры):
`{ "ids": ["..."] }`, от 1 до 15 записей. Заполненные пользователем поля не перезаписываются.

```
200 { "data": { "updated": 4, "total": 5 } }
```

## GET /api/media/:id/providers

Легальные онлайн-кинотеатры из TMDB / JustWatch (приоритет региона `RU`).

```
200 { "data": { "region": "RU", "link": "https://www.themoviedb.org/...", "providers": [ ... ] } }
```

## GET /api/releases

Последняя вышедшая и ближайшая серия для сериалов со статусом `watching` или
`watched` (до 100). Даты — из TMDB, премьера в стране сериала. Ответ TMDB
кэшируется на 3 часа.

```
200 { "data": [ { "id": "<id записи>", "last": { "date": "2026-12-27", "season": 2, "episode": 4 }, "next": null } ] }
```

## GET /api/summary

Сводка по записям пользователя. Сервер сам читает их из базы, частями
по 500 строк, пока не прочитает все.

- `/api/summary` — все записи;
- `/api/summary?kind=movie` — только фильмы;
- `/api/summary?kind=series` — только сериалы;
- `/api/summary?year=2026` — просмотры за конкретный год.

```
200 { "data": { "total": 4, "watched": 3, "averageRating": 7.3, ... } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "kind может быть только movie или series" } }
```

- `total` — всего записей;
- `watched` — сколько со статусом `watched`;
- `averageRating` — средняя оценка просмотренных, округлённая до одного знака;
  `null`, если оценок нет;
- `watching`, `planned`, `favorites` — количество;
- `movieMinutes` — минуты просмотренных фильмов с указанной длительностью;
- `ratings` — десять чисел: сколько раз поставлена каждая оценка от 1 до 10;
- `genres` — просмотренное по жанрам: `id`, `name`, `watched`, `averageRating`;
- `months` — просмотры по месяцам, `{ "2026-12": 2 }`;
- `best` — до пяти записей с лучшей оценкой.

Маршрут ЛР 8 `POST /api/summary/media` удалён.

## Другие адреса и ошибки

```
Любой неизвестный маршрут → 404 { "error": { "code": "NOT_FOUND", "message": "Маршрут не найден" } }
Больше 120 запросов в минуту (импорт — 5) → 429 { "error": { "code": "TOO_MANY_REQUESTS", ... } }
Supabase не отвечает при проверке входа → 503 { "error": { "code": "AUTH_UNAVAILABLE", ... } }
Непредвиденная ошибка     → 500 { "error": { "code": "INTERNAL_ERROR", "message": "Ошибка сервера" } }
```