import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailVerification1798385355158 implements MigrationInterface {
    name = 'AddEmailVerification1798385355158'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "pending_registrations" (
                "registration_id" uuid NOT NULL,
                "full_name" character varying NOT NULL,
                "mobile_number" character varying NOT NULL,
                "email" character varying(254) NOT NULL,
                "date_of_birth" date NOT NULL,
                "pin_hash" character varying NOT NULL,
                "code_hash" character varying,
                "code_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "code_sent_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "codes_sent" integer NOT NULL DEFAULT '1',
                "failed_attempts" integer NOT NULL DEFAULT '0',
                "blocked_until" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                CONSTRAINT "PK_06752687155182cf0e2c83f97b6" PRIMARY KEY ("registration_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_25061f6c2e6a5b4fc69830c922" ON "pending_registrations" ("created_at")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_395e19d5ee9c6ed34e696d7d3e" ON "pending_registrations" ("email", "created_at")
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD "email" character varying(254)
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email")
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD "email_verified_at" TIMESTAMP WITH TIME ZONE
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "email_verified_at"
        `);
        await queryRunner.query(`
            ALTER TABLE "users" DROP CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3"
        `);
        await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "email"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_395e19d5ee9c6ed34e696d7d3e"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_25061f6c2e6a5b4fc69830c922"
        `);
        await queryRunner.query(`
            DROP TABLE "pending_registrations"
        `);
    }

}
