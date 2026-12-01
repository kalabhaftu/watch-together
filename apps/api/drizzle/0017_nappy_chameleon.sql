ALTER TYPE "public"."notification_kind" ADD VALUE 'room_mention';--> statement-breakpoint
ALTER TABLE "user_notification_preferences" ADD COLUMN "room_mentions_enabled" boolean DEFAULT true NOT NULL;