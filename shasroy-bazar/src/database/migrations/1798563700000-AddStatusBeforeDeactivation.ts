import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStatusBeforeDeactivation1798563700000 implements MigrationInterface {
    name = 'AddStatusBeforeDeactivation1798563700000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD "status_before_deactivation" character varying
        `);
        // stores that are deactivated already: rejected and never approved, as their notifications say
        await queryRunner.query(`
            UPDATE "merchants" m SET "status_before_deactivation" = 'rejected'
            WHERE m."status" = 'deactivated'
              AND EXISTS (SELECT 1 FROM "notifications" n WHERE n."merchant_id" = m."merchant_id" AND n."type" = 'MERCHANT_REJECTED')
              AND NOT EXISTS (SELECT 1 FROM "notifications" n WHERE n."merchant_id" = m."merchant_id" AND n."type" = 'MERCHANT_APPROVED')
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP COLUMN "status_before_deactivation"
        `);
    }

}
