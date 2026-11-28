# Budgetr backend

## Running locally

1. Copy `.env.example` to `.env` and fill it in.
2. Start Postgres (the local setup uses the `budgetr-postgres` Docker container on port 8080).
3. `npm run start:dev`. Pending migrations are applied automatically on startup.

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
- `PATCH /user/me` - update profile (not password)
- `DELETE /user/me` - delete account
- `GET /user/summary?from=<ISO>&to=<ISO>` - income and spending per currency in the range
- `GET /user/userTransactions` - all of the user's transactions, newest first

### Money Pocket (`/moneyPocket`)

- `POST /moneyPocket` - create pocket `{ startBalance, currency, pocketName, pocketType, iconUrl? }`
- `GET /moneyPocket` - list the user's pockets
- `GET /moneyPocket/:id` - get pocket with its transactions
- `PUT /moneyPocket/:id` - update pocket; `updatedBalance` records a "User adjustment" transaction
- `DELETE /moneyPocket/:id` - delete pocket

### Transaction (`/transaction`)

- `POST /transaction/create` - create transaction `{ amount, transactionName, vendorName?, transactionTime, moneyPocketId, categoryIds? }`
- `GET /transaction` - list the user's transactions
- `GET /transaction/:id` - get transaction by id
- `PATCH /transaction/:id` - update transaction
- `DELETE /transaction/:id` - delete transaction

### Scheduled Transactions (`/scheduled-transactions`)

Not implemented yet (Nest scaffold only).
