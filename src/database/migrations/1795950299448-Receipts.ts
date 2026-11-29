/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

export class Receipts1795950299448 implements MigrationInterface {
    name = 'Receipts1795950299448'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "receipt" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "mimeType" character varying NOT NULL, "image" bytea NOT NULL, "extraction" jsonb NOT NULL, "model" character varying NOT NULL, "userId" uuid NOT NULL, "transactionId" uuid, CONSTRAINT "REL_02f14371c4e1087a220b14a65c" UNIQUE ("transactionId"), CONSTRAINT "PK_b4b9ec7d164235fbba023da9832" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_e011d4704c491f4d821d7ebb6c" ON "receipt" ("userId") `);
        await queryRunner.query(`ALTER TABLE "receipt" ADD CONSTRAINT "FK_e011d4704c491f4d821d7ebb6ca" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "receipt" ADD CONSTRAINT "FK_02f14371c4e1087a220b14a65c3" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "receipt" DROP CONSTRAINT "FK_02f14371c4e1087a220b14a65c3"`);
        await queryRunner.query(`ALTER TABLE "receipt" DROP CONSTRAINT "FK_e011d4704c491f4d821d7ebb6ca"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e011d4704c491f4d821d7ebb6c"`);
        await queryRunner.query(`DROP TABLE "receipt"`);
    }

}
