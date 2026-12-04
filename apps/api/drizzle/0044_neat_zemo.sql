CREATE TABLE "media_asset_subtitles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"language" varchar(35) NOT NULL,
	"label" varchar(64) NOT NULL,
	"content" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_asset_subtitles_language_format_check" CHECK ("media_asset_subtitles"."language" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8}){0,4}$'),
	CONSTRAINT "media_asset_subtitles_label_not_blank_check" CHECK (length(trim("media_asset_subtitles"."label")) > 0),
	CONSTRAINT "media_asset_subtitles_label_safe_check" CHECK (regexp_replace("media_asset_subtitles"."label", '[' || chr(1) || '-' || chr(31) || chr(127) || ']', '', 'g') = "media_asset_subtitles"."label"),
	CONSTRAINT "media_asset_subtitles_size_range_check" CHECK ("media_asset_subtitles"."size_bytes" BETWEEN 1 AND 524288),
	CONSTRAINT "media_asset_subtitles_content_size_matches_check" CHECK (octet_length("media_asset_subtitles"."content") = "media_asset_subtitles"."size_bytes" AND split_part("media_asset_subtitles"."content", chr(10), 1) ~ '^WEBVTT([[:blank:]].*)?$' AND split_part("media_asset_subtitles"."content", chr(10), 2) = '')
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "subtitle_bytes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_asset_subtitles" ADD CONSTRAINT "media_asset_subtitles_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "media_asset_subtitles_asset_language_unique" ON "media_asset_subtitles" USING btree ("asset_id","language");--> statement-breakpoint
CREATE INDEX "media_asset_subtitles_asset_created_idx" ON "media_asset_subtitles" USING btree ("asset_id","created_at","id");--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_subtitle_bytes_range_check" CHECK ("media_assets"."subtitle_bytes" BETWEEN 0 AND 4194304);
