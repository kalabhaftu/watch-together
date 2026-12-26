CREATE TABLE "admin_media_storage_limit_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"previous_limit_bytes" bigint,
	"limit_bytes" bigint,
	"reason" varchar(500) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_media_storage_limit_audit_revision_range" CHECK ("admin_media_storage_limit_audit"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "admin_media_storage_policy" (
	"id" integer PRIMARY KEY NOT NULL,
	"limit_bytes" bigint,
	"revision" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_media_storage_policy_singleton" CHECK ("admin_media_storage_policy"."id" = 1),
	CONSTRAINT "admin_media_storage_policy_limit_range" CHECK ("admin_media_storage_policy"."limit_bytes" IS NULL OR "admin_media_storage_policy"."limit_bytes" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "admin_media_storage_policy_revision_range" CHECK ("admin_media_storage_policy"."revision" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "admin_media_storage_limit_audit_revision_unique" ON "admin_media_storage_limit_audit" USING btree ("revision");