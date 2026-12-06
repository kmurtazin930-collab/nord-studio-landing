# Nord Studio — API формы заявки

Бэкенд формы обратной связи для лендинга вымышленной студии Nord Studio. Сервис проверяет заявку, пишет её в stdout и в файл JSON Lines. Письмо на почту отправляется только если заданы переменные SMTP; сбой почты не отменяет успешный ответ.

Фронтенд в этом каталоге не живёт: API рассчитано на отдельный сайт, который ходит на `POST /api/contact`.

## Требования

- Node.js 20 или новее
- npm

## Локальный запуск

Из каталога `server`:

```bash
cp .env.example .env
npm install
npm start
```

Сервер слушает `0.0.0.0:$PORT` (по умолчанию порт `3000`).

Режим с перезапуском при изменении файлов:

```bash
npm run dev
```

Переменные из уже заданного окружения важнее значений в `.env`. Файл `.env` в репозиторий не коммитится.

## Переменные окружения

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `PORT` | `3000` | Порт HTTP |
| `CORS_ORIGINS` | пусто | Разрешённые заголовки `Origin` через запятую. `*` разрешает любой origin. Пустой список: запросы без `Origin` (curl, сервер) работают, браузеру с чужого origin заголовок `Access-Control-Allow-Origin` не отдаётся |
| `BODY_LIMIT` | `32kb` | Максимальный размер тела. Число — это байты, строка — формат body-parser (`32kb`) |
| `RATE_LIMIT_WINDOW_MS` | `900000` (15 мин) | Окно лимита для `POST /api/contact` |
| `RATE_LIMIT_MAX` | `10` | Сколько `POST /api/contact` с одного IP за окно. Считаются все попытки: невалидные поля, битый JSON и слишком большое тело |
| `SUBMISSIONS_PATH` | `./data/submissions.jsonl` | Файл заявок в формате JSON Lines. Каталог создаётся при первой записи |
| `TRUST_PROXY` | `0` | `1` или `true` — доверять одному reverse proxy и брать IP из `X-Forwarded-For`. Без этого заголовок игнорируется |
| `SMTP_HOST` | пусто | Хост SMTP. Вместе с `SMTP_FROM` и `SMTP_TO` включает письма |
| `SMTP_PORT` | `587` | Порт SMTP. Если `SMTP_SECURE` не задан и порт `465`, включается TLS |
| `SMTP_SECURE` | зависит от порта | `true` / `false` |
| `SMTP_USER`, `SMTP_PASS` | пусто | Логин и пароль. Если логин пустой, аутентификация не используется |
| `SMTP_FROM` | пусто | Адрес отправителя |
| `SMTP_TO` | пусто | Куда слать уведомление о заявке |

Секретов в репозитории нет: пароль SMTP задаётся только через окружение.

Если `SMTP_HOST` указан, а `SMTP_FROM` или `SMTP_TO` нет, процесс пишет предупреждение и письма не шлёт.

## Тесты

```bash
cd server
npm test
```

Jest и supertest поднимают приложение без порта. Почта и внешняя сеть не нужны: отказ SMTP проверяется на закрытом `127.0.0.1:1`, а успешная отправка — подменой транспорта.

## Docker

Сборка и запуск из каталога `server` (образ никуда не публикуется):

```bash
docker build -t nord-studio-api .
docker run --rm -p 3000:3000 \
  -e CORS_ORIGINS=http://localhost:5173 \
  -e RATE_LIMIT_MAX=10 \
  -v nord-contact-data:/data \
  nord-studio-api
```

В образе `SUBMISSIONS_PATH=/data/submissions.jsonl`. Каталог `/data` перед стартом отдаётся пользователю `node`, поэтому именованный том и bind-mount остаются доступными для записи. Проверка живости: `GET /api/health`.

Остановить контейнер: `Ctrl+C` или `docker stop`. Процесс корректно закрывается по `SIGTERM`.

## Контракт API

Базовый URL локально: `http://localhost:3000`.

Ответы — JSON, `Content-Type: application/json`. Успех: `{ "ok": true }`. Ошибка полей: `{ "ok": false, "errors": { "<поле>": "<текст на русском>" } }`.

### `GET /api/health`

```bash
curl -sS http://localhost:3000/api/health
```

```json
{ "ok": true }
```

### `POST /api/contact`

Тело: JSON-объект.

| Поле | Правило |
| --- | --- |
| `name` | Строка, после обрезки пробелов по краям от 2 до 80 символов (кодпоинты Unicode) |
| `contact` | Email или телефон. Пробелы по краям обрезаются |
| `plan` | `start`, `business` или `pro`. Можно не передавать, передать `null` или пустую строку. Регистр важен, краевые пробелы обрезаются |
| `message` | Необязательно. Строка до 2000 символов после обрезки пробелов по краям. `null` и отсутствие поля допустимы |
| `consent` | Строго булево `true`. Строка `"true"` и число `1` не подходят |

Email: обычный адрес с доменом и зоной из букв длиной от 2 символов (`anna@nordstudio.test`). Телефон:

- российский: `+7 999 123-45-67`, `+7 (999) 123-45-67`, `89991234567`, `79991234567` (11 цифр, можно с пробелами, скобками и дефисами);
- международный: начинается с `+`, 8–15 цифр, код страны не с нуля. Примеры: `+1 202 555 0147`, `+44 20 7946 0958`.

Лишние поля игнорируются.

Успешный запрос:

```bash
curl -sS -D - http://localhost:3000/api/contact \
  -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5173' \
  -d '{"name":"Анна","contact":"anna@example.com","plan":"start","message":"Хотим лендинг","consent":true}'
```

Ответ `200`:

```json
{ "ok": true }
```

Телефон вместо email:

```bash
curl -sS http://localhost:3000/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Борис","contact":"+7 (999) 123-45-67","plan":"pro","consent":true}'
```

Без тарифа и сообщения:

```bash
curl -sS http://localhost:3000/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Кира","contact":"kira@nordstudio.test","consent":true}'
```

Ошибки полей, `400`:

```bash
curl -sS http://localhost:3000/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"А","contact":"не-контакт","plan":"vip","consent":false}'
```

```json
{
  "ok": false,
  "errors": {
    "name": "Имя должно содержать от 2 до 80 символов",
    "contact": "Укажите корректный email или номер телефона",
    "plan": "Укажите тариф: start, business или pro",
    "consent": "Необходимо согласие на обработку персональных данных"
  }
}
```

Сообщение длиннее 2000 символов:

```json
{ "ok": false, "errors": { "message": "Сообщение должно быть строкой не длиннее 2000 символов" } }
```

Сломанный JSON тоже `400`, без HTML:

```bash
curl -sS http://localhost:3000/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":'
```

```json
{ "ok": false, "errors": { "body": "Некорректный JSON" } }
```

JSON-массив или не-объект: `{ "ok": false, "errors": { "body": "Ожидается JSON-объект" } }` для массива. Примитивы (`null`, число, строка) парсер считает некорректным JSON.

Слишком большое тело, `413`:

```json
{ "ok": false, "errors": { "body": "Слишком большой размер запроса" } }
```

Лимит запросов, `429` (заголовок `Retry-After`):

```json
{ "ok": false, "errors": { "request": "Слишком много запросов, попробуйте позже" } }
```

`GET /api/health` лимитом не ограничен. Неизвестный путь — `404`:

```json
{ "ok": false, "errors": { "path": "Маршрут не найден" } }
```

Не удалось записать файл — `500`:

```json
{ "ok": false, "errors": { "server": "Не удалось сохранить заявку" } }
```

### CORS

Разрешённый `Origin` отражается в `Access-Control-Allow-Origin`. Чужой origin ответ всё равно получает (для curl это нормально), но без этого заголовка, поэтому браузер его не отдаст скрипту страницы. Preflight `OPTIONS` для разрешённого origin отвечает `204` и разрешает `POST` и заголовок `Content-Type`.

Фронтенд должен слать `Content-Type: application/json` и `consent: true` именно булевым значением. Origin страницы нужно прописать в `CORS_ORIGINS`.

### Журнал заявок

Каждая успешная заявка — одна строка JSON в `SUBMISSIONS_PATH` и такая же строка в stdout (`event` = `contact_submission`). Пример строки файла:

```json
{"id":"…","name":"Анна","contact":"anna@example.com","plan":"start","message":"Хотим лендинг","consent":true,"createdAt":"2026-12-06T12:00:00.000Z","ip":"127.0.0.1"}
```

Если тариф не выбран, `plan` равен `null`. Пустое сообщение сохраняется как `""`.

Посмотреть последнюю заявку локально:

```bash
tail -n 1 data/submissions.jsonl
```

### Письмо

Когда SMTP включён, после записи в файл уходит текстовое письмо. Таймаут соединения — 10 секунд. Любая ошибка SMTP логируется (`event` = `contact_email_failed`) и клиенту всё равно возвращается `200 { "ok": true }`, если заявка уже сохранена.
