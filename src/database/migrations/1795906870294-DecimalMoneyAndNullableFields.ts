/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class DecimalMoneyAndNullableFields1795906870294 implements MigrationInterface {
    name = 'DecimalMoneyAndNullableFields1795906870294'

    // Money columns are converted in place (ALTER ... TYPE ... USING) rather than
    // dropped and re-added, so existing balances and amounts are kept.
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "balance" TYPE numeric(14,2) USING "balance"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "balance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "iconUrl" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "totalLoanAmount" TYPE numeric(14,2) USING "totalLoanAmount"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "totalLoanAmount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "balance" TYPE numeric(14,2) USING "balance"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "balance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "iconUrl" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "totalLoanAmount" TYPE numeric(14,2) USING "totalLoanAmount"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "totalLoanAmount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "goalBalance" TYPE numeric(14,2) USING "goalBalance"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "goalBalance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "amount" TYPE numeric(24,8) USING "amount"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "buyPrice" TYPE numeric(24,8) USING "buyPrice"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "buyPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellPrice" TYPE numeric(24,8) USING "sellPrice"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellPrice" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellTime" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "amount" TYPE numeric(14,2) USING "amount"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "endTime" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "iconUrl" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "amount" TYPE numeric(14,2) USING "amount"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "vendorName" SET DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "balance" TYPE numeric(14,2) USING "balance"::numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "balance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "iconUrl" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "amount" TYPE numeric(24,8) USING "amount"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "buyPrice" TYPE numeric(24,8) USING "buyPrice"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "buyPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellPrice" TYPE numeric(24,8) USING "sellPrice"::numeric(24,8)`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellPrice" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellTime" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellTime" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellPrice" TYPE integer USING round("sellPrice")::integer`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "sellPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "buyPrice" TYPE integer USING round("buyPrice")::integer`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "buyPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "amount" TYPE integer USING round("amount")::integer`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "iconUrl" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "balance" TYPE integer USING round("balance")::integer`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "balance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "vendorName" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "amount" TYPE integer USING round("amount")::integer`);
        await queryRunner.query(`ALTER TABLE "transaction" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "iconUrl" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "endTime" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "amount" TYPE integer USING round("amount")::integer`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellTime" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellPrice" TYPE integer USING round("sellPrice")::integer`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "sellPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "buyPrice" TYPE integer USING round("buyPrice")::integer`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "buyPrice" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "amount" TYPE integer USING round("amount")::integer`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ALTER COLUMN "amount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "goalBalance" TYPE integer USING round("goalBalance")::integer`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "goalBalance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "totalLoanAmount" TYPE integer USING round("totalLoanAmount")::integer`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "totalLoanAmount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "iconUrl" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "balance" TYPE integer USING round("balance")::integer`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ALTER COLUMN "balance" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "totalLoanAmount" TYPE integer USING round("totalLoanAmount")::integer`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "totalLoanAmount" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "iconUrl" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "balance" TYPE integer USING round("balance")::integer`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ALTER COLUMN "balance" SET NOT NULL`);
    }

}
