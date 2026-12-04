# Database Design

Prisma models:
- `User`
- `Category`
- `Transaction`
- `Budget`
- `RecurringRule`
- `Notification`
- `ExchangeRate`
- `ImportBatch`

Financial amounts use `Decimal(18,2)`. Transactions store positive amounts and an explicit `INCOME` or `EXPENSE` type. `amountBase` stores the converted amount in the user's preferred base currency.

User ownership is enforced through foreign keys and API queries. Categories, transactions, budgets, recurring rules and notifications are isolated by `userId`.
