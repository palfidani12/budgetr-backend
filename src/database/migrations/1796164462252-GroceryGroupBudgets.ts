/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

/** An optional monthly budget per grocery group. */
export class GroceryGroupBudgets1796164462252 implements MigrationInterface {
    name = 'GroceryGroupBudgets1796164462252'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "grocery_group" ADD "monthlyBudget" numeric(14,2)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "grocery_group" DROP COLUMN "monthlyBudget"`);
    }

}
