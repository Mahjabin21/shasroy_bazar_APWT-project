import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPinReset1798484253147 implements MigrationInterface {
    name = 'AddPinReset1798484253147'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "pin_resets" (
                "reset_id" uuid NOT NULL,
                "login_type" character varying(10) NOT NULL,
                "mobile_number" character varying(15) NOT NULL,
                "code_hash" character varying,
                "code_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "failed_attempts" integer NOT NULL DEFAULT '0',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                CONSTRAINT "PK_85d363543455c3ac76c36bd69cd" PRIMARY KEY ("reset_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_7ac15652e8af5ae0e30b8a338f" ON "pin_resets" ("created_at")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_db01bcb21190dc072585254fe6" ON "pin_resets" ("mobile_number", "created_at")
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD "pin_changed_at" TIMESTAMP WITH TIME ZONE
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD "pin_changed_at" TIMESTAMP WITH TIME ZONE
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP COLUMN "pin_changed_at"
        `);
        await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "pin_changed_at"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_db01bcb21190dc072585254fe6"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_7ac15652e8af5ae0e30b8a338f"
        `);
        await queryRunner.query(`
            DROP TABLE "pin_resets"
        `);
    }

}
