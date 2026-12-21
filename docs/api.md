# API backend (ЛР 8)

Backend — отдельная программа на Node.js, TypeScript и Express в папке `backend`.
Адрес по умолчанию: `http://localhost:3000`. Порт задаёт переменная `PORT`,
адрес сайта для CORS — `FRONTEND_ORIGIN` (по умолчанию `http://localhost:5173`).

Успешный ответ всегда в виде `{ "data": ... }`, ошибка — `{ "error": { "code", "message" } }`.

## GET /api/health

Проверка, что сервер запущен. Ничего не принимает и ничего не меняет.

```
200 { "status": "ok" }
```

## POST /api/summary/media

Сводка по присланным записям каталога. Сервер не читает Supabase,
не получает токен и ничего не сохраняет: считает только то, что прислал сайт.
Маршрут существует только в ЛР 8; в ЛР 9 его заменит сводка, которую сервер
сам считает по базе данных.

Тело (`Content-Type: application/json`), до 500 элементов, не больше 100 КБ:

```
{ "items": [ { "status": "watched", "rating": 8 }, { "status": "planned", "rating": 5 } ] }
```

- `status` — `planned`, `watching` или `watched`;
- `rating` — целое число от 1 до 10.

Ответы:

```
200 { "data": { "total": 2, "watched": 1, "averageRating": 8 } }
400 { "error": { "code": "VALIDATION_ERROR", "message": "Проверьте поля элементов" } }
400 { "error": { "code": "INVALID_JSON", "message": "Тело запроса — некорректный JSON" } }
413 { "error": { "code": "PAYLOAD_TOO_LARGE", "message": "Тело запроса больше 100 КБ" } }
```

- `total` — всего записей;
- `watched` — сколько со статусом `watched`;
- `averageRating` — средняя оценка просмотренных, округлённая до одного знака;
  `null`, если просмотренных нет.

## Другие адреса

```
POST /api/summary/<другой вид>  → 404 { "error": { "code": "NOT_FOUND", "message": "Вид сводки не найден" } }
Любой неизвестный маршрут       → 404 { "error": { "code": "NOT_FOUND", "message": "Маршрут не найден" } }
Непредвиденная ошибка           → 500 { "error": { "code": "INTERNAL_ERROR", "message": "Ошибка сервера" } }
```

## Как проверить вручную

Запустить сервер (`cd backend`, `npm run dev`) и сайт, открыть сайт, F12 → Console:

```js
await (await fetch('http://localhost:3000/api/summary/media', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ items: [{ status: 'watched', rating: 8 }, { status: 'planned', rating: 5 }] }),
})).json()
```

Ожидается 200 с `{ total: 2, watched: 1, averageRating: 8 }`. Для 400 отправить
`{ items: [{ status: 'abc', rating: 99 }] }` или тело `'{oops'`, для 404 — адрес
`/api/summary/abc`.