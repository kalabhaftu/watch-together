CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_upload_id" uuid NOT NULL,
	"file_name" varchar(180) NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"storage_key" varchar(160) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_file_name_not_blank_check" CHECK (length(trim("media_assets"."file_name")) > 0),
	CONSTRAINT "media_assets_file_size_range_check" CHECK ("media_assets"."file_size_bytes" BETWEEN 1 AND 2147483648),
	CONSTRAINT "media_assets_sha256_format_check" CHECK ("media_assets"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "media_upload_parts" (
	"upload_session_id" uuid NOT NULL,
	"part_number" integer NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_upload_parts_upload_session_id_part_number_pk" PRIMARY KEY("upload_session_id","part_number"),
	CONSTRAINT "media_upload_parts_part_number_range_check" CHECK ("media_upload_parts"."part_number" BETWEEN 0 AND 511),
	CONSTRAINT "media_upload_parts_size_range_check" CHECK ("media_upload_parts"."size_bytes" BETWEEN 1 AND 4194304),
	CONSTRAINT "media_upload_parts_sha256_format_check" CHECK ("media_upload_parts"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "media_upload_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_upload_id" uuid NOT NULL,
	"file_name" varchar(180) NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"part_size_bytes" integer NOT NULL,
	"part_count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_upload_sessions_file_name_not_blank_check" CHECK (length(trim("media_upload_sessions"."file_name")) > 0),
	CONSTRAINT "media_upload_sessions_file_size_range_check" CHECK ("media_upload_sessions"."file_size_bytes" BETWEEN 1 AND 2147483648),
	CONSTRAINT "media_upload_sessions_part_size_fixed_check" CHECK ("media_upload_sessions"."part_size_bytes" = 4194304),
	CONSTRAINT "media_upload_sessions_part_count_range_check" CHECK ("media_upload_sessions"."part_count" BETWEEN 1 AND 512),
	CONSTRAINT "media_upload_sessions_part_count_matches_size_check" CHECK ("media_upload_sessions"."part_count" = ceil("media_upload_sessions"."file_size_bytes"::numeric / "media_upload_sessions"."part_size_bytes"))
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_upload_parts" ADD CONSTRAINT "media_upload_parts_upload_session_id_media_upload_sessions_id_fk" FOREIGN KEY ("upload_session_id") REFERENCES "public"."media_upload_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_upload_sessions" ADD CONSTRAINT "media_upload_sessions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_owner_created_idx" ON "media_assets" USING btree ("owner_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_assets_owner_client_upload_unique" ON "media_assets" USING btree ("owner_id","client_upload_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_assets_storage_key_unique" ON "media_assets" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "media_upload_sessions_owner_client_upload_unique" ON "media_upload_sessions" USING btree ("owner_id","client_upload_id");--> statement-breakpoint
CREATE INDEX "media_upload_sessions_owner_expiry_idx" ON "media_upload_sessions" USING btree ("owner_id","expires_at");--> statement-breakpoint
CREATE INDEX "media_upload_sessions_expiry_idx" ON "media_upload_sessions" USING btree ("expires_at");
