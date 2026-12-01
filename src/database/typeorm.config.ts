import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { CryptoPosession } from './typeorm-entities/crypto-posession.entity';
import { MoneyPocket } from './typeorm-entities/money-pocket.entity';
import { RecurringTransaction } from './typeorm-entities/recurring-transaction.entity';
import { StockPosession } from './typeorm-entities/stock-posession.entity';
import { TransactionCategory } from './typeorm-entities/transaction-category.entity';
import { Transaction } from './typeorm-entities/transaction.entity';
import { User } from './typeorm-entities/user.entity';
import { Receipt } from './typeorm-entities/receipt.entity';
import { Budget } from './typeorm-entities/budget.entity';
import { GroceryGroup } from './typeorm-entities/grocery-group.entity';
import { TransactionItem } from './typeorm-entities/transaction-item.entity';
import { ImportRule } from './typeorm-entities/import-rule.entity';

/**
 * Shared by the Nest app (AppModule) and the TypeORM CLI (data-source.ts) so
 * both always see the same entities and migrations.
 *
 * The schema is owned by migrations, never by `synchronize`: change an entity,
 * then run `npm run migration:generate -- src/database/migrations/<Name>`.
 */
export const buildTypeOrmOptions = (): DataSourceOptions => ({
  type: 'postgres',
  host: process.env.DATABASE_HOST,
  port: parseInt(process.env.DATABASE_PORT ?? '5432'),
  username: process.env.DATABASE_USERNAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  entities: [
    CryptoPosession,
    MoneyPocket,
    RecurringTransaction,
    StockPosession,
    TransactionCategory,
    Transaction,
    User,
    Receipt,
    Budget,
    GroceryGroup,
    TransactionItem,
    ImportRule,
  ],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  synchronize: false,
});
