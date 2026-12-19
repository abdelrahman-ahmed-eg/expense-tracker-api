# Expense Tracker API

A REST API for tracking personal income and expenses: users, accounts, categories,
transactions and a monthly summary. Built with Node.js, Express and SQLite, with
JWT authentication, hashed passwords, per-user data isolation and an integration
test suite that runs on Node's built-in test runner.

No external database, no Docker, no cloud account. One `npm install` and it runs
anywhere Node runs.

---

## Contents

- [Live demo](#live-demo)
- [Quick start](#quick-start)
- [Web interface](#web-interface)
- [What it does](#what-it-does)
- [Tech stack and why](#tech-stack-and-why)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Data model](#data-model)
- [Design decisions worth knowing](#design-decisions-worth-knowing)
- [Tests](#tests)
- [Deployment](#deployment)
- [Notes](#notes)

---

## Live demo

**<https://abdelrahman-ahmed-eg.github.io/expense-tracker-api/>**

Sign in with `demo@expense.test` / `Password123!`. There is nothing to install:
the page is static files on GitHub Pages talking to the deployed API.

**This is a shared public demo.** Everyone who signs in sees the same entries,
so use made-up amounts and notes only, and do not enter anything personal.

The demo runs on free hosting, so two things behave differently from a local
run. The first request after fifteen quiet minutes takes about a minute while
the API wakes up, and the database is rebuilt from the seed on every restart, so
anything a visitor adds is temporary. [Deployment](#deployment) explains both.

---

## Quick start

Requires Node.js 20 or newer.

```bash
npm install          # install dependencies
cp .env.example .env # create your config (once per machine)
npm run seed         # demo user + 3 months of sample data
npm start            # http://localhost:3000
```

After the first time it is just `npm start`. From a fresh clone to a running
API with data, the three commands are `npm install`, `npm run seed`, `npm start`
(the config copy is the one-time step in between).

Then:

```bash
curl http://localhost:3000/health
# {"status":"ok","uptime_seconds":3}
```

The seed script creates a ready-to-use account:

| Email | Password |
| --- | --- |
| `demo@expense.test` | `Password123!` |

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@expense.test","password":"Password123!"}' \
  | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).data.token))")

curl -s http://localhost:3000/api/summary/monthly -H "Authorization: Bearer $TOKEN"
```

Other scripts:

```bash
npm run dev    # start with --watch, restarts on file changes
npm test       # run the full test suite
npm run seed   # rebuild the demo user (safe to run repeatedly)
```

---

## Web interface

The API has a small frontend in [`web/`](web): plain HTML, CSS and JavaScript.
No framework, no build step, no CDN, no chart library. Copy the folder to any
static host and it runs.

Three screens, switched by state in one page:

| Screen | What it shows |
| --- | --- |
| **Sign in** | Email and password, a clear message on bad credentials, and the token kept in `localStorage` so a reload keeps you signed in. |
| **Overview** | The monthly summary with a month switcher: total income, total expenses and net, the per-category breakdown as a bar chart drawn by hand on a `<canvas>`, plus income sources and a few derived numbers. |
| **Transactions** | The list newest first with date, category colour, account, note and amount. Filters for date range, category and type; a form that posts a new transaction; delete with a confirmation step. |

It is mobile-first, has light and dark themes that follow the system setting
(with a manual override in the header), real loading, error and empty states,
and it is keyboard accessible with labels on every input.

### Running it

The frontend is static files and the API is a server, so they run side by side
in two terminals:

```bash
# terminal 1 - the API
npm start                                  # http://localhost:3000

# terminal 2 - the frontend, from the repository root
npx serve web -l 5500                      # http://localhost:5500
# or, with nothing to install:
python3 -m http.server 5500 --directory web
```

Open <http://localhost:5500> and sign in with the demo account
(`demo@expense.test` / `Password123!`).

The page talks to `http://localhost:3000` by default. If the API is somewhere
else, add it to the URL once and the choice is remembered:
`http://localhost:5500/?api=http://192.168.1.20:3000`.

Because the two run on different ports, every request the page makes is
cross-origin. The API sends CORS headers for that (`cors` middleware in
`src/app.js`): any origin in development, or only the origins listed in
`CORS_ORIGIN` once you set it.

---

## What it does

- **Accounts.** A user can have several places their money sits: cash, a bank
  account, a card, a mobile wallet.
- **Categories.** Twelve sensible defaults are created at signup (Salary, Food,
  Rent, Transport...). Users can add, rename and delete their own.
- **Transactions.** Income or expense, with an amount, a date, an optional note,
  one account and an optional category. Create, read, filter, update, delete.
- **Monthly summary.** Total in, total out, net, transaction count and a
  per-category breakdown for any month.
- **Strict isolation.** Every query is scoped to the authenticated user. User A
  cannot read, change or delete anything belonging to user B, and cannot even
  reference B's account or category when creating their own records.

---

## Tech stack and why

| Choice | Why |
| --- | --- |
| **Node.js + Express** | Small, explicit, and the routing/middleware model is easy to read. No framework magic between the HTTP request and the code that handles it. |
| **SQLite via better-sqlite3** | A single file, zero setup, real SQL. Perfect for a portfolio project someone else has to run in one minute. The synchronous API keeps the code linear. |
| **bcrypt** | Password hashing designed to be slow, with a per-password salt. |
| **jsonwebtoken** | Stateless auth: the server keeps no session store. |
| **node:test** | The test runner ships with Node. No Jest, no config, no extra dependency to break in a year. |
| **dotenv** | Keeps secrets out of the source tree. |
| **cors** | Lets the browser call the API from the static frontend, which is served from another port. |

Dependencies: `express`, `better-sqlite3`, `bcrypt`, `jsonwebtoken`, `dotenv`,
`cors`. That is all of them.

---

## Configuration

Copy `.env.example` to `.env`. Everything has a safe default except the secret.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port. |
| `DB_PATH` | `./data/app.db` | SQLite file. The folder is created automatically. |
| `JWT_SECRET` | *(required)* | Signing key for tokens. The app refuses to start without it. |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime, in `jsonwebtoken` format (`15m`, `1h`, `7d`). |
| `BCRYPT_ROUNDS` | `10` | bcrypt cost factor. Each +1 doubles the work. |
| `CORS_ORIGIN` | *(empty)* | Comma-separated browser origins allowed to call the API. Empty allows any origin, which is what the web interface needs in development. Set it before deploying publicly. |

`.env` is git-ignored. `.env.example` is committed with placeholders only.

---

## Project structure

```
expense-tracker-api/
├── src/
│   ├── server.js               Entry point: reads config, starts listening, handles shutdown
│   ├── app.js                  Builds the Express app (no listening) so tests can boot it
│   ├── config/
│   │   ├── index.js            Reads and validates environment variables
│   │   └── database.js         Opens the SQLite file, sets pragmas, creates the schema
│   ├── routes/
│   │   ├── index.js            Mounts every router; auth boundary lives here
│   │   ├── auth.routes.js
│   │   ├── accounts.routes.js
│   │   ├── categories.routes.js
│   │   ├── transactions.routes.js
│   │   └── summary.routes.js
│   ├── controllers/            HTTP in, HTTP out: read req, call models, send res
│   │   ├── auth.controller.js
│   │   ├── accounts.controller.js
│   │   ├── categories.controller.js
│   │   ├── transactions.controller.js
│   │   └── summary.controller.js
│   ├── models/                 All SQL for one table each
│   │   ├── user.model.js
│   │   ├── account.model.js
│   │   ├── category.model.js
│   │   └── transaction.model.js
│   ├── middleware/
│   │   ├── auth.js             Verifies the JWT, loads the user onto req.user
│   │   ├── validate.js         Runs a schema against body or query
│   │   └── error.js            404 handler and the single error formatter
│   ├── validators/
│   │   ├── validate.js         The validation engine (~120 lines)
│   │   └── schemas.js          Every request schema, in one file
│   ├── utils/
│   │   ├── ApiError.js         Errors with an HTTP status and a code
│   │   ├── money.js            Decimal <-> integer minor units
│   │   └── date.js             Calendar date helpers (no timezones)
│   └── db/
│       └── seed.js             Demo user and three months of data
├── web/                        The frontend: plain HTML, CSS and JavaScript
│   ├── index.html              One page, three screens
│   ├── css/app.css             Design tokens, light and dark themes, layout
│   └── js/
│       ├── config.js           Where the API lives
│       ├── format.js           Money, dates and category colours
│       ├── api.js              fetch wrapper: token, errors, expiry
│       ├── chart.js            The canvas bar chart
│       └── app.js              State, rendering and events
├── test/
│   ├── helpers.js              Boots a server on a random port with a temp database
│   ├── auth.test.js            Registration, login, token handling
│   ├── authorization.test.js   The isolation boundary between users
│   ├── transactions.test.js    CRUD, filters, validation
│   └── summary.test.js         The monthly maths
├── .env.example
├── .gitignore
└── package.json
```

The flow of a request: **route → middleware (auth, validation) → controller →
model → SQLite → controller → JSON**.

Controllers never contain SQL. Models never touch `req` or `res`. That split is
what makes the code testable and what stops authorization logic from being
duplicated in five places.

---

## API reference

Base URL: `http://localhost:3000`

All responses are JSON and are wrapped in a `data` key on success. Errors are
wrapped in an `error` key.

### Authentication

Protected endpoints expect:

```
Authorization: Bearer <token>
```

A token is returned by register and login and expires after `JWT_EXPIRES_IN`.

### Error format

Every error looks like this:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields",
    "details": [
      { "field": "email", "message": "must be a valid email address" },
      { "field": "password", "message": "must be at least 8 characters" }
    ]
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A field is missing, the wrong type, out of range, or a bad date/month. `details` lists every problem at once. |
| 400 | `INVALID_JSON` | The request body is not valid JSON. |
| 401 | `UNAUTHORIZED` | No token, malformed header, invalid signature, expired token, or a token for a deleted user. |
| 403 | `FORBIDDEN` | Reserved; currently unused, because ownership failures answer 404. |
| 404 | `NOT_FOUND` | The route or the row does not exist, including rows that belong to another user. |
| 409 | `CONFLICT` | Duplicate email, duplicate account name, duplicate category, or deleting an account that still has transactions. |
| 500 | `INTERNAL_ERROR` | A bug. The real error is logged; the client gets a generic message. |

### Health

#### `GET /health`

```bash
curl http://localhost:3000/health
```

```json
{ "status": "ok", "uptime_seconds": 12 }
```

---

### Auth

#### `POST /api/auth/register`

Creates a user and their twelve default categories. Returns a token, so the
client does not need to log in straight after.

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Abdelrahman Ahmed","email":"abdelrahman@example.com","password":"Password123!"}'
```

`201 Created`

```json
{
  "data": {
    "user": { "id": 1, "name": "Abdelrahman Ahmed", "email": "abdelrahman@example.com", "created_at": "2026-12-19T12:51:40.594Z" },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "Bearer",
    "expires_in": "1h"
  }
}
```

| Field | Rules |
| --- | --- |
| `name` | 2–80 characters, required |
| `email` | valid address, max 254, unique (case-insensitive) |
| `password` | 8–72 characters, required (72 is bcrypt's limit) |

Errors: `400` validation, `409` email already registered.

#### `POST /api/auth/login`

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"abdelrahman@example.com","password":"Password123!"}'
```

`200 OK` with the same body shape as register.

Wrong password and unknown email both return `401` with
`"Invalid email or password"`, so the endpoint cannot be used to discover which
emails have accounts.

#### `GET /api/auth/me`

```bash
curl http://localhost:3000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

```json
{ "data": { "user": { "id": 1, "name": "Abdelrahman Ahmed", "email": "abdelrahman@example.com", "created_at": "2026-12-19T12:51:40.594Z" } } }
```

---

### Accounts

A place money sits. A new user starts with none, because only the user knows
where their money actually is.

#### `GET /api/accounts`

```bash
curl http://localhost:3000/api/accounts -H "Authorization: Bearer $TOKEN"
```

```json
{
  "data": {
    "accounts": [
      { "id": 1, "name": "Cash", "type": "cash", "currency": "EGP", "opening_balance": 1200, "created_at": "2026-12-19T12:51:40.594Z" },
      { "id": 2, "name": "CIB Bank", "type": "bank", "currency": "EGP", "opening_balance": 18400.5, "created_at": "2026-12-19T12:51:40.595Z" }
    ]
  }
}
```

#### `POST /api/accounts`

```bash
curl -X POST http://localhost:3000/api/accounts \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"CIB Bank","type":"bank","currency":"EGP","opening_balance":18400.5}'
```

`201 Created`

```json
{ "data": { "account": { "id": 2, "name": "CIB Bank", "type": "bank", "currency": "EGP", "opening_balance": 18400.5, "created_at": "2026-12-19T12:51:40.595Z" } } }
```

| Field | Rules |
| --- | --- |
| `name` | 1–60 characters, required, unique per user |
| `type` | `cash`, `bank`, `card`, `wallet` (default `cash`) |
| `currency` | 3-letter code, default `EGP` |
| `opening_balance` | number, up to 2 decimals, default `0` |

#### `GET /api/accounts/:id`

```bash
curl http://localhost:3000/api/accounts/2 -H "Authorization: Bearer $TOKEN"
```

`200 OK` with `{ "data": { "account": { ... } } }`. `404` if it does not exist
or belongs to another user.

#### `PATCH /api/accounts/:id`

Any subset of `name`, `type`, `currency`.

```bash
curl -X PATCH http://localhost:3000/api/accounts/1 \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Cash Wallet"}'
```

`200 OK` with the updated account.

#### `DELETE /api/accounts/:id`

```bash
curl -X DELETE http://localhost:3000/api/accounts/1 -H "Authorization: Bearer $TOKEN"
```

`204 No Content` on success. If the account still has transactions it returns
`409` instead of silently destroying financial history:

```json
{ "error": { "code": "CONFLICT", "message": "This account has 3 transaction(s). Move or delete them before deleting the account." } }
```

---

### Categories

#### `GET /api/categories`

```bash
curl http://localhost:3000/api/categories -H "Authorization: Bearer $TOKEN"
# optional: ?type=expense or ?type=income
```

```json
{
  "data": {
    "categories": [
      { "id": 1, "name": "Salary", "type": "income", "color": "#2E7D32", "is_default": true, "created_at": "2026-12-19T12:51:40.594Z" },
      { "id": 4, "name": "Food", "type": "expense", "color": "#EF6C00", "is_default": true, "created_at": "2026-12-19T12:51:40.594Z" }
    ]
  }
}
```

#### `POST /api/categories`

```bash
curl -X POST http://localhost:3000/api/categories \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Books","type":"expense","color":"#123456"}'
```

`201 Created` with `{ "data": { "category": { ... } } }`.

| Field | Rules |
| --- | --- |
| `name` | 1–40 characters, required, unique per user per type |
| `type` | `income` or `expense`, required |
| `color` | optional hex colour, `#RGB` or `#RRGGBB` |

#### `PATCH /api/categories/:id`

Any subset of `name`, `type`, `color`. Send `"color": null` to clear it.

```bash
curl -X PATCH http://localhost:3000/api/categories/13 \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Books and courses"}'
```

#### `DELETE /api/categories/:id`

`204 No Content`. Transactions that used the category are kept and become
uncategorised (the foreign key is `ON DELETE SET NULL`).

---

### Transactions

#### `GET /api/transactions`

Newest first, with totals for the filtered set.

| Query | Meaning |
| --- | --- |
| `from` | `YYYY-MM-DD`, inclusive |
| `to` | `YYYY-MM-DD`, inclusive |
| `account_id` | integer |
| `category_id` | integer |
| `type` | `income` or `expense` |

```bash
curl "http://localhost:3000/api/transactions?from=2026-11-01&to=2026-11-30&type=expense" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{
  "data": {
    "transactions": [
      {
        "id": 3, "account_id": 1, "account_name": "Cash",
        "category_id": 4, "category_name": "Food", "category_color": "#EF6C00",
        "type": "expense", "amount": 85, "note": "Dinner with friends",
        "occurred_on": "2026-11-20",
        "created_at": "2026-12-19T12:51:40.597Z", "updated_at": "2026-12-19T12:51:40.601Z"
      }
    ],
    "count": 1,
    "totals": { "income": 0, "expense": 85, "net": -85 }
  }
}
```

#### `POST /api/transactions`

```bash
curl -X POST http://localhost:3000/api/transactions \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"account_id":1,"category_id":4,"type":"expense","amount":120.5,"note":"Groceries","occurred_on":"2026-11-03"}'
```

`201 Created` with `{ "data": { "transaction": { ... } } }`.

| Field | Rules |
| --- | --- |
| `account_id` | required, must be one of **your** accounts |
| `category_id` | optional, must be one of **your** categories, and its type must match `type` |
| `type` | `income` or `expense`, required |
| `amount` | number, `> 0`, up to 2 decimals |
| `note` | optional, max 500 characters |
| `occurred_on` | `YYYY-MM-DD`, defaults to today |

Errors: `400` validation or a category/type mismatch, `404` for an account or
category that is not yours.

#### `GET /api/transactions/:id`

`200` with the transaction, `404` if it does not exist or is not yours.

#### `PATCH /api/transactions/:id`

Any subset of the fields above. Omitted fields keep their current value, and the
merged result is validated as a whole, so changing `type` without changing a
mismatched `category_id` is rejected.

```bash
curl -X PATCH http://localhost:3000/api/transactions/3 \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"amount":85,"note":"Dinner with friends"}'
```

#### `DELETE /api/transactions/:id`

`204 No Content`, or `404` if it is not yours.

---

### Summary

#### `GET /api/summary/monthly`

| Query | Meaning |
| --- | --- |
| `month` | `YYYY-MM`, defaults to the current month |

```bash
curl "http://localhost:3000/api/summary/monthly?month=2026-11" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{
  "data": {
    "month": "2026-11",
    "total_income": 8000,
    "total_expense": 205.5,
    "net": 7794.5,
    "transaction_count": 3,
    "by_category": [
      { "category_id": 1, "name": "Salary", "color": "#2E7D32", "type": "income", "total": 8000, "count": 1 },
      { "category_id": 4, "name": "Food", "color": "#EF6C00", "type": "expense", "total": 205.5, "count": 2 }
    ]
  }
}
```

- `net` is `total_income - total_expense`.
- `by_category` is ordered by total, largest first, and includes one
  `"Uncategorized"` bucket if any transaction in the month has no category.
- A month with no activity returns zeros and an empty `by_category`.

---

## Data model

```
users ──1:N── accounts
  │                │
  │                └──1:N── transactions ──N:1── categories
  └──1:N── categories
```

- `users` — id, name, unique email, bcrypt hash, created_at.
- `accounts` — belongs to a user, unique name per user, opening balance in
  piastres.
- `categories` — belongs to a user, typed `income` or `expense`, unique per user
  per type.
- `transactions` — belongs to a user, references one account (required) and one
  category (optional), amount in piastres, `occurred_on` as `YYYY-MM-DD`.

Foreign keys are enforced (`PRAGMA foreign_keys = ON`). Deleting a user cascades
to all their data; deleting a category sets the transactions' `category_id` to
`NULL`; an account with transactions cannot be deleted through the API.

Indexes cover `user_id` on every table and `(user_id, occurred_on)` on
transactions, which is the index the monthly summary uses.

---

## Design decisions worth knowing

**Money is stored as integer piastres, not floats.** `0.1 + 0.2` in JavaScript
is `0.30000000000000004`; over a month of transactions those errors accumulate
until the totals stop matching the bank statement. Amounts are converted at the
edge (`utils/money.js`), so the API still speaks in `120.50` and the database
stores `12050`. There is a test for exactly this.

**Dates are strings.** A transaction on `2026-11-01` is a calendar fact, not an
instant. Storing it as `YYYY-MM-DD` means the date the user typed is the date
stored, with no timezone sliding a late-night transaction into the previous day.
The monthly summary uses a half-open range (`>= start`, `< first day of next
month`), so months of different lengths need no special cases.

**Authorization lives in the SQL.** Every statement is written as
`WHERE id = ? AND user_id = ?`. A request for someone else's row matches nothing
and the controller answers `404`. There is no "fetch it, then check the owner"
step anywhere, because forgetting that step is exactly how these bugs happen.
The same rule covers foreign keys: creating a transaction checks that the
referenced account and category belong to the caller.

**404 rather than 403 for another user's row.** A `403` confirms the row exists;
`404` reveals nothing.

**Validation is data, not code.** Schemas in `validators/schemas.js` describe
each endpoint's fields; one small engine enforces them and reports every problem
at once. Unknown fields are dropped, so a client cannot inject `user_id` into a
body.

**JWT with a pinned algorithm.** Tokens are signed HS256 and verification pins
that algorithm, so a token cannot talk the server into a weaker check. The token
carries only an id and an expiry; the user is re-loaded from the database on
every request, so deleting an account invalidates its tokens immediately.

**bcrypt, never plain text.** Hashes are salted per user and deliberately slow.
Login compares against a dummy hash when the email is unknown, so response time
does not reveal which emails are registered.

---

## Tests

```bash
npm test
```

58 tests, run with Node's built-in runner against a real HTTP server and a real
SQLite file in a temp directory. Nothing is mocked: the tests go through
routing, middleware, validation, controllers and SQL exactly as a client would.

| File | What it proves |
| --- | --- |
| `auth.test.js` | Registration, default categories, duplicate emails, validation messages, login, and that missing / malformed / tampered / expired / wrongly-signed tokens are all refused. |
| `authorization.test.js` | User A cannot read, update or delete user B's transaction, account or category; cannot create a transaction against B's account or category; A's list and summary never contain B's money. |
| `transactions.test.js` | Create, list, filter by date range / category / account / type, update with partial bodies, delete, and every validation rule (zero and negative amounts, three decimals, impossible dates, type mismatches). |
| `summary.test.js` | Monthly totals, per-category breakdown, month boundaries, empty months, the default month, exact decimal addition, and the uncategorised bucket. |

---

## Deployment

The demo is two free services. No card, no paid tier, no external database.

| Part | Where | How it gets there |
| --- | --- | --- |
| API | Render, free web service, Frankfurt | Built from this repo on every push to `main` |
| Web interface | GitHub Pages | `.github/workflows/pages.yml` uploads the `web/` folder |

### API on Render

`render.yaml` describes the service, so it can be recreated from this repository
with New > Blueprint. The settings that matter:

| Setting | Value |
| --- | --- |
| Build command | `npm install` |
| Start command | `npm run seed && npm start` |
| Health check | `/health` |
| `NODE_VERSION` | `20.19.0` |

`NODE_VERSION` is not optional. `engines.node` is the unbounded range `>=20`, and
an unbounded range resolves to the latest Node release, which was 26 when this
was deployed. `better-sqlite3` does not compile against that V8 API and the build
fails with a wall of `node-gyp` errors. Pinning the version in the dashboard or
in `render.yaml` is what fixes it; pinning `engines.node` to `20.x` here would be
the tidier long-term fix.

Environment variables:

| Key | Value |
| --- | --- |
| `JWT_SECRET` | A long random string, generated once and never committed |
| `CORS_ORIGIN` | `https://abdelrahman-ahmed-eg.github.io` |
| `DB_PATH` | `./data/app.db` |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `20.19.0` |

`CORS_ORIGIN` takes the origin only, without the `/expense-tracker-api/` path: a
browser compares scheme, host and port, nothing else.

### Web interface on GitHub Pages

The site is built by GitHub Actions rather than served from a `gh-pages` branch.
Pages can only publish the repository root or `/docs`, and the frontend lives in
`web/`, so the workflow uploads that folder as the site artifact. One repository
setting has to be set once: Settings > Pages > Source = **GitHub Actions**.

`web/js/config.js` resolves the API base URL in this order: `?api=` in the query
string, then a value remembered in localStorage, then the deployed API when the
page is served from `*.github.io`, then `http://localhost:3000`. Local
development is unchanged by the deployment.

### What free hosting costs

Render's free web services have no persistent disk, so the SQLite file lives on
an ephemeral filesystem:

- Every restart, redeploy or idle spin-down wipes the database. The start command
  reseeds it, so the demo account and its three months of transactions come back
  exactly as `npm run seed` leaves them, with dates relative to the day the
  service woke up.
- Anything a visitor adds is lost at the next restart.
- The service spins down after 15 minutes without traffic and takes roughly a
  minute to wake on the next request.
- A workspace gets 750 free instance hours a month, which is just enough for one
  service that never sleeps.

If the data needs to survive, the smallest change is a hosted SQLite service such
as Turso (libSQL), or Postgres, and swapping the models over. A persistent disk on
Render is not part of the free tier: it starts at $0.25/GB on a $7/month instance.

---

## Notes

The code is
meant to be read: every file has comments explaining not just what it does but
why it is built that way, and the trade-offs are spelled out where they matter.
Anyone is welcome to read it, run it, and point out what could be better.

Not implemented (deliberately, so there is room to grow): pagination, budgets,
rate limiting, refresh tokens, transfers between accounts, and a Dockerfile.
See the exercises in `docs/ARABIC-GUIDE.md`.

## License

MIT
