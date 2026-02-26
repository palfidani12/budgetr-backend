# Budgetr backend

## Endpoint structure

Base URL: `http://localhost:3000`

### App

- `GET /` - health/basic hello response

### Auth (`/auth`)

- `POST /auth/login` - login (guarded by local auth)
- `POST /auth/refresh` - refresh access token (uses `refreshToken` cookie)
- `POST /auth/logout` - logout (JWT required)
- `GET /auth/loggedInUser` - current logged in user (JWT required)

### User (`/user`)

- `GET /user/summary` - user summary in date range (JWT required)
- `GET /user/userTransactions` - user transactions (JWT required)
- `POST /user/register` - register new user
- `GET /user` - list users
- `GET /user/:id` - get user by id
- `PATCH /user/:id` - update user
- `DELETE /user/:id` - delete user
- `GET /user/getLoggedInUser` - current logged in user (JWT required)

### Money Pocket (`/moneyPocket`)

- `POST /moneyPocket` - create pocket
- `GET /moneyPocket/:id` - get pocket by id
- `PUT /moneyPocket/:id` - update pocket
- `DELETE /moneyPocket/:id` - delete pocket

### Transaction (`/transaction`)

- `POST /transaction/create` - create transaction
- `GET /transaction` - list transactions
- `GET /transaction/:id` - get transaction by id
- `PATCH /transaction/:id` - update transaction
- `DELETE /transaction/:id` - delete transaction

### Scheduled Transactions (`/scheduled-transactions`)

- `POST /scheduled-transactions` - create scheduled transaction
- `GET /scheduled-transactions` - list scheduled transactions
- `GET /scheduled-transactions/:id` - get scheduled transaction by id
- `PATCH /scheduled-transactions/:id` - update scheduled transaction
- `DELETE /scheduled-transactions/:id` - delete scheduled transaction

## TODO List:

- [ ] Filter user routes to not return password hash
- [ ] Fix .env variables in modules
- [ ] For GET moneypocket add a param option of withTransactions so we only fetch transactions when needed
- [ ] Protect endpoints with authentication after all are done
- [ ] Update transaction endpoint created with attention to currency (should be the same with the money pocket) 
- [ ] Migrate class-validator to zod 
- [ ] Finish pocket type validation
- [ ] Fix .env variables in auth strategies
- [ ] Validate ids given as params to requests
- [ ] Update Auth service tests
