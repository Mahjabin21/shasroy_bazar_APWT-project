import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateTables1798354624746 implements MigrationInterface {
    name = 'CreateTables1798354624746'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "EKYC_Verification" (
                "ekyc_id" SERIAL NOT NULL,
                "nid_number" character varying(20) NOT NULL,
                "nid_front_url" text,
                "nid_back_url" text,
                "selfie_url" text,
                "provider_reference" character varying,
                "consent_timestamp" TIMESTAMP NOT NULL,
                "verification_status" character varying(40) NOT NULL DEFAULT 'pending',
                "decision_timestamp" TIMESTAMP,
                "user_id" integer,
                CONSTRAINT "UQ_1cc30f526b7596cacb7b858ef1d" UNIQUE ("nid_number"),
                CONSTRAINT "REL_811d3bac9c0c958e4eea38a897" UNIQUE ("user_id"),
                CONSTRAINT "PK_462a489f5252bbf63fd85658605" PRIMARY KEY ("ekyc_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "users" (
                "user_id" SERIAL NOT NULL,
                "full_name" character varying NOT NULL,
                "mobile_number" character varying NOT NULL,
                "date_of_birth" date NOT NULL,
                "pin_hash" character varying NOT NULL,
                "role" character varying NOT NULL DEFAULT 'user',
                "registration_status" character varying NOT NULL DEFAULT 'pending',
                "ekyc_status" character varying NOT NULL DEFAULT 'pending',
                "account_status" character varying NOT NULL DEFAULT 'active',
                "terms_consent" boolean NOT NULL DEFAULT false,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "failed_login_attempts" integer NOT NULL DEFAULT '0',
                "locked_until" TIMESTAMP,
                "selected_zone_id" integer,
                CONSTRAINT "UQ_350c2c34c6fdd4b292ab6e77879" UNIQUE ("mobile_number"),
                CONSTRAINT "PK_96aac72f1574b88752e9fb00089" PRIMARY KEY ("user_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "service_zone" (
                "zone_id" SERIAL NOT NULL,
                "zone_name" character varying(100) NOT NULL,
                "boundary_definition" text NOT NULL,
                "zone_status" character varying NOT NULL DEFAULT 'active',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "created_by_admin_id" integer NOT NULL,
                CONSTRAINT "PK_39596ae8e7060e07f64be1a2842" PRIMARY KEY ("zone_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "organization" (
                "org_id" SERIAL NOT NULL,
                "org_name" character varying(100) NOT NULL,
                "contact_person" character varying(100) NOT NULL,
                "contact_phone" character varying(20) NOT NULL,
                "organization_status" character varying(20) NOT NULL DEFAULT 'pending',
                "verified_at" TIMESTAMP,
                "rejection_reason" text,
                "user_id" integer NOT NULL,
                "verified_by_admin_id" integer,
                CONSTRAINT "REL_b93269ca4d9016837d22ab6e1e" UNIQUE ("user_id"),
                CONSTRAINT "PK_9e79847fb4b5883cf2f2f020079" PRIMARY KEY ("org_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "administrator" (
                "admin_id" SERIAL NOT NULL,
                "full_name" character varying(100) NOT NULL,
                "email" character varying NOT NULL,
                "password_hash" character varying NOT NULL,
                "role_tier" character varying NOT NULL,
                "admin_status" character varying NOT NULL DEFAULT 'active',
                CONSTRAINT "UQ_be0ce9bef56d5a30b9e57525643" UNIQUE ("email"),
                CONSTRAINT "PK_54aaafe35f06a608f9bd3f5c74e" PRIMARY KEY ("admin_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "advertisement_review" (
                "review_id" SERIAL NOT NULL,
                "previous_status" character varying(20) NOT NULL,
                "new_status" character varying(20) NOT NULL,
                "reason" text NOT NULL,
                "reviewed_at" TIMESTAMP NOT NULL DEFAULT now(),
                "ad_id" integer NOT NULL,
                "admin_id" integer NOT NULL,
                CONSTRAINT "PK_32b3a3a314dec6322e95444a6bc" PRIMARY KEY ("review_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "advertisement" (
                "ad_id" SERIAL NOT NULL,
                "campaign_name" character varying(100) NOT NULL,
                "content_url" character varying(255) NOT NULL,
                "start_date" date NOT NULL,
                "end_date" date NOT NULL,
                "budget" numeric(10, 2) NOT NULL,
                "ad_status" character varying(20) NOT NULL DEFAULT 'pending',
                "review_reason" text,
                "reviewed_at" TIMESTAMP,
                "org_id" integer,
                "reviewed_by_admin_id" integer,
                CONSTRAINT "PK_4bb60d138d8b4070b4adb95ab72" PRIMARY KEY ("ad_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_c48e2b5b1b19d32da2cff231e0" ON "advertisement" ("org_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "advertising_payment" (
                "payment_id" SERIAL NOT NULL,
                "amount" numeric(12, 2) NOT NULL,
                "payment_method" character varying(30) NOT NULL,
                "payment_status" character varying(30) NOT NULL DEFAULT 'Pending',
                "provider_txn_id" character varying(100) NOT NULL,
                "idempotency_ref" character varying(100) NOT NULL,
                "initiated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "confirmed_at" TIMESTAMP,
                "advertisement_id" integer NOT NULL,
                CONSTRAINT "UQ_42a00563c1862cbfc351e2761e8" UNIQUE ("provider_txn_id"),
                CONSTRAINT "UQ_a0ca725232cc306efdb27a9647f" UNIQUE ("idempotency_ref"),
                CONSTRAINT "PK_d54d81f1a64c554e72da2af8b20" PRIMARY KEY ("payment_id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_42a00563c1862cbfc351e2761e" ON "advertising_payment" ("provider_txn_id")
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_a0ca725232cc306efdb27a9647" ON "advertising_payment" ("idempotency_ref")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_512e10b706bcfdfd874ef02a11" ON "advertising_payment" ("payment_status")
        `);
        await queryRunner.query(`
            CREATE TABLE "advertising_revenue_record" (
                "revenue_id" SERIAL NOT NULL,
                "amount" numeric(10, 2) NOT NULL,
                "payment_ref" character varying(100) NOT NULL,
                "period_start" date NOT NULL,
                "period_end" date NOT NULL,
                "recorded_at" TIMESTAMP NOT NULL DEFAULT now(),
                "ad_id" integer NOT NULL,
                CONSTRAINT "UQ_473661260f44f7ec00e50975910" UNIQUE ("payment_ref"),
                CONSTRAINT "PK_c234e28a6efea521f131f34ae60" PRIMARY KEY ("revenue_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "revoked_token" (
                "revoked_token_id" SERIAL NOT NULL,
                "token_hash" character varying(64) NOT NULL,
                "expires_at" TIMESTAMP NOT NULL,
                "revoked_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_c375022691d7a4ae4ad3ad79fd1" UNIQUE ("token_hash"),
                CONSTRAINT "PK_822806e38f9fc357d924476f6eb" PRIMARY KEY ("revoked_token_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "merchants" (
                "merchant_id" SERIAL NOT NULL,
                "business_name" character varying(150) NOT NULL,
                "business_category" character varying(100) NOT NULL,
                "contact_person" character varying(100) NOT NULL,
                "contact_phone" character varying(15) NOT NULL,
                "trade_license_ref" character varying,
                "status" character varying NOT NULL DEFAULT 'pending',
                "review_reason" text,
                "reviewed_at" TIMESTAMP,
                "pickup_address" character varying(255),
                "pickup_instructions" text,
                "user_id" integer NOT NULL,
                "reviewed_by_admin_id" integer,
                CONSTRAINT "REL_698f612a3134c503f711479a4e" UNIQUE ("user_id"),
                CONSTRAINT "PK_829e43b4ae5e536cd560a83f0dc" PRIMARY KEY ("merchant_id")
            )
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."product_bundle_bundle_status_enum" AS ENUM('ACTIVE', 'INACTIVE')
        `);
        await queryRunner.query(`
            CREATE TABLE "product_bundle" (
                "bundle_id" SERIAL NOT NULL,
                "bundle_name" character varying(150) NOT NULL,
                "bundle_price" numeric(10, 2) NOT NULL,
                "bundle_status" "public"."product_bundle_bundle_status_enum" NOT NULL DEFAULT 'ACTIVE',
                "merchant_id" integer NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_b0d6a98132b908396c87bb7274c" PRIMARY KEY ("bundle_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_41290b370d1d341ae73f022e7a" ON "product_bundle" ("bundle_status")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_5a2596649b16f4e95ce50ab78b" ON "product_bundle" ("merchant_id")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."product_listing_listing_status_enum" AS ENUM('ACTIVE', 'REMOVED', 'SUSPENDED')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."product_listing_moderation_status_enum" AS ENUM('PENDING', 'APPROVED', 'REJECTED')
        `);
        await queryRunner.query(`
            CREATE TABLE "product_listing" (
                "listing_id" SERIAL NOT NULL,
                "product_name" character varying(150) NOT NULL,
                "category" character varying(100) NOT NULL,
                "description" text,
                "quantity_available" numeric(10, 2) NOT NULL,
                "unit" character varying(30) NOT NULL,
                "product_photo_url" text,
                "expiry_date" date NOT NULL,
                "expiry_photo_url" text NOT NULL,
                "merchant_original_price" numeric(10, 2),
                "system_price" numeric(10, 2),
                "listing_status" "public"."product_listing_listing_status_enum" NOT NULL DEFAULT 'ACTIVE',
                "moderation_status" "public"."product_listing_moderation_status_enum" NOT NULL DEFAULT 'PENDING',
                "review_reason" text,
                "reviewed_at" TIMESTAMP,
                "merchant_id" integer NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "reviewed_by_admin_id" integer,
                CONSTRAINT "PK_c63d3c151beb60d89b7869dce5d" PRIMARY KEY ("listing_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_1627d61bb6cef2b8f85565282e" ON "product_listing" ("moderation_status")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_578ebf61bc6bf261938ffa0ac6" ON "product_listing" ("expiry_date")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_a33734a397000f8873542dc1e3" ON "product_listing" ("listing_status")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_ed2bb0798f859ccfc3f598522c" ON "product_listing" ("merchant_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "bundle_item" (
                "bundle_id" integer NOT NULL,
                "listing_id" integer NOT NULL,
                "quantity" numeric(10, 2) NOT NULL,
                CONSTRAINT "PK_fbb479a05d935bdd5e2b699cec6" PRIMARY KEY ("bundle_id", "listing_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "complaints" (
                "complaint_id" SERIAL NOT NULL,
                "category" character varying(50) NOT NULL,
                "subject" character varying(200) NOT NULL,
                "description" text NOT NULL,
                "evidence_url" text,
                "related_entity_type" character varying(30),
                "related_entity_id" integer,
                "status" character varying(30) NOT NULL DEFAULT 'SUBMITTED',
                "resolution_notes" text,
                "assigned_at" TIMESTAMP,
                "resolved_at" TIMESTAMP,
                "closed_at" TIMESTAMP,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "submitted_by_user_id" integer,
                "submitted_by_merchant_id" integer,
                "assigned_admin_id" integer,
                CONSTRAINT "PK_54a4ae55447dd6c4bfbc0a3a462" PRIMARY KEY ("complaint_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_bb90e164757c6fa433e9e38198" ON "complaints" ("submitted_by_merchant_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_67b7dd89d2c7022fcf14267322" ON "complaints" ("submitted_by_user_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "complaint_history" (
                "history_id" SERIAL NOT NULL,
                "action" character varying(50) NOT NULL,
                "previous_status" character varying(30),
                "new_status" character varying(30),
                "notes" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "complaint_id" integer NOT NULL,
                "admin_id" integer,
                CONSTRAINT "PK_2d4bb5a822192e1817212424ec0" PRIMARY KEY ("history_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "donation" (
                "donation_id" SERIAL NOT NULL,
                "quantity" numeric(10, 2) NOT NULL,
                "donation_status" character varying(20) NOT NULL DEFAULT 'pending',
                "rejection_reason" character varying(255),
                "allocated_at" TIMESTAMP,
                "user_id" integer,
                "merchant_id" integer,
                "listing_id" integer,
                "zone_id" integer,
                "allocated_org_id" integer,
                CONSTRAINT "PK_d4f5094f98dbbaf7ad5aea14aad" PRIMARY KEY ("donation_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_2c98a0ad50b9ad8ec5e5ae18bb" ON "donation" ("merchant_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_304b37eff92ba3db7b01cff034" ON "donation" ("user_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "expiry_removal_record" (
                "removal_id" SERIAL NOT NULL,
                "recorded_expiry_date" date NOT NULL,
                "threshold_days" integer NOT NULL,
                "removal_timestamp" TIMESTAMP NOT NULL DEFAULT now(),
                "listing_id" integer NOT NULL,
                CONSTRAINT "REL_d92f39a3aaacdba21723f586f6" UNIQUE ("listing_id"),
                CONSTRAINT "PK_cdcce0523b32e4ff8322e6da262" PRIMARY KEY ("removal_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "expiry_setting" (
                "setting_id" integer NOT NULL,
                "threshold_days" integer NOT NULL DEFAULT '7',
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_213188250913cfe9f7201840954" PRIMARY KEY ("setting_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "inventory_adjustments" (
                "id" SERIAL NOT NULL,
                "listing_id" integer NOT NULL,
                "merchant_id" integer NOT NULL,
                "quantityChange" numeric(10, 2) NOT NULL,
                "reason" character varying(30) NOT NULL,
                "note" character varying(500),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_67a6cd67ec23f212ac3d124325e" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_750547f2162ecb800652ca2335" ON "inventory_adjustments" ("listing_id", "created_at")
        `);
        await queryRunner.query(`
            CREATE TABLE "merchant_zone" (
                "merchant_id" integer NOT NULL,
                "zone_id" integer NOT NULL,
                CONSTRAINT "PK_da04f8b55e8253f901c96fa67a1" PRIMARY KEY ("merchant_id", "zone_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "merchant_document" (
                "document_id" SERIAL NOT NULL,
                "merchant_id" integer NOT NULL,
                "document_type" character varying(50) NOT NULL,
                "document_url" character varying(500) NOT NULL,
                "submitted_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_3debf61ac6802dbff76f8988b4e" PRIMARY KEY ("document_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_95c2c006e55619447622e9850e" ON "merchant_document" ("merchant_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "notifications" (
                "notification_id" SERIAL NOT NULL,
                "type" character varying(50) NOT NULL,
                "message" text NOT NULL,
                "is_read" boolean NOT NULL DEFAULT false,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "related_order_id" integer,
                "merchant_id" integer,
                "admin_id" integer,
                "title" character varying(150),
                "user_id" integer,
                "listing_id" integer,
                CONSTRAINT "PK_eaedfe19f0f765d26afafa85956" PRIMARY KEY ("notification_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_bc9b909dcfd2c2b41ac18798cd" ON "notifications" ("merchant_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_878bb33e31b14ce6029e7683b9" ON "notifications" ("admin_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_9a8a82462cab47c73d25f49261" ON "notifications" ("user_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "Order" (
                "order_id" SERIAL NOT NULL,
                "order_status" character varying(50) NOT NULL DEFAULT 'Pending Payment',
                "pickup_code" character varying(50),
                "pickup_time" TIMESTAMP,
                "reservation_expires_at" TIMESTAMP,
                "fulfillment_type" character varying(20) NOT NULL DEFAULT 'pickup',
                "merchant_handover_at" TIMESTAMP,
                "no_show_at" TIMESTAMP,
                "total_amount" numeric(12, 2) NOT NULL,
                "order_created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "user_id" integer NOT NULL,
                "zone_id" integer NOT NULL,
                CONSTRAINT "PK_9f34c73293ac98f27b3f43187b4" PRIMARY KEY ("order_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_ab6609e21420eaebf35f52227f" ON "Order" ("order_status")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_8a7c8fd5a1a997d18774b7f2b2" ON "Order" ("user_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "Order_Item" (
                "item_id" SERIAL NOT NULL,
                "quantity" integer NOT NULL,
                "unit_price" numeric(12, 2) NOT NULL,
                "order_id" integer NOT NULL,
                "listing_id" integer,
                "bundle_id" integer,
                CONSTRAINT "PK_811909c8b6bb861a2413e4e238c" PRIMARY KEY ("item_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_0dee34df1b9ecba6d3008526d6" ON "Order_Item" ("order_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "Payment" (
                "payment_id" SERIAL NOT NULL,
                "amount" numeric(12, 2) NOT NULL,
                "payment_method" character varying(30) NOT NULL,
                "payment_status" character varying(30) NOT NULL DEFAULT 'Pending',
                "provider_txn_id" character varying(100) NOT NULL,
                "idempotency_ref" character varying(100) NOT NULL,
                "initiated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "confirmed_at" TIMESTAMP,
                "order_id" integer NOT NULL,
                CONSTRAINT "UQ_0f96e4f493a4a845c2b704f6800" UNIQUE ("provider_txn_id"),
                CONSTRAINT "UQ_89b82bb51a208a74319186e9862" UNIQUE ("idempotency_ref"),
                CONSTRAINT "PK_4b14576bf7fc71e90109a7715b7" PRIMARY KEY ("payment_id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_0f96e4f493a4a845c2b704f680" ON "Payment" ("provider_txn_id")
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_89b82bb51a208a74319186e986" ON "Payment" ("idempotency_ref")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_32cce786ef8a94708dbeecbcda" ON "Payment" ("payment_status")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_4a378522a08d2482d28a20efa1" ON "Payment" ("order_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "discount_rule" (
                "rule_id" SERIAL NOT NULL,
                "category" character varying(100),
                "discount_percent" numeric(5, 2) NOT NULL,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_by_admin_id" integer,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_dec3c30654021af293df0161b5c" PRIMARY KEY ("rule_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "market_price_reference" (
                "reference_id" SERIAL NOT NULL,
                "category" character varying(100) NOT NULL,
                "product_name" character varying(150),
                "unit" character varying(30) NOT NULL,
                "market_price" numeric(10, 2) NOT NULL,
                "is_active" boolean NOT NULL DEFAULT true,
                "updated_by_admin_id" integer,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_44ad382c00768578e6281023204" PRIMARY KEY ("reference_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "pricing_calculation" (
                "calculation_id" SERIAL NOT NULL,
                "listing_id" integer,
                "bundle_id" integer,
                "reference_source" character varying(30) NOT NULL,
                "reference_id" integer,
                "reference_price" numeric(10, 2) NOT NULL,
                "discount_rule_id" integer,
                "discount_percent" numeric(5, 2) NOT NULL,
                "calculated_price" numeric(10, 2) NOT NULL,
                "calculated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_8cfb80aff17808c8d96aeaf4519" PRIMARY KEY ("calculation_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_94ee25e23b634e38a66d3f827c" ON "pricing_calculation" ("bundle_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_1e5e8eb1397432bb8b39d8c5b1" ON "pricing_calculation" ("listing_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "Purchase_Limit_Tracking" (
                "limit_id" SERIAL NOT NULL,
                "period_type" character varying(50) NOT NULL,
                "purchase_count" integer NOT NULL,
                "period_start" TIMESTAMP NOT NULL,
                "period_end" TIMESTAMP NOT NULL,
                "user_id" integer NOT NULL,
                "listing_id" integer NOT NULL,
                CONSTRAINT "PK_c59d3c51c48de3a7f1567875690" PRIMARY KEY ("limit_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_010a64ce8d43b3a3a4cc4e978e" ON "Purchase_Limit_Tracking" ("user_id", "listing_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "Purchase_Limit" (
                "purchase_limit_id" SERIAL NOT NULL,
                "listing_id" integer NOT NULL,
                "max_quantity" integer NOT NULL,
                "period_type" character varying(50) NOT NULL DEFAULT 'daily',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_3a4ce6ae3615a1e7b7f496a8788" UNIQUE ("listing_id"),
                CONSTRAINT "PK_fb7192c3daaad2386878eb09665" PRIMARY KEY ("purchase_limit_id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "Refund" (
                "refund_id" SERIAL NOT NULL,
                "order_id" integer NOT NULL,
                "user_id" integer NOT NULL,
                "reason" character varying(500) NOT NULL,
                "refund_amount" numeric(12, 2) NOT NULL,
                "refund_status" character varying(50) NOT NULL DEFAULT 'Pending',
                "admin_note" character varying(500),
                "requested_at" TIMESTAMP NOT NULL DEFAULT now(),
                "processed_at" TIMESTAMP,
                CONSTRAINT "PK_4bb9e0e4319ff4b2eeee4524884" PRIMARY KEY ("refund_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_9f27d7453e2da1dc7f0987c485" ON "Refund" ("user_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_450d36799daaa19d747f893a89" ON "Refund" ("order_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "listing_zone" (
                "listing_id" integer NOT NULL,
                "zone_id" integer NOT NULL,
                CONSTRAINT "PK_aa4ad9cc6e374fa73a61be9bb47" PRIMARY KEY ("listing_id", "zone_id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_2cddaa731445ea0e1202a11ab6" ON "listing_zone" ("listing_id")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_6aed2062273d4e2960200e794d" ON "listing_zone" ("zone_id")
        `);
        await queryRunner.query(`
            ALTER TABLE "EKYC_Verification"
            ADD CONSTRAINT "FK_811d3bac9c0c958e4eea38a8977" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "FK_e592eef57e844d7ddd6278c5d86" FOREIGN KEY ("selected_zone_id") REFERENCES "service_zone"("zone_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "service_zone"
            ADD CONSTRAINT "FK_487276f65e4986eb712b7566fd7" FOREIGN KEY ("created_by_admin_id") REFERENCES "administrator"("admin_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "organization"
            ADD CONSTRAINT "FK_b93269ca4d9016837d22ab6e1e0" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "organization"
            ADD CONSTRAINT "FK_255270382afc4df1c2b0c977d55" FOREIGN KEY ("verified_by_admin_id") REFERENCES "administrator"("admin_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement_review"
            ADD CONSTRAINT "FK_aacc5759b41c147c2b6bade7017" FOREIGN KEY ("ad_id") REFERENCES "advertisement"("ad_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement_review"
            ADD CONSTRAINT "FK_8d08e3fecb1d2ac2759ff9e002e" FOREIGN KEY ("admin_id") REFERENCES "administrator"("admin_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement"
            ADD CONSTRAINT "FK_c48e2b5b1b19d32da2cff231e05" FOREIGN KEY ("org_id") REFERENCES "organization"("org_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement"
            ADD CONSTRAINT "FK_0baf6a17ff4c4e4ebe10aa857e5" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "administrator"("admin_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertising_payment"
            ADD CONSTRAINT "FK_55df72bb9b378e9587ac4437228" FOREIGN KEY ("advertisement_id") REFERENCES "advertisement"("ad_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "advertising_revenue_record"
            ADD CONSTRAINT "FK_a49d6c2ad8e6537c46811acd52e" FOREIGN KEY ("ad_id") REFERENCES "advertisement"("ad_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD CONSTRAINT "FK_698f612a3134c503f711479a4e5" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants"
            ADD CONSTRAINT "FK_722222d3236d104853241d46ae8" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "administrator"("admin_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "product_bundle"
            ADD CONSTRAINT "FK_5a2596649b16f4e95ce50ab78bc" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "product_listing"
            ADD CONSTRAINT "FK_cb79529714e7ebc01569676b6e1" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "administrator"("admin_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "product_listing"
            ADD CONSTRAINT "FK_ed2bb0798f859ccfc3f598522cd" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "bundle_item"
            ADD CONSTRAINT "FK_9744b6836f52fe181d2a7e05219" FOREIGN KEY ("bundle_id") REFERENCES "product_bundle"("bundle_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "bundle_item"
            ADD CONSTRAINT "FK_2c081c6604368155737e55504c6" FOREIGN KEY ("listing_id") REFERENCES "product_listing"("listing_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints"
            ADD CONSTRAINT "FK_67b7dd89d2c7022fcf142673224" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("user_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints"
            ADD CONSTRAINT "FK_bb90e164757c6fa433e9e381980" FOREIGN KEY ("submitted_by_merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints"
            ADD CONSTRAINT "FK_8c5f4c5161e00432c2dbca071eb" FOREIGN KEY ("assigned_admin_id") REFERENCES "administrator"("admin_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "complaint_history"
            ADD CONSTRAINT "FK_5f77441f9e32561577a16c50b66" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("complaint_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "complaint_history"
            ADD CONSTRAINT "FK_898aa097b7e221377624eeddc04" FOREIGN KEY ("admin_id") REFERENCES "administrator"("admin_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "donation"
            ADD CONSTRAINT "FK_304b37eff92ba3db7b01cff0348" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "donation"
            ADD CONSTRAINT "FK_2c98a0ad50b9ad8ec5e5ae18bb6" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "donation"
            ADD CONSTRAINT "FK_b27972d12816fa554f36a00fc45" FOREIGN KEY ("listing_id") REFERENCES "product_listing"("listing_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "donation"
            ADD CONSTRAINT "FK_c7552baff01b5fdfd26a78fb44b" FOREIGN KEY ("zone_id") REFERENCES "service_zone"("zone_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "donation"
            ADD CONSTRAINT "FK_7c0b7274bc18b0f5e76a668f260" FOREIGN KEY ("allocated_org_id") REFERENCES "organization"("org_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "expiry_removal_record"
            ADD CONSTRAINT "FK_d92f39a3aaacdba21723f586f62" FOREIGN KEY ("listing_id") REFERENCES "product_listing"("listing_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_zone"
            ADD CONSTRAINT "FK_f9d1f8f65ba96a71022e0341b78" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_zone"
            ADD CONSTRAINT "FK_fe8d9ca28dbcaba61a3d1a356d6" FOREIGN KEY ("zone_id") REFERENCES "service_zone"("zone_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_document"
            ADD CONSTRAINT "FK_95c2c006e55619447622e9850e8" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("merchant_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "notifications"
            ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "notifications"
            ADD CONSTRAINT "FK_d511c9ab435ecb93991d8a27a2f" FOREIGN KEY ("listing_id") REFERENCES "product_listing"("listing_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "Order_Item"
            ADD CONSTRAINT "FK_0dee34df1b9ecba6d3008526d6f" FOREIGN KEY ("order_id") REFERENCES "Order"("order_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "Payment"
            ADD CONSTRAINT "FK_4a378522a08d2482d28a20efa17" FOREIGN KEY ("order_id") REFERENCES "Order"("order_id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "Refund"
            ADD CONSTRAINT "FK_450d36799daaa19d747f893a891" FOREIGN KEY ("order_id") REFERENCES "Order"("order_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "listing_zone"
            ADD CONSTRAINT "FK_2cddaa731445ea0e1202a11ab69" FOREIGN KEY ("listing_id") REFERENCES "product_listing"("listing_id") ON DELETE CASCADE ON UPDATE CASCADE
        `);
        await queryRunner.query(`
            ALTER TABLE "listing_zone"
            ADD CONSTRAINT "FK_6aed2062273d4e2960200e794d6" FOREIGN KEY ("zone_id") REFERENCES "service_zone"("zone_id") ON DELETE CASCADE ON UPDATE CASCADE
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "listing_zone" DROP CONSTRAINT "FK_6aed2062273d4e2960200e794d6"
        `);
        await queryRunner.query(`
            ALTER TABLE "listing_zone" DROP CONSTRAINT "FK_2cddaa731445ea0e1202a11ab69"
        `);
        await queryRunner.query(`
            ALTER TABLE "Refund" DROP CONSTRAINT "FK_450d36799daaa19d747f893a891"
        `);
        await queryRunner.query(`
            ALTER TABLE "Payment" DROP CONSTRAINT "FK_4a378522a08d2482d28a20efa17"
        `);
        await queryRunner.query(`
            ALTER TABLE "Order_Item" DROP CONSTRAINT "FK_0dee34df1b9ecba6d3008526d6f"
        `);
        await queryRunner.query(`
            ALTER TABLE "notifications" DROP CONSTRAINT "FK_d511c9ab435ecb93991d8a27a2f"
        `);
        await queryRunner.query(`
            ALTER TABLE "notifications" DROP CONSTRAINT "FK_9a8a82462cab47c73d25f49261f"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_document" DROP CONSTRAINT "FK_95c2c006e55619447622e9850e8"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_zone" DROP CONSTRAINT "FK_fe8d9ca28dbcaba61a3d1a356d6"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchant_zone" DROP CONSTRAINT "FK_f9d1f8f65ba96a71022e0341b78"
        `);
        await queryRunner.query(`
            ALTER TABLE "expiry_removal_record" DROP CONSTRAINT "FK_d92f39a3aaacdba21723f586f62"
        `);
        await queryRunner.query(`
            ALTER TABLE "donation" DROP CONSTRAINT "FK_7c0b7274bc18b0f5e76a668f260"
        `);
        await queryRunner.query(`
            ALTER TABLE "donation" DROP CONSTRAINT "FK_c7552baff01b5fdfd26a78fb44b"
        `);
        await queryRunner.query(`
            ALTER TABLE "donation" DROP CONSTRAINT "FK_b27972d12816fa554f36a00fc45"
        `);
        await queryRunner.query(`
            ALTER TABLE "donation" DROP CONSTRAINT "FK_2c98a0ad50b9ad8ec5e5ae18bb6"
        `);
        await queryRunner.query(`
            ALTER TABLE "donation" DROP CONSTRAINT "FK_304b37eff92ba3db7b01cff0348"
        `);
        await queryRunner.query(`
            ALTER TABLE "complaint_history" DROP CONSTRAINT "FK_898aa097b7e221377624eeddc04"
        `);
        await queryRunner.query(`
            ALTER TABLE "complaint_history" DROP CONSTRAINT "FK_5f77441f9e32561577a16c50b66"
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints" DROP CONSTRAINT "FK_8c5f4c5161e00432c2dbca071eb"
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints" DROP CONSTRAINT "FK_bb90e164757c6fa433e9e381980"
        `);
        await queryRunner.query(`
            ALTER TABLE "complaints" DROP CONSTRAINT "FK_67b7dd89d2c7022fcf142673224"
        `);
        await queryRunner.query(`
            ALTER TABLE "bundle_item" DROP CONSTRAINT "FK_2c081c6604368155737e55504c6"
        `);
        await queryRunner.query(`
            ALTER TABLE "bundle_item" DROP CONSTRAINT "FK_9744b6836f52fe181d2a7e05219"
        `);
        await queryRunner.query(`
            ALTER TABLE "product_listing" DROP CONSTRAINT "FK_ed2bb0798f859ccfc3f598522cd"
        `);
        await queryRunner.query(`
            ALTER TABLE "product_listing" DROP CONSTRAINT "FK_cb79529714e7ebc01569676b6e1"
        `);
        await queryRunner.query(`
            ALTER TABLE "product_bundle" DROP CONSTRAINT "FK_5a2596649b16f4e95ce50ab78bc"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP CONSTRAINT "FK_722222d3236d104853241d46ae8"
        `);
        await queryRunner.query(`
            ALTER TABLE "merchants" DROP CONSTRAINT "FK_698f612a3134c503f711479a4e5"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertising_revenue_record" DROP CONSTRAINT "FK_a49d6c2ad8e6537c46811acd52e"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertising_payment" DROP CONSTRAINT "FK_55df72bb9b378e9587ac4437228"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement" DROP CONSTRAINT "FK_0baf6a17ff4c4e4ebe10aa857e5"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement" DROP CONSTRAINT "FK_c48e2b5b1b19d32da2cff231e05"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement_review" DROP CONSTRAINT "FK_8d08e3fecb1d2ac2759ff9e002e"
        `);
        await queryRunner.query(`
            ALTER TABLE "advertisement_review" DROP CONSTRAINT "FK_aacc5759b41c147c2b6bade7017"
        `);
        await queryRunner.query(`
            ALTER TABLE "organization" DROP CONSTRAINT "FK_255270382afc4df1c2b0c977d55"
        `);
        await queryRunner.query(`
            ALTER TABLE "organization" DROP CONSTRAINT "FK_b93269ca4d9016837d22ab6e1e0"
        `);
        await queryRunner.query(`
            ALTER TABLE "service_zone" DROP CONSTRAINT "FK_487276f65e4986eb712b7566fd7"
        `);
        await queryRunner.query(`
            ALTER TABLE "users" DROP CONSTRAINT "FK_e592eef57e844d7ddd6278c5d86"
        `);
        await queryRunner.query(`
            ALTER TABLE "EKYC_Verification" DROP CONSTRAINT "FK_811d3bac9c0c958e4eea38a8977"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_6aed2062273d4e2960200e794d"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_2cddaa731445ea0e1202a11ab6"
        `);
        await queryRunner.query(`
            DROP TABLE "listing_zone"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_450d36799daaa19d747f893a89"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_9f27d7453e2da1dc7f0987c485"
        `);
        await queryRunner.query(`
            DROP TABLE "Refund"
        `);
        await queryRunner.query(`
            DROP TABLE "Purchase_Limit"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_010a64ce8d43b3a3a4cc4e978e"
        `);
        await queryRunner.query(`
            DROP TABLE "Purchase_Limit_Tracking"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_1e5e8eb1397432bb8b39d8c5b1"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_94ee25e23b634e38a66d3f827c"
        `);
        await queryRunner.query(`
            DROP TABLE "pricing_calculation"
        `);
        await queryRunner.query(`
            DROP TABLE "market_price_reference"
        `);
        await queryRunner.query(`
            DROP TABLE "discount_rule"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_4a378522a08d2482d28a20efa1"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_32cce786ef8a94708dbeecbcda"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_89b82bb51a208a74319186e986"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_0f96e4f493a4a845c2b704f680"
        `);
        await queryRunner.query(`
            DROP TABLE "Payment"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_0dee34df1b9ecba6d3008526d6"
        `);
        await queryRunner.query(`
            DROP TABLE "Order_Item"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_8a7c8fd5a1a997d18774b7f2b2"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_ab6609e21420eaebf35f52227f"
        `);
        await queryRunner.query(`
            DROP TABLE "Order"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_9a8a82462cab47c73d25f49261"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_878bb33e31b14ce6029e7683b9"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_bc9b909dcfd2c2b41ac18798cd"
        `);
        await queryRunner.query(`
            DROP TABLE "notifications"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_95c2c006e55619447622e9850e"
        `);
        await queryRunner.query(`
            DROP TABLE "merchant_document"
        `);
        await queryRunner.query(`
            DROP TABLE "merchant_zone"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_750547f2162ecb800652ca2335"
        `);
        await queryRunner.query(`
            DROP TABLE "inventory_adjustments"
        `);
        await queryRunner.query(`
            DROP TABLE "expiry_setting"
        `);
        await queryRunner.query(`
            DROP TABLE "expiry_removal_record"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_304b37eff92ba3db7b01cff034"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_2c98a0ad50b9ad8ec5e5ae18bb"
        `);
        await queryRunner.query(`
            DROP TABLE "donation"
        `);
        await queryRunner.query(`
            DROP TABLE "complaint_history"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_67b7dd89d2c7022fcf14267322"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_bb90e164757c6fa433e9e38198"
        `);
        await queryRunner.query(`
            DROP TABLE "complaints"
        `);
        await queryRunner.query(`
            DROP TABLE "bundle_item"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_ed2bb0798f859ccfc3f598522c"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_a33734a397000f8873542dc1e3"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_578ebf61bc6bf261938ffa0ac6"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_1627d61bb6cef2b8f85565282e"
        `);
        await queryRunner.query(`
            DROP TABLE "product_listing"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."product_listing_moderation_status_enum"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."product_listing_listing_status_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_5a2596649b16f4e95ce50ab78b"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_41290b370d1d341ae73f022e7a"
        `);
        await queryRunner.query(`
            DROP TABLE "product_bundle"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."product_bundle_bundle_status_enum"
        `);
        await queryRunner.query(`
            DROP TABLE "merchants"
        `);
        await queryRunner.query(`
            DROP TABLE "revoked_token"
        `);
        await queryRunner.query(`
            DROP TABLE "advertising_revenue_record"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_512e10b706bcfdfd874ef02a11"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_a0ca725232cc306efdb27a9647"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_42a00563c1862cbfc351e2761e"
        `);
        await queryRunner.query(`
            DROP TABLE "advertising_payment"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_c48e2b5b1b19d32da2cff231e0"
        `);
        await queryRunner.query(`
            DROP TABLE "advertisement"
        `);
        await queryRunner.query(`
            DROP TABLE "advertisement_review"
        `);
        await queryRunner.query(`
            DROP TABLE "administrator"
        `);
        await queryRunner.query(`
            DROP TABLE "organization"
        `);
        await queryRunner.query(`
            DROP TABLE "service_zone"
        `);
        await queryRunner.query(`
            DROP TABLE "users"
        `);
        await queryRunner.query(`
            DROP TABLE "EKYC_Verification"
        `);
    }

}
