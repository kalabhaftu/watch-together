ALTER TABLE "media_assets" ADD COLUMN "delete_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "delete_retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "delete_claimed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "media_assets_scheduled_deletion_idx" ON "media_assets" USING btree ("delete_at","id") WHERE "media_assets"."delete_at" IS NOT NULL OR "media_assets"."delete_claimed_at" IS NOT NULL;