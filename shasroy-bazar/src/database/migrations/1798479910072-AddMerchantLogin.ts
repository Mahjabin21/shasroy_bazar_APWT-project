import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMerchantLogin1798479910072 implements MigrationInterface {
    name = 'AddMerchantLogin1798479910072'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD "pin_hash" character varying
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD "failed_login_attempts" integer NOT NULL DEFAULT '0'
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD "locked_until" TIMESTAMP WITH TIME ZONE
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_merchants_store_number" ON "merchants" ("contact_phone")
            WHERE "pin_hash" IS NOT NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX "public"."UQ_merchants_store_number"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP COLUMN "locked_until"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP COLUMN "failed_login_attempts"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP COLUMN "pin_hash"
        `);
    }

}
