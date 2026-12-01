# Budgetr backend

## Running locally

1. Copy `.env.example` to `.env` and fill it in.
2. Start Postgres (the local setup uses the `budgetr-postgres` Docker container on port 8080).
3. `npm run start:dev`. Pending migrations are applied automatically on startup.

## AI features (Gemini)

Receipt photos are read by Gemini (`gemini-3.8-flash`, vision + structured output) in
`src/modules/receipt/receipt-scanner.service.ts`. Statement lines and uncategorized transactions get
category suggestions from `gemini-3.5-flash-lite` in `src/modules/category/statement-categorizer.service.ts`,
after the user's own history for the same merchant.

- Set `GEMINI_API_KEY` in `.env` (create one in Google AI Studio). Without it the app runs normally:
  `POST /receipts/scan` returns 503 and category suggestions come from history only.
- On Gemini's free tier, Google may use what you send (receipt photos, statement lines) to improve its
  products. On the paid tier it does not. Requests are sent with `store: false`.
- The frontend shrinks photos to 1568px on the long edge before uploading, which keeps uploads fast.
- The photo is stored in the `receipt` table (`bytea`) so it can be viewed later.
- Model output is never trusted as-is: it is checked against the schema, currencies, dates and category
  ids are validated, and the category last used for the same merchant replaces the model's guess.

**Trying it from a phone:** the phone must reach both servers on your LAN. Run the frontend with
`npm run dev -- --host`, set the frontend's `VITE_BACKEND_BASE_URL` to `http://<your-computer-ip>:3000`,
and in this `.env` set `FRONTEND_ORIGIN=http://<your-computer-ip>:5173` and `COOKIE_SECURE=false`
(browsers drop secure cookies over plain http). Put them back afterwards.

## Database migrations

The schema is managed by TypeORM migrations in `src/database/migrations`; `synchronize` is off.

- Change an entity, then generate a migration from the diff:
  `npm run migration:generate -- src/database/migrations/<DescriptiveName>`
- **Always read the generated file.** For column type changes TypeORM emits
  `DROP COLUMN` + `ADD COLUMN`, which deletes the data. Rewrite those as
  `ALTER COLUMN ... TYPE ... USING ...` (see `DecimalMoneyAndNullableFields`).
- `npm run migration:run` / `npm run migration:revert` / `npm run migration:show`

Databases created before migrations existed (by `synchronize`) are detected by
the `InitialSchema` migration and treated as already baselined.

## Conventions

- **Auth:** every route requires a `Bearer` access token unless it's marked `@Public()`.
  Use `@CurrentUser()` to get `{ userId, email }`. Never take a user id from the request body or URL.
- **Ownership:** services take `userId` and scope every query by it, returning 404 for
  other users' data.
- **Money** is stored as `numeric(14,2)` (`@MoneyColumn()`) and returned as a JS number.
  Negative amounts are spending, positive are income.
- **Pocket types** (`PocketType`): checking, savings, cash, creditCard, loan, investment.
  Money owed is a negative balance (a card with €120 spent is -120), so net worth is the sum of balances.
- **Transaction kinds** (`TransactionKind`): `regular` is income/spending and the only kind
  counted in summaries. `transfer` legs share a `transferId`. `adjustment` records a manual balance correction.
- **Categories** belong to a user and are at most one level deep (category → subcategories).
  New users get the starter set in `default-categories.ts`. A transaction has at most one category;
  `null` means uncategorized.
- **Recurring transactions** are created by `RecurringRunnerService` at startup and every hour.
  Dates are plain `YYYY-MM-DD` computed from the start date (Jan 31 monthly → Feb 28 → Mar 31), each
  occurrence is booked at 12:00 UTC, and a schedule is row-locked while it runs so overlapping runs
  can't double-book. A start date in the past is filled in (at most 366 occurrences per run).
- **Budgets** are monthly limits per spending category in the base currency; a top-level budget
  includes its subcategories. Status uses the same numbers as `/category/spending`.
- **Exchange rates** come from the ECB via Frankfurter (no key; only currency codes are sent),
  cached in memory for 6 hours. Override the source with `EXCHANGE_RATES_URL`.
- **Balances:** a pocket's balance is the running total of its transactions. Creating,
  editing the amount of, or deleting a transaction adjusts the balance in the same DB transaction.
- **Timestamps** are `timestamptz`; send ISO 8601 strings with an offset or `Z`.

## Endpoint structure

Base URL: `http://localhost:3000`. 🔓 = public, everything else needs a token.

### Auth (`/auth`)

- 🔓 `POST /auth/login` - login with `{ email, password }`, returns `{ accessToken, userId }` and sets the `refreshToken` cookie
- 🔓 `POST /auth/refresh` - new access token from the `refreshToken` cookie
- `POST /auth/logout` - clear the refresh cookie
- `GET /auth/loggedInUser` - `{ userId, email }` from the token

### User (`/user`)

- 🔓 `POST /user/register` - register new user
- `GET /user/me` - logged-in user with their money pockets
- `PATCH /user/me` - update profile, including `baseCurrency` (not password)
- `DELETE /user/me` - delete account
- `GET /user/summary?from=<ISO>&to=<ISO>` - income and spending per currency in the range
- `GET /user/userTransactions` - all of the user's transactions, newest first

### Money Pocket (`/moneyPocket`)

- `POST /moneyPocket` - create pocket `{ startBalance, currency, pocketName, pocketType, iconUrl?, creditLimit?, goalAmount?, goalDeadline?, loanAmount? }`.
  Type-specific fields are only kept for their type (creditLimit: creditCard, goal*: savings, loanAmount: loan)
- `GET /moneyPocket` - list the user's pockets
- `GET /moneyPocket/netWorth` - every pocket converted to the user's `baseCurrency`, with totals, assets, liabilities and breakdowns
- `GET /moneyPocket/:id` - get pocket with its transactions
- `PUT /moneyPocket/:id` - update pocket; `updatedBalance` records an adjustment transaction; send `null` to clear a type-specific field
- `DELETE /moneyPocket/:id` - delete pocket

### Transaction (`/transaction`)

- `POST /transaction/create` - create transaction `{ amount, transactionName, vendorName?, transactionTime, moneyPocketId, categoryId?, receiptId? }`
- `GET /transaction` - list the user's transactions
- `GET /transaction/:id` - get transaction by id
- `PATCH /transaction/:id` - update transaction
- `DELETE /transaction/:id` - delete transaction (deleting a transfer leg deletes the whole transfer)

The amount of a transfer leg can't be changed with `PATCH`; delete and recreate the transfer.

### Category (`/category`)

- `GET /category` - the user's categories as a tree (top-level with `children`)
- `POST /category` - create `{ name, icon?, color?, kind?, parentId? }`; subcategories take their parent's kind
- `PATCH /category/:id` - update; `parentId: null` makes it top-level
- `DELETE /category/:id?replacementId=` - delete with its subcategories; their transactions move to
  `replacementId` or become uncategorized
- `GET /category/spending?from=<ISO>&to=<ISO>` - regular transactions grouped by top-level category,
  converted to the base currency, split into `expenses` and `income`
- `GET /category/suggest?vendorName=` - the category last used for that vendor, or `null`

### Receipts (`/receipts`)

- `POST /receipts/scan` - `multipart/form-data` with the photo in `image` (JPEG, PNG, WebP or GIF, under 5 MB).
  Returns `{ receiptId, extraction, categorySource }` for the user to review; nothing is saved as a transaction
- `GET /receipts/:id` - what was read and which transaction it's attached to
- `GET /receipts/:id/image` - the stored photo

Save the reviewed transaction with `POST /transaction/create` and `receiptId` to attach the receipt.

### Transfer (`/transfer`)

- `POST /transfer` - move money between two of the user's pockets
  `{ fromPocketId, toPocketId, amount, receivedAmount?, transactionTime?, note? }`.
  `receivedAmount` (in the destination currency) is required when the currencies differ
- `DELETE /transfer/:transferId` - delete both legs and reverse the balances

### Recurring (`/recurring`)

- `GET /recurring` - the user's schedules
- `GET /recurring/upcoming?days=30` - occurrences due in the next N days
- `POST /recurring` - `{ moneyPocketId, amount, name, vendorName?, categoryId?, startDate, endDate?, frequency, interval? }`
  (`frequency`: daily, weekly, monthly, yearly; negative amount = payment). Anything already due is created immediately
- `PATCH /recurring/:id` - `amount`, `name`, `vendorName`, `categoryId`, `endDate`, `active` (false pauses; resuming fills in missed dates)
- `DELETE /recurring/:id` - stop the schedule; transactions it created are kept

### Budgets (`/budget`)

- `GET /budget` - the user's budgets
- `GET /budget/status?from=<ISO>&to=<ISO>` - spent, remaining, percent and `ok`/`warning`/`over` per budget
- `POST /budget` - `{ categoryId, amount, alertPercent? }` (one per spending category)
- `PATCH /budget/:id` - `amount`, `alertPercent`
- `DELETE /budget/:id`

### Reports (`/report`)

- `GET /report/cashflow?months=6&timeZone=Europe/Budapest` - income, expenses and net per month in the
  base currency (regular transactions only; other currencies at today's rates)

## Backups

`budgetr.command` starts the database first and runs `scripts/backup.sh`, which saves one backup a day to
`backups/auto-YYYY-MM-DD.dump` (before any update can change the data) and keeps the newest 14.
`scripts/backup.sh --now` takes an extra one (`backups/manual-…`) that is never removed. `backups/` is not in git.

Restore one (this replaces the current data):

```bash
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backups/auto-2026-12-01.dump
```

