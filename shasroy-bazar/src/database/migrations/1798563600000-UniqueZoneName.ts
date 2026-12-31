import { MigrationInterface, QueryRunner } from "typeorm";

export class UniqueZoneName1798563600000 implements MigrationInterface {
    name = 'UniqueZoneName1798563600000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "service_zone" SET "zone_name" = TRIM(REGEXP_REPLACE("zone_name", ' +', ' ', 'g'))
        `);
        // a later zone with the same name keeps its data and gets its number, for example "uttara (5)"
        await queryRunner.query(`
            UPDATE "service_zone" z SET "zone_name" = LEFT(z."zone_name", 88) || ' (' || z."zone_id" || ')'
            WHERE EXISTS (
                SELECT 1 FROM "service_zone" older
                WHERE LOWER(older."zone_name") = LOWER(z."zone_name") AND older."zone_id" < z."zone_id"
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_service_zone_name" ON "service_zone" (LOWER("zone_name"))
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX "public"."UQ_service_zone_name"
        `);
    }

}
