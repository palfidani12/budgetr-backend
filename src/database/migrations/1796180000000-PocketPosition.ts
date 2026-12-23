/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/** The Overview order of each user's accounts, starting from the order they were added in. */
export class PocketPosition1796180000000 implements MigrationInterface {
    name = 'PocketPosition1796180000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "position" integer NOT NULL DEFAULT 0`);
        await queryRunner.query(`UPDATE "money_pocket" p SET "position" = s.rn FROM (SELECT "id", row_number() OVER (PARTITION BY "userId" ORDER BY "createdAt") - 1 AS rn FROM "money_pocket") s WHERE p."id" = s."id"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "position"`);
    }

}
