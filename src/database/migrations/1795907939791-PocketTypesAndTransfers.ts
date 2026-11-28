/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class PocketTypesAndTransfers1795907939791 implements MigrationInterface {
    name = 'PocketTypesAndTransfers1795907939791'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transaction" ADD "kind" character varying NOT NULL DEFAULT 'regular'`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD "transferId" uuid`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "creditLimit" numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "goalAmount" numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "goalDeadline" date`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "loanAmount" numeric(14,2)`);
        await queryRunner.query(`ALTER TABLE "user" ADD "baseCurrency" character varying(3) NOT NULL DEFAULT 'EUR'`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "type" SET DEFAULT 'checking'`);
        await queryRunner.query(`CREATE INDEX "IDX_c110bb67a7f570f56f1990701c" ON "transaction" ("transferId") `);

        // Map the free-text pocket types used so far onto PocketType values
        await queryRunner.query(`
            UPDATE "money_pocket" SET "type" = CASE
                WHEN lower(trim("type")) IN ('saving', 'savings', 'savings account') THEN 'savings'
                WHEN lower(trim("type")) = 'cash' THEN 'cash'
                WHEN lower(trim("type")) IN ('credit', 'credit card', 'creditcard') THEN 'creditCard'
                WHEN lower(trim("type")) = 'loan' THEN 'loan'
                WHEN lower(trim("type")) IN ('investment', 'investment account', 'crypto', 'cryptocurrency', 'stocks') THEN 'investment'
                ELSE 'checking'
            END`);

        // Balance corrections made before transaction kinds existed
        await queryRunner.query(`
            UPDATE "transaction" SET "kind" = 'adjustment'
            WHERE "name" = 'User adjustment' AND "vendorName" = ''`);

        // Start each existing user on the currency most of their pockets use
        await queryRunner.query(`
            UPDATE "user" u SET "baseCurrency" = top.currency
            FROM (
                SELECT DISTINCT ON ("userId") "userId", upper("currency") AS currency
                FROM "money_pocket"
                WHERE "deletedAt" IS NULL AND length("currency") = 3
                GROUP BY "userId", upper("currency")
                ORDER BY "userId", count(*) DESC
            ) top
            WHERE top."userId" = u.id`);

        // saving_pocket and loan_pocket are replaced by money_pocket types.
        // They never had an API, but refuse to drop them if they hold data.
        for (const table of ['saving_pocket', 'loan_pocket']) {
            const [{ exists }] = await queryRunner.query(
                `SELECT to_regclass('public.${table}') IS NOT NULL AS "exists"`,
            );
            if (!exists) continue;
            const [{ count }] = await queryRunner.query(`SELECT count(*)::int AS count FROM "${table}"`);
            if (count > 0) {
                throw new Error(`${table} has ${count} rows; move them to money_pocket before running this migration`);
            }
            await queryRunner.query(`DROP TABLE "${table}"`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "loan_pocket" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "balance" numeric(14,2) NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "type" character varying NOT NULL, "iconUrl" character varying, "totalLoanAmount" numeric(14,2) NOT NULL, "userId" uuid, CONSTRAINT "PK_9b56639bca3be9a36c49a5a287c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "saving_pocket" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "balance" numeric(14,2) NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "type" character varying NOT NULL, "iconUrl" character varying, "totalLoanAmount" numeric(14,2) NOT NULL, "goalBalance" numeric(14,2) NOT NULL, "goalSetDeadline" character varying NOT NULL, "userId" uuid, CONSTRAINT "PK_f9a8606a498054f55d3e6e9dfbc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ADD CONSTRAINT "FK_7ff61226975014b40265aa45d50" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ADD CONSTRAINT "FK_638f8ee8d7803784c06ade8143a" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`UPDATE "money_pocket" SET "type" = CASE "type" WHEN 'checking' THEN 'bankAccount' WHEN 'savings' THEN 'saving' ELSE "type" END`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c110bb67a7f570f56f1990701c"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ALTER COLUMN "type" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "baseCurrency"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "loanAmount"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "goalDeadline"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "goalAmount"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "creditLimit"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP COLUMN "transferId"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP COLUMN "kind"`);
    }

}
