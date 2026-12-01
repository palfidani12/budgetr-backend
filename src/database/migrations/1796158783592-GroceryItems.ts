/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Item lines on transactions and the grocery groups they are sorted into, for
 * the Groceries tab. Existing "Groceries" categories start out tracked.
 */
export class GroceryItems1796158783592 implements MigrationInterface {
    name = 'GroceryItems1796158783592'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "grocery_group" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying NOT NULL, "icon" character varying NOT NULL DEFAULT '🛒', "userId" uuid NOT NULL, CONSTRAINT "PK_88db33260a81d1128edd13c4869" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_9021022aa1692dadd7af54c120" ON "grocery_group" ("userId") `);
        await queryRunner.query(`CREATE TABLE "transaction_item" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "description" character varying NOT NULL, "quantity" numeric(24,8), "amount" numeric(14,2) NOT NULL, "position" integer NOT NULL DEFAULT '0', "transactionId" uuid NOT NULL, "groupId" uuid, CONSTRAINT "PK_b40595241a69876722f692d041f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2705caeb66a0fa4505f53f04e8" ON "transaction_item" ("transactionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_b7d9d67da6eba2cc3a090444c0" ON "transaction_item" ("groupId") `);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "tracksItems" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`UPDATE "transaction_category" SET "tracksItems" = true WHERE "name" = 'Groceries'`);
        await queryRunner.query(`ALTER TABLE "grocery_group" ADD CONSTRAINT "FK_9021022aa1692dadd7af54c1207" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction_item" ADD CONSTRAINT "FK_2705caeb66a0fa4505f53f04e8f" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction_item" ADD CONSTRAINT "FK_b7d9d67da6eba2cc3a090444c0c" FOREIGN KEY ("groupId") REFERENCES "grocery_group"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transaction_item" DROP CONSTRAINT "FK_b7d9d67da6eba2cc3a090444c0c"`);
        await queryRunner.query(`ALTER TABLE "transaction_item" DROP CONSTRAINT "FK_2705caeb66a0fa4505f53f04e8f"`);
        await queryRunner.query(`ALTER TABLE "grocery_group" DROP CONSTRAINT "FK_9021022aa1692dadd7af54c1207"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "tracksItems"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b7d9d67da6eba2cc3a090444c0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2705caeb66a0fa4505f53f04e8"`);
        await queryRunner.query(`DROP TABLE "transaction_item"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9021022aa1692dadd7af54c120"`);
        await queryRunner.query(`DROP TABLE "grocery_group"`);
    }

}
