/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class TimestampsWithTimeZone1795906991759 implements MigrationInterface {
    name = 'TimestampsWithTimeZone1795906991759'

    // Converts in place, interpreting existing naive timestamps as UTC (which is
    // what Postgres' now() and the API's ISO strings produced), so no data is lost.
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "transactionTime" TYPE timestamptz USING "transactionTime" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE 'UTC'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "transactionTime" TYPE timestamp USING "transactionTime" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "deletedAt" TYPE timestamp USING "deletedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "updatedAt" TYPE timestamp USING "updatedAt" AT TIME ZONE 'UTC'`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "createdAt" TYPE timestamp USING "createdAt" AT TIME ZONE 'UTC'`);
    }

}
