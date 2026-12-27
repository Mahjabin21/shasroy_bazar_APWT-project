import { MigrationInterface, QueryRunner } from "typeorm";

// FR-04: a 17 digit NID is the birth year followed by the 13 digit NID of the same person,
// so the last 13 digits may appear only once. A 10 digit NID is compared as it is.
export class AddNidIdentityIndex1798395428062 implements MigrationInterface {
    name = 'AddNidIdentityIndex1798395428062'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_ekyc_nid_identity" ON "EKYC_Verification" (right("nid_number", 13))
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX "public"."UQ_ekyc_nid_identity"
        `);
    }

}
