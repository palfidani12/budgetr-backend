/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * A receipt can now belong to several transactions (split across categories),
 * so the link moves from receipt.transactionId to transaction.receiptId.
 * Existing links are copied over before the old column is dropped.
 */
export class ReceiptSplits1796138546407 implements MigrationInterface {
    name = 'ReceiptSplits1796138546407'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transaction" ADD "receiptId" uuid`);
        await queryRunner.query(`UPDATE "transaction" t SET "receiptId" = r."id" FROM "receipt" r WHERE r."transactionId" = t."id"`);
        await queryRunner.query(`CREATE INDEX "IDX_36607669bcd9352b3317a315a6" ON "transaction" ("receiptId") `);
        await queryRunner.query(`ALTER TABLE "transaction" ADD CONSTRAINT "FK_36607669bcd9352b3317a315a69" FOREIGN KEY ("receiptId") REFERENCES "receipt"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "receipt" DROP CONSTRAINT "FK_02f14371c4e1087a220b14a65c3"`);
        await queryRunner.query(`ALTER TABLE "receipt" DROP CONSTRAINT "REL_02f14371c4e1087a220b14a65c"`);
        await queryRunner.query(`ALTER TABLE "receipt" DROP COLUMN "transactionId"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "receipt" ADD "transactionId" uuid`);
        // Only one transaction fits in the old column: keep the earliest of a split
        await queryRunner.query(`UPDATE "receipt" r SET "transactionId" = first."id" FROM (SELECT DISTINCT ON ("receiptId") "id", "receiptId" FROM "transaction" WHERE "receiptId" IS NOT NULL ORDER BY "receiptId", "createdAt") first WHERE first."receiptId" = r."id"`);
        await queryRunner.query(`ALTER TABLE "receipt" ADD CONSTRAINT "REL_02f14371c4e1087a220b14a65c" UNIQUE ("transactionId")`);
        await queryRunner.query(`ALTER TABLE "receipt" ADD CONSTRAINT "FK_02f14371c4e1087a220b14a65c3" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP CONSTRAINT "FK_36607669bcd9352b3317a315a69"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_36607669bcd9352b3317a315a6"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP COLUMN "receiptId"`);
    }

}
