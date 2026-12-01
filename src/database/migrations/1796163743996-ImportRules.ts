/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/** Rules that file statement lines under a category, or mark them as transfers. */
export class ImportRules1796163743996 implements MigrationInterface {
    name = 'ImportRules1796163743996'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "import_rule" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "pattern" character varying NOT NULL, "action" character varying NOT NULL, "userId" uuid NOT NULL, "categoryId" uuid, CONSTRAINT "PK_3cbc11cd2c01be5f0dda4f3c598" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7f78d341d1518660c617595b87" ON "import_rule" ("userId") `);
        await queryRunner.query(`ALTER TABLE "import_rule" ADD CONSTRAINT "FK_7f78d341d1518660c617595b87c" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "import_rule" ADD CONSTRAINT "FK_7903a5ab2689ecee5c054a6b00b" FOREIGN KEY ("categoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "import_rule" DROP CONSTRAINT "FK_7903a5ab2689ecee5c054a6b00b"`);
        await queryRunner.query(`ALTER TABLE "import_rule" DROP CONSTRAINT "FK_7f78d341d1518660c617595b87c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7f78d341d1518660c617595b87"`);
        await queryRunner.query(`DROP TABLE "import_rule"`);
    }

}
