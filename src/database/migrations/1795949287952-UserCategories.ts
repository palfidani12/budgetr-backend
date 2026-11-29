/* eslint-disable */
import { MigrationInterface, QueryRunner } from "typeorm";

type FrozenCategory = {
    name: string;
    icon: string;
    color: string;
    kind: 'expense' | 'income';
    children?: { name: string; icon: string }[];
};

// Frozen copy of DEFAULT_CATEGORIES at the time of this migration, so later
// edits to the starter set don't change what this migration did.
const STARTER_CATEGORIES: FrozenCategory[] = [
    {
        "name": "Food & Dining",
        "icon": "🍽️",
        "color": "#ef4444",
        "kind": "expense",
        "children": [
            {
                "name": "Groceries",
                "icon": "🛒"
            },
            {
                "name": "Restaurants",
                "icon": "🍴"
            },
            {
                "name": "Coffee & Snacks",
                "icon": "☕"
            }
        ]
    },
    {
        "name": "Transportation",
        "icon": "🚗",
        "color": "#3b82f6",
        "kind": "expense",
        "children": [
            {
                "name": "Fuel",
                "icon": "⛽"
            },
            {
                "name": "Public Transport",
                "icon": "🚆"
            },
            {
                "name": "Parking",
                "icon": "🅿️"
            },
            {
                "name": "Taxi",
                "icon": "🚕"
            }
        ]
    },
    {
        "name": "Housing",
        "icon": "🏠",
        "color": "#0ea5e9",
        "kind": "expense",
        "children": [
            {
                "name": "Rent & Mortgage",
                "icon": "🔑"
            },
            {
                "name": "Utilities",
                "icon": "⚡"
            },
            {
                "name": "Internet & Phone",
                "icon": "🌐"
            },
            {
                "name": "Home & Garden",
                "icon": "🪴"
            }
        ]
    },
    {
        "name": "Shopping",
        "icon": "🛍️",
        "color": "#f59e0b",
        "kind": "expense",
        "children": [
            {
                "name": "Clothing",
                "icon": "👕"
            },
            {
                "name": "Electronics",
                "icon": "💻"
            },
            {
                "name": "Household",
                "icon": "🧴"
            }
        ]
    },
    {
        "name": "Entertainment",
        "icon": "🎬",
        "color": "#8b5cf6",
        "kind": "expense",
        "children": [
            {
                "name": "Subscriptions",
                "icon": "📺"
            },
            {
                "name": "Going Out",
                "icon": "🎟️"
            },
            {
                "name": "Hobbies",
                "icon": "🎨"
            }
        ]
    },
    {
        "name": "Health",
        "icon": "💊",
        "color": "#10b981",
        "kind": "expense",
        "children": [
            {
                "name": "Pharmacy",
                "icon": "💊"
            },
            {
                "name": "Doctor",
                "icon": "🩺"
            },
            {
                "name": "Fitness",
                "icon": "🏋️"
            }
        ]
    },
    {
        "name": "Travel",
        "icon": "✈️",
        "color": "#06b6d4",
        "kind": "expense"
    },
    {
        "name": "Education",
        "icon": "📚",
        "color": "#6366f1",
        "kind": "expense"
    },
    {
        "name": "Personal Care",
        "icon": "💇",
        "color": "#ec4899",
        "kind": "expense"
    },
    {
        "name": "Gifts & Donations",
        "icon": "🎁",
        "color": "#f43f5e",
        "kind": "expense"
    },
    {
        "name": "Kids & Pets",
        "icon": "🧸",
        "color": "#a855f7",
        "kind": "expense"
    },
    {
        "name": "Fees & Taxes",
        "icon": "🏦",
        "color": "#64748b",
        "kind": "expense"
    },
    {
        "name": "Other",
        "icon": "📦",
        "color": "#6b7280",
        "kind": "expense"
    },
    {
        "name": "Salary",
        "icon": "💼",
        "color": "#16a34a",
        "kind": "income"
    },
    {
        "name": "Freelance",
        "icon": "🧑‍💻",
        "color": "#22c55e",
        "kind": "income"
    },
    {
        "name": "Investment Income",
        "icon": "📈",
        "color": "#15803d",
        "kind": "income"
    },
    {
        "name": "Refunds",
        "icon": "↩️",
        "color": "#4ade80",
        "kind": "income"
    },
    {
        "name": "Gifts Received",
        "icon": "🎁",
        "color": "#86efac",
        "kind": "income"
    },
    {
        "name": "Other Income",
        "icon": "💰",
        "color": "#84cc16",
        "kind": "income"
    }
];

/**
 * Categories become per-user, and each transaction gets at most one.
 *
 * Before this, categories had no owner and transactions linked to any number
 * of them through a join table (there was no API to create categories, so
 * this is normally empty). Each old category that a transaction used is
 * copied to the user who used it, and each transaction keeps one of its
 * categories. Every existing user then gets the starter categories.
 */
export class UserCategories1795949287952 implements MigrationInterface {
    name = 'UserCategories1795949287952'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "icon" character varying NOT NULL DEFAULT '📦'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "color" character varying(7) NOT NULL DEFAULT '#6b7280'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "kind" character varying NOT NULL DEFAULT 'expense'`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "userId" uuid`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD "categoryId" uuid`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD "categoryId" uuid`);

        // One category per transaction: the first linked one
        await queryRunner.query(`
            CREATE TEMP TABLE first_category ON COMMIT DROP AS
            SELECT DISTINCT ON (j."transactionId") j."transactionId", j."transactionCategoryId" AS old_id
            FROM "transaction_categories_transaction_category" j
            ORDER BY j."transactionId", j."transactionCategoryId"`);
        // A private copy of each old category for every user who used it
        await queryRunner.query(`
            CREATE TEMP TABLE category_copy ON COMMIT DROP AS
            SELECT pairs."userId", pairs.old_id, uuid_generate_v4() AS new_id
            FROM (
                SELECT DISTINCT mp."userId", f.old_id
                FROM first_category f
                JOIN "transaction" t ON t.id = f."transactionId"
                JOIN "money_pocket" mp ON mp.id = t."moneyPocketId"
            ) pairs`);
        await queryRunner.query(`
            INSERT INTO "transaction_category" ("id", "name", "userId", "description")
            SELECT c.new_id, old.name, c."userId", ''
            FROM category_copy c JOIN "transaction_category" old ON old.id = c.old_id`);
        await queryRunner.query(`
            UPDATE "transaction" t SET "categoryId" = c.new_id
            FROM first_category f, "money_pocket" mp, category_copy c
            WHERE f."transactionId" = t.id AND mp.id = t."moneyPocketId"
              AND c."userId" = mp."userId" AND c.old_id = f.old_id`);
        // The ownerless originals are no longer used
        await queryRunner.query(`DROP TABLE "transaction_categories_transaction_category"`);
        await queryRunner.query(`DROP TABLE "recurring_transaction_categories_transaction_category"`);
        await queryRunner.query(`UPDATE "transaction_category" SET "parentCategoryId" = NULL WHERE "userId" IS NULL`);
        await queryRunner.query(`DELETE FROM "transaction_category" WHERE "userId" IS NULL`);

        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "description"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "iconUrl"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "userId" SET NOT NULL`);

        // Starter categories for every existing user
        const users: { id: string }[] = await queryRunner.query(`SELECT "id" FROM "user"`);
        for (const { id: userId } of users) {
            for (const parent of STARTER_CATEGORIES) {
                const [{ id: parentId }] = await queryRunner.query(
                    `INSERT INTO "transaction_category" ("name", "icon", "color", "kind", "userId") VALUES ($1, $2, $3, $4, $5) RETURNING "id"`,
                    [parent.name, parent.icon, parent.color, parent.kind, userId],
                );
                for (const child of parent.children ?? []) {
                    await queryRunner.query(
                        `INSERT INTO "transaction_category" ("name", "icon", "color", "kind", "userId", "parentCategoryId") VALUES ($1, $2, $3, $4, $5, $6)`,
                        [child.name, child.icon, parent.color, parent.kind, userId, parentId],
                    );
                }
            }
        }

        await queryRunner.query(`CREATE INDEX "IDX_b1f591ee1d30f2f1998cd560bf" ON "transaction_category" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_d3951864751c5812e70d033978" ON "transaction" ("categoryId") `);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD CONSTRAINT "FK_b1f591ee1d30f2f1998cd560bf7" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2" FOREIGN KEY ("parentCategoryId") REFERENCES "transaction_category"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transaction" ADD CONSTRAINT "FK_d3951864751c5812e70d033978d" FOREIGN KEY ("categoryId") REFERENCES "transaction_category"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction" ADD CONSTRAINT "FK_9df125eeb66acd35b815debd369" FOREIGN KEY ("categoryId") REFERENCES "transaction_category"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    // Restores the old shape. Categories stay (now without an owner) and each
    // transaction's category is linked back through the join table.
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP CONSTRAINT "FK_9df125eeb66acd35b815debd369"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP CONSTRAINT "FK_d3951864751c5812e70d033978d"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP CONSTRAINT "FK_b1f591ee1d30f2f1998cd560bf7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d3951864751c5812e70d033978"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b1f591ee1d30f2f1998cd560bf"`);

        await queryRunner.query(`CREATE TABLE "transaction_categories_transaction_category" ("transactionId" uuid NOT NULL, "transactionCategoryId" uuid NOT NULL, CONSTRAINT "PK_4c2eae98526ebafa272b207630d" PRIMARY KEY ("transactionId", "transactionCategoryId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_37f68180a208c4b02e7ecf492e" ON "transaction_categories_transaction_category" ("transactionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_0752409294ec6f5210a89a5c4f" ON "transaction_categories_transaction_category" ("transactionCategoryId") `);
        await queryRunner.query(`CREATE TABLE "recurring_transaction_categories_transaction_category" ("recurringTransactionId" uuid NOT NULL, "transactionCategoryId" uuid NOT NULL, CONSTRAINT "PK_cb8a6483d059608f96b5b849735" PRIMARY KEY ("recurringTransactionId", "transactionCategoryId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_37bb0fb1d6ecdc74955c6abd47" ON "recurring_transaction_categories_transaction_category" ("recurringTransactionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_4213449b8591ab263a3a59d327" ON "recurring_transaction_categories_transaction_category" ("transactionCategoryId") `);
        await queryRunner.query(`INSERT INTO "transaction_categories_transaction_category" SELECT "id", "categoryId" FROM "transaction" WHERE "categoryId" IS NOT NULL`);
        await queryRunner.query(`INSERT INTO "recurring_transaction_categories_transaction_category" SELECT "id", "categoryId" FROM "recurring_transaction" WHERE "categoryId" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" ADD CONSTRAINT "FK_37bb0fb1d6ecdc74955c6abd47a" FOREIGN KEY ("recurringTransactionId") REFERENCES "recurring_transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "recurring_transaction_categories_transaction_category" ADD CONSTRAINT "FK_4213449b8591ab263a3a59d3272" FOREIGN KEY ("transactionCategoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" ADD CONSTRAINT "FK_37f68180a208c4b02e7ecf492e0" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transaction_categories_transaction_category" ADD CONSTRAINT "FK_0752409294ec6f5210a89a5c4f4" FOREIGN KEY ("transactionCategoryId") REFERENCES "transaction_category"("id") ON DELETE CASCADE ON UPDATE CASCADE`);

        await queryRunner.query(`ALTER TABLE "recurring_transaction" DROP COLUMN "categoryId"`);
        await queryRunner.query(`ALTER TABLE "transaction" DROP COLUMN "categoryId"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "userId"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "kind"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "color"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" DROP COLUMN "icon"`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "iconUrl" character varying`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD "description" character varying NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ALTER COLUMN "description" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "transaction_category" ADD CONSTRAINT "FK_b3cec66ea525f02326d4e7c3ec2" FOREIGN KEY ("parentCategoryId") REFERENCES "transaction_category"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }
}
