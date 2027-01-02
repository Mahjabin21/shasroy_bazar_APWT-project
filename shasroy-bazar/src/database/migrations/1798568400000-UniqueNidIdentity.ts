import { MigrationInterface, QueryRunner } from "typeorm";

// FR-04: a 17 digit NID is the birth year and then the 13 digit NID of the same person,
// so the last 13 digits may appear only once. A 10 digit NID is compared as it is.
export class UniqueNidIdentity1798568400000 implements MigrationInterface {
    name = 'UniqueNidIdentity1798568400000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // An admin must decide which account is real, so nothing is changed here.
        // The message has only application numbers: the error of PostgreSQL would show the NID
        const duplicates: { ids: string }[] = await queryRunner.query(`
            SELECT STRING_AGG("ekyc_id"::text, ' and ' ORDER BY "ekyc_id") AS "ids"
            FROM "EKYC_Verification"
            GROUP BY RIGHT("nid_number", 13)
            HAVING COUNT(*) > 1
        `);
        if (duplicates.length > 0) {
            throw new Error(`One NID is used by more than one account. Check these eKYC applications (ekyc_id) and keep only the right one, then run the migration again: ${duplicates.map((d) => d.ids).join('; ')}`);
        }
        await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_ekyc_nid_identity" ON "EKYC_Verification" (RIGHT("nid_number", 13))
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX "public"."UQ_ekyc_nid_identity"
        `);
    }

}
