CREATE TABLE "media_asset_metadata" (
	"asset_id" uuid PRIMARY KEY NOT NULL,
	"duration_ms" bigint NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"video_codec" varchar(64) NOT NULL,
	"audio_codec" varchar(64),
	"video_bitrate_bps" bigint,
	"audio_bitrate_bps" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_asset_metadata_duration_range_check" CHECK ("media_asset_metadata"."duration_ms" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "media_asset_metadata_dimensions_range_check" CHECK ("media_asset_metadata"."width" BETWEEN 1 AND 16384 AND "media_asset_metadata"."height" BETWEEN 1 AND 16384),
	CONSTRAINT "media_asset_metadata_video_codec_safe_check" CHECK ("media_asset_metadata"."video_codec" ~ '^[A-Za-z0-9_.+-]{1,64}$'),
	CONSTRAINT "media_asset_metadata_audio_codec_safe_check" CHECK ("media_asset_metadata"."audio_codec" IS NULL OR "media_asset_metadata"."audio_codec" ~ '^[A-Za-z0-9_.+-]{1,64}$'),
	CONSTRAINT "media_asset_metadata_video_bitrate_range_check" CHECK ("media_asset_metadata"."video_bitrate_bps" IS NULL OR "media_asset_metadata"."video_bitrate_bps" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "media_asset_metadata_audio_bitrate_range_check" CHECK ("media_asset_metadata"."audio_bitrate_bps" IS NULL OR "media_asset_metadata"."audio_bitrate_bps" BETWEEN 1 AND 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "media_processing_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"state" varchar(24) DEFAULT 'waiting_capacity' NOT NULL,
	"stage" varchar(24) DEFAULT 'capacity' NOT NULL,
	"progress_percent" integer,
	"active_attempt_id" uuid,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"dispatch_attempt_count" integer DEFAULT 0 NOT NULL,
	"next_dispatch_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dispatched_at" timestamp with time zone,
	"cancel_requested_at" timestamp with time zone,
	"error_code" varchar(48),
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_processing_jobs_state_check" CHECK ("media_processing_jobs"."state" IN ('waiting_capacity', 'queued', 'probing', 'ready', 'failed', 'cancel_requested', 'canceled')),
	CONSTRAINT "media_processing_jobs_stage_check" CHECK ("media_processing_jobs"."stage" IN ('capacity', 'dispatch', 'probe', 'transcode', 'thumbnail', 'finalize', 'complete')),
	CONSTRAINT "media_processing_jobs_progress_range_check" CHECK ("media_processing_jobs"."progress_percent" IS NULL OR "media_processing_jobs"."progress_percent" BETWEEN 0 AND 100),
	CONSTRAINT "media_processing_jobs_attempt_count_range_check" CHECK ("media_processing_jobs"."attempt_count" BETWEEN 0 AND 100000),
	CONSTRAINT "media_processing_jobs_dispatch_attempt_count_range_check" CHECK ("media_processing_jobs"."dispatch_attempt_count" BETWEEN 0 AND 100000),
	CONSTRAINT "media_processing_jobs_error_code_valid_check" CHECK ("media_processing_jobs"."error_code" IS NULL OR "media_processing_jobs"."error_code" IN ('probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'worker_error'))
);
--> statement-breakpoint
ALTER TABLE "media_asset_metadata" ADD CONSTRAINT "media_asset_metadata_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "media_assets_owner_id_id_unique" ON "media_assets" USING btree ("owner_id","id");--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_owner_asset_fk" FOREIGN KEY ("owner_id","asset_id") REFERENCES "public"."media_assets"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "media_processing_jobs_asset_unique" ON "media_processing_jobs" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "media_processing_jobs_dispatch_order_idx" ON "media_processing_jobs" USING btree ("next_dispatch_at","created_at","id") WHERE "media_processing_jobs"."state" IN ('waiting_capacity', 'queued');--> statement-breakpoint
CREATE INDEX "media_processing_jobs_owner_state_idx" ON "media_processing_jobs" USING btree ("owner_id","state","created_at");--> statement-breakpoint
INSERT INTO "media_processing_jobs" ("owner_id", "asset_id")
SELECT "media_assets"."owner_id", "media_assets"."id"
FROM "media_assets"
INNER JOIN "users" ON "users"."id" = "media_assets"."owner_id"
WHERE "users"."deleted_at" IS NULL;
