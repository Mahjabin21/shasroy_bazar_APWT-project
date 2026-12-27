import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailOtp1798384560263 implements MigrationInterface {
    name = 'AddEmailOtp1798384560263'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "email_otp" (
                "email_otp_id" SERIAL NOT NULL,
                "email" character varying(120) NOT NULL,
                "code_hash" character varying(100),
                "expires_at" TIMESTAMP WITH TIME ZONE,
                "attempts" integer NOT NULL DEFAULT '0',
                "send_count" integer NOT NULL DEFAULT '0',
                "last_sent_at" TIMESTAMP WITH TIME ZONE,
                "blocked_until" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "UQ_779f0a5589717d3adf7b838255c" UNIQUE ("email"),
                CONSTRAINT "PK_362b91faeb3c61106dab1211f4c" PRIMARY KEY ("email_otp_id")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD "email" character varying(120)
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "users" DROP CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3"
        `);
        await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "email"
        `);
        await queryRunner.query(`
            DROP TABLE "email_otp"
        `);
    }

}
