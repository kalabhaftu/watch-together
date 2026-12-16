CREATE TABLE "media_asset_renditions" (
	"owner_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"profile" varchar(8) NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"video_codec" varchar(16) NOT NULL,
	"audio_codec" varchar(16),
	"video_bitrate_bps" bigint NOT NULL,
	"audio_bitrate_bps" bigint,
	"segment_count" integer NOT NULL,
	"total_bytes" bigint NOT NULL,
	"storage_key" varchar(200) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_asset_renditions_asset_id_profile_pk" PRIMARY KEY("asset_id","profile"),
	CONSTRAINT "media_asset_renditions_profile_check" CHECK ("media_asset_renditions"."profile" IN ('240p', '480p', '720p', '1080p')),
	CONSTRAINT "media_asset_renditions_dimensions_check" CHECK ("media_asset_renditions"."width" BETWEEN 2 AND CASE "media_asset_renditions"."profile" WHEN '240p' THEN 426 WHEN '480p' THEN 854 WHEN '720p' THEN 1280 ELSE 1920 END AND "media_asset_renditions"."height" BETWEEN 2 AND regexp_replace("media_asset_renditions"."profile", '[^0-9]', '', 'g')::integer AND "media_asset_renditions"."width" % 2 = 0 AND "media_asset_renditions"."height" % 2 = 0),
	CONSTRAINT "media_asset_renditions_video_codec_check" CHECK ("media_asset_renditions"."video_codec" = 'h264'),
	CONSTRAINT "media_asset_renditions_audio_codec_check" CHECK ("media_asset_renditions"."audio_codec" IS NULL OR "media_asset_renditions"."audio_codec" = 'aac'),
	CONSTRAINT "media_asset_renditions_video_bitrate_range_check" CHECK ("media_asset_renditions"."video_bitrate_bps" BETWEEN 1 AND 100000000),
	CONSTRAINT "media_asset_renditions_audio_bitrate_range_check" CHECK ("media_asset_renditions"."audio_bitrate_bps" IS NULL OR "media_asset_renditions"."audio_bitrate_bps" BETWEEN 1 AND 10000000),
	CONSTRAINT "media_asset_renditions_segment_count_range_check" CHECK ("media_asset_renditions"."segment_count" BETWEEN 1 AND 14400),
	CONSTRAINT "media_asset_renditions_total_bytes_range_check" CHECK ("media_asset_renditions"."total_bytes" BETWEEN 1 AND 2147483648),
	CONSTRAINT "media_asset_renditions_storage_key_shape_check" CHECK ("media_asset_renditions"."storage_key" = "media_asset_renditions"."owner_id"::text || '/renditions/' || "media_asset_renditions"."asset_id"::text || '/' || "media_asset_renditions"."profile")
);
--> statement-breakpoint
ALTER TABLE "media_processing_jobs" DROP CONSTRAINT "media_processing_jobs_error_code_valid_check";--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "derived_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD COLUMN "reserved_output_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_asset_renditions" ADD CONSTRAINT "media_asset_renditions_owner_asset_fk" FOREIGN KEY ("owner_id","asset_id") REFERENCES "public"."media_assets"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "media_asset_renditions_storage_key_unique" ON "media_asset_renditions" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "media_asset_renditions_owner_asset_idx" ON "media_asset_renditions" USING btree ("owner_id","asset_id","profile");--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_derived_bytes_range_check" CHECK ("media_assets"."derived_bytes" BETWEEN 0 AND 2147483648);--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_reserved_output_bytes_range_check" CHECK ("media_processing_jobs"."reserved_output_bytes" BETWEEN 0 AND 2147483648);--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_reserved_output_bytes_state_check" CHECK ("media_processing_jobs"."reserved_output_bytes" = 0 OR "media_processing_jobs"."state" IN ('probing', 'cancel_requested'));--> statement-breakpoint
ALTER TABLE "media_processing_jobs" ADD CONSTRAINT "media_processing_jobs_error_code_valid_check" CHECK ("media_processing_jobs"."error_code" IS NULL OR "media_processing_jobs"."error_code" IN ('probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'transcode_timeout', 'storage_limit', 'worker_error'));
