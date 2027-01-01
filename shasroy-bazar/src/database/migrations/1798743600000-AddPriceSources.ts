import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPriceSources1798743600000 implements MigrationInterface {
    name = 'AddPriceSources1798743600000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "market_price_reference"
                ADD "source_type" character varying(20) NOT NULL DEFAULT 'ADMIN',
                ADD "source_name" character varying(150) NOT NULL DEFAULT 'Added by an admin',
                ADD "price_date" date NOT NULL DEFAULT CURRENT_DATE,
                ADD "lowest_price" numeric(10, 2),
                ADD "highest_price" numeric(10, 2)
        `);
        // prices from before this change were seen on the day they were saved
        await queryRunner.query(`
            UPDATE "market_price_reference" SET "price_date" = "created_at"::date
        `);
        await queryRunner.query(`
            ALTER TABLE "market_price_reference" ALTER COLUMN "price_date" DROP DEFAULT
        `);
        await queryRunner.query(`
            ALTER TABLE "product_listing"
                ADD "mrp" numeric(10, 2),
                ADD "mrp_photo_url" text
        `);
        // FR-23: listings that no customer sees yet and that got the merchant's own price go on hold.
        // Live listings keep their price, so nothing changes under a customer's order.
        await queryRunner.query(`
            UPDATE "product_listing" p SET "system_price" = NULL
            WHERE p."moderation_status" <> 'APPROVED' AND p."listing_status" <> 'REMOVED'
                AND (
                    SELECT c."reference_source" FROM "pricing_calculation" c
                    WHERE c."listing_id" = p."listing_id"
                    ORDER BY c."calculation_id" DESC LIMIT 1
                ) = 'MERCHANT_ORIGINAL_PRICE'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // a listing on hold stays without a price: the old price is not known any more
        await queryRunner.query(`
            ALTER TABLE "product_listing" DROP COLUMN "mrp_photo_url", DROP COLUMN "mrp"
        `);
        await queryRunner.query(`
            ALTER TABLE "market_price_reference"
                DROP COLUMN "highest_price", DROP COLUMN "lowest_price", DROP COLUMN "price_date",
                DROP COLUMN "source_name", DROP COLUMN "source_type"
        `);
    }

}
