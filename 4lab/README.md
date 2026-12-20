# ИС «Фотостудия» — лабораторная работа №4 (ТРПО)

Серверное ПО на Node.js + Express + Microsoft SQL Server: бронирование залов фотостудии с дополнительными услугами.

## Развёртывание БД
```
sqlcmd -S localhost -U sa -P "<пароль>" -i db/schema.sql
sqlcmd -S localhost -U sa -P "<пароль>" -i db/seed.sql
```
(или выполнить оба файла по очереди в SSMS / Azure Data Studio).

## Запуск сервера
```
npm install
cp .env.example .env     # указать параметры подключения к SQL Server
npm start
```
- API: http://localhost:3000/api/v1
- Swagger UI: http://localhost:3000/api-docs
- `openapi.yaml` генерируется автоматически при старте (или `npm run openapi`).

## Тест middleware (без БД)
`npm test`

## Учётные данные
| Роль | Email | Пароль | UUID (X-User-Id) |
|---|---|---|---|
| ADMIN | admin@photostudio.example | Admin12345! | 11111111-1111-4111-8111-111111111101 |
| OPERATOR | operator@photostudio.example | Oper12345! | 22222222-2222-4222-8222-222222222201 |
| USER | ivanov@photostudio.example | User12345! | 44444444-4444-4444-8444-444444444401 |
| USER | petrova@photostudio.example | User12345! | 44444444-4444-4444-8444-444444444402 |

Порядок работы: `POST /auth/login` → взять `user_id` → передавать в заголовке `X-User-Id`.

## Лабораторная работа №5: облачное развёртывание (Render + PostgreSQL)

- Если задана переменная окружения `DATABASE_URL`, `src/config/db.js` подключается к PostgreSQL и при первом запуске
  выполняет `db/schema.pg.sql` и `db/seed.pg.sql`; без неё работает локальный MS SQL Server.
- Порт берётся из `process.env.PORT`; Swagger UI — `/api-docs`, спецификация — `/openapi.json`.
- Развёртывание: Render → New → Blueprint → репозиторий (файл `render.yaml` в корне) либо вручную:
  PostgreSQL + Web Service с Root Directory `4lab`, Build `npm install`, Start `node server.js`, переменная `DATABASE_URL`.
- Локальная проверка на PostgreSQL: `DATABASE_URL=postgresql://user:pass@localhost:5432/photostudio npm start`.
