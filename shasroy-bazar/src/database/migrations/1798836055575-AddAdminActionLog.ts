import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAdminActionLog1798836055575 implements MigrationInterface {
    name = 'AddAdminActionLog1798836055575'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "admin_action" (
                "action_id" SERIAL NOT NULL,
                "admin_name" character varying(100) NOT NULL,
                "action" character varying(50) NOT NULL,
                "target_type" character varying(30) NOT NULL,
                "target_id" integer,
                "target_name" character varying(250),
                "previous_status" character varying(40),
                "new_status" character varying(40),
                "details" text,
                "finished" boolean NOT NULL DEFAULT false,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "admin_id" integer,
                CONSTRAINT "PK_a007d0c28f029b73ccbfc7f8edf" PRIMARY KEY ("action_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_427cb341fe787763ddcb1d5866" ON "admin_action" ("created_at")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_44802dc59edb6352d5f29035c7" ON "admin_action" ("target_type", "created_at")
        `);
        await queryRunner.query(`
            ALTER TABLE "admin_action"
            ADD CONSTRAINT "FK_1b457a9755304de422b473b1e1f" FOREIGN KEY ("admin_id") REFERENCES "administrator"("admin_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "admin_action" DROP CONSTRAINT "FK_1b457a9755304de422b473b1e1f"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_44802dc59edb6352d5f29035c7"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_427cb341fe787763ddcb1d5866"
        `);
        await queryRunner.query(`
            DROP TABLE "admin_action"
        `);
    }

}
