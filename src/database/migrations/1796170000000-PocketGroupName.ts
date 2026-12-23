/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/** An optional group heading per account, e.g. the bank it is held at. */
export class PocketGroupName1796170000000 implements MigrationInterface {
    name = 'PocketGroupName1796170000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "money_pocket" ADD "groupName" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "money_pocket" DROP COLUMN "groupName"`);
    }

}
