ALTER TABLE "direct_messages" DROP CONSTRAINT "direct_messages_content_not_blank_check";--> statement-breakpoint
DROP INDEX "direct_messages_content_search_idx";--> statement-breakpoint
ALTER TABLE "direct_messages" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "direct_messages" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "direct_messages_content_search_idx" ON "direct_messages" USING gin (to_tsvector('simple', "content")) WHERE "direct_messages"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "direct_messages" ADD CONSTRAINT "direct_messages_content_state_check" CHECK (("direct_messages"."deleted_at" IS NULL AND length(trim("direct_messages"."content")) > 0) OR ("direct_messages"."deleted_at" IS NOT NULL AND "direct_messages"."content" = ''));