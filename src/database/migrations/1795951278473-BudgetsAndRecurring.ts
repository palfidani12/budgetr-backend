/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class BudgetsAndRecurring1795951278473 implements MigrationInterface {
    name = 'BudgetsAndRecurring1795951278473'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // recurring_transaction gets a new shape (dates instead of free-text
        // times). It never had an API, so it should be empty; refuse rather
        // than guess how to convert rows that somehow exist.
        const [{ count }] = await queryRunner.query(`SELECT count(*)::int AS count FROM "recurring_transaction"`);
        if (count > 0) {
            throw new Error(`recurring_transaction has ${count} rows; remove or convert them before running this migration`);
        }

        await queryRunner.query(`CREATE TABLE "budget" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "amount" numeric(14,2) NOT NULL, "alertPercent" integer NOT NULL DEFAULT '80', "userId" uuid NOT NULL, "categoryId" uuid NOT NULL, CONSTRAINT "PK_9af87bcfd2de21bd9630dddaa0e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_940d9e3adafad305dab5dfd0d1" ON "budget" ("userId", "categoryId") WHERE "deletedAt" IS NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "startTime"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "endTime"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "vendorName" character varying NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "startDate" date NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "endDate" date`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "interval" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "occurrencesCreated" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "nextRunDate" date`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "active" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD "recurringTransactionId" uuid`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "moneyPocketId" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_8d3edcfc6be7f218ea1c110325" ON "recurring_transaction" ("nextRunDate") `);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2" FOREIGN KEY ("moneyPocketId") REFERENCES "money_pocket"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD CONSTRAINT "FK_cfd18ed127ef44ee22791329320" FOREIGN KEY ("recurringTransactionId") REFERENCES "recurring_transaction"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "budget" ADD CONSTRAINT "FK_8ed65c868c97a5fb471d85efb01" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "budget" ADD CONSTRAINT "FK_4aeadf37446801c8f4d2d26441b" FOREIGN KEY ("categoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "budget" DROP CONSTRAINT "FK_4aeadf37446801c8f4d2d26441b"`);
        await queryRunner.query(`ALTER TABLE "budget" DROP CONSTRAINT "FK_8ed65c868c97a5fb471d85efb01"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP CONSTRAINT "FK_cfd18ed127ef44ee22791329320"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8d3edcfc6be7f218ea1c110325"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ALTER COLUMN "moneyPocketId" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2" FOREIGN KEY ("moneyPocketId") REFERENCES "money_pocket"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP COLUMN "recurringTransactionId"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "active"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "nextRunDate"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "occurrencesCreated"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "interval"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "endDate"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "startDate"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "vendorName"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "endTime" character varying`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "startTime" character varying NOT NULL`);
        await queryRunner.query(`DROP INDEX "public"."IDX_940d9e3adafad305dab5dfd0d1"`);
        await queryRunner.query(`DROP TABLE "budget"`);
    }

}
