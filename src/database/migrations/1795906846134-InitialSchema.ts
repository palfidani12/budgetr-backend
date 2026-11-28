/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1795906846134 implements MigrationInterface {
    name = 'InitialSchema1795906846134'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Databases created before migrations existed were built by TypeORM's
        // `synchronize` and already have exactly this schema. Treat them as
        // baselined instead of failing on CREATE TABLE.
        const [{ exists }] = await queryRunner.query(
            `SELECT to_regclass('public.user') IS NOT NULL AS "exists"`,
        );
        if (exists) {
            return;
        }

        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
        await queryRunner.query(`CREATE TABLE "loan_pocket" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "balance" integer NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "type" character varying NOT NULL, "iconUrl" character varying NOT NULL, "totalLoanAmount" integer NOT NULL, "userId" uuid, CONSTRAINT "PK_9b56639bca3be9a36c49a5a287c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "saving_pocket" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "balance" integer NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "type" character varying NOT NULL, "iconUrl" character varying NOT NULL, "totalLoanAmount" integer NOT NULL, "goalBalance" integer NOT NULL, "goalSetDeadline" character varying NOT NULL, "userId" uuid, CONSTRAINT "PK_f9a8606a498054f55d3e6e9dfbc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "stock_posession" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "amount" integer NOT NULL, "stockName" character varying NOT NULL, "stockSymbol" character varying NOT NULL, "buyPrice" integer NOT NULL, "buyTime" character varying NOT NULL, "sellPrice" integer NOT NULL, "sellTime" character varying NOT NULL, "userId" uuid, CONSTRAINT "PK_f64308c597358c9e9cdf5f797b2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "recurring_transaction" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "amount" integer NOT NULL, "name" character varying NOT NULL, "currency" character varying NOT NULL, "startTime" character varying NOT NULL, "endTime" character varying NOT NULL, "frequency" character varying NOT NULL, "moneyPocketId" uuid, CONSTRAINT "PK_6f2199a889c8e4de41bcc2ca46c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "transaction_category" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "name" character varying NOT NULL, "description" character varying NOT NULL, "iconUrl" character varying NOT NULL, "parentCategoryId" uuid, CONSTRAINT "PK_abbe63b71ee4193f61c322ab497" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "transaction" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "amount" integer NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "vendorName" character varying NOT NULL, "transactionTime" TIMESTAMP NOT NULL, "moneyPocketId" uuid, CONSTRAINT "PK_89eadb93a89810556e1cbcd6ab9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "money_pocket" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "balance" integer NOT NULL, "currency" character varying NOT NULL, "name" character varying NOT NULL, "type" character varying NOT NULL, "iconUrl" character varying NOT NULL, "userId" uuid, CONSTRAINT "PK_c6187f03b612d5a584d3fdada0c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "user" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "nickName" character varying, "firstName" character varying NOT NULL, "lastName" character varying NOT NULL, "email" character varying NOT NULL, "password" character varying NOT NULL, "country" character varying NOT NULL, CONSTRAINT "PK_cace4a159ff9f2512dd42373760" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "crypto_posession" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "amount" integer NOT NULL, "cryptoName" character varying NOT NULL, "cryptoSymbol" character varying NOT NULL, "buyPrice" integer NOT NULL, "buyTime" character varying NOT NULL, "sellPrice" integer NOT NULL, "sellTime" character varying NOT NULL, "userId" uuid, CONSTRAINT "PK_725d687bfb4b25238c1b06c4603" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "recurring_transaction_categories_transaction_category" ("recurringTransactionId" uuid NOT NULL, "transactionCategoryId" uuid NOT NULL, CONSTRAINT "PK_cb8a6483d059608f96b5b849735" PRIMARY KEY ("recurringTransactionId", "transactionCategoryId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_37bb0fb1d6ecdc74955c6abd47" ON "recurring_transaction_categories_transaction_category" ("recurringTransactionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_4213449b8591ab263a3a59d327" ON "recurring_transaction_categories_transaction_category" ("transactionCategoryId") `);
        await queryRunner.query(`CREATE TABLE "transaction_categories_transaction_category" ("transactionId" uuid NOT NULL, "transactionCategoryId" uuid NOT NULL, CONSTRAINT "PK_4c2eae98526ebafa272b207630d" PRIMARY KEY ("transactionId", "transactionCategoryId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_37f68180a208c4b02e7ecf492e" ON "transaction_categories_transaction_category" ("transactionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_0752409294ec6f5210a89a5c4f" ON "transaction_categories_transaction_category" ("transactionCategoryId") `);
        await queryRunner.query(`ALTER TABLE "loan_pocket" ADD CONSTRAINT "FK_7ff61226975014b40265aa45d50" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" ADD CONSTRAINT "FK_638f8ee8d7803784c06ade8143a" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "stock_posession" ADD CONSTRAINT "FK_d3d5e937d59fd764ffca3a04bf8" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2" FOREIGN KEY ("moneyPocketId") REFERENCES "money_pocket"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2" FOREIGN KEY ("parentCategoryId") REFERENCES "transaction_category"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD CONSTRAINT "FK_2e273f221b17d3715ebc008753d" FOREIGN KEY ("moneyPocketId") REFERENCES "money_pocket"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD CONSTRAINT "FK_b896ddcc294c2f8d6fda61b2d4d" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" ADD CONSTRAINT "FK_76b4453608560cdf2e1d3079424" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" ADD CONSTRAINT "FK_37bb0fb1d6ecdc74955c6abd47a" FOREIGN KEY ("recurringTransactionId") REFERENCES "recurring_transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" ADD CONSTRAINT "FK_4213449b8591ab263a3a59d3272" FOREIGN KEY ("transactionCategoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" ADD CONSTRAINT "FK_37f68180a208c4b02e7ecf492e0" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" ADD CONSTRAINT "FK_0752409294ec6f5210a89a5c4f4" FOREIGN KEY ("transactionCategoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" DROP CONSTRAINT "FK_0752409294ec6f5210a89a5c4f4"`);
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" DROP CONSTRAINT "FK_37f68180a208c4b02e7ecf492e0"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" DROP CONSTRAINT "FK_4213449b8591ab263a3a59d3272"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" DROP CONSTRAINT "FK_37bb0fb1d6ecdc74955c6abd47a"`);
        await queryRunner.query(`ALTER TABLE "crypto_posession" DROP CONSTRAINT "FK_76b4453608560cdf2e1d3079424"`);
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP CONSTRAINT "FK_b896ddcc294c2f8d6fda61b2d4d"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP CONSTRAINT "FK_2e273f221b17d3715ebc008753d"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2"`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP CONSTRAINT "FK_ae4b89a74ff723ce0152c4b41c2"`);
        await queryRunner.query(`ALTER TABLE "stock_posession" DROP CONSTRAINT "FK_d3d5e937d59fd764ffca3a04bf8"`);
        await queryRunner.query(`ALTER TABLE "saving_pocket" DROP CONSTRAINT "FK_638f8ee8d7803784c06ade8143a"`);
        await queryRunner.query(`ALTER TABLE "loan_pocket" DROP CONSTRAINT "FK_7ff61226975014b40265aa45d50"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0752409294ec6f5210a89a5c4f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_37f68180a208c4b02e7ecf492e"`);
        await queryRunner.query(`DROP TABLE "transaction_categories_transaction_category"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4213449b8591ab263a3a59d327"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_37bb0fb1d6ecdc74955c6abd47"`);
        await queryRunner.query(`DROP TABLE "recurring_transaction_categories_transaction_category"`);
        await queryRunner.query(`DROP TABLE "crypto_posession"`);
        await queryRunner.query(`DROP TABLE "user"`);
        await queryRunner.query(`DROP TABLE "money_pocket"`);
        await queryRunner.query(`DROP TABLE "transaction"`);
        await queryRunner.query(`DROP TABLE "transaction_category"`);
        await queryRunner.query(`DROP TABLE "recurring_transaction"`);
        await queryRunner.query(`DROP TABLE "stock_posession"`);
        await queryRunner.query(`DROP TABLE "saving_pocket"`);
        await queryRunner.query(`DROP TABLE "loan_pocket"`);
    }

}
