ALTER TABLE "room_messages" DROP CONSTRAINT "room_messages_content_not_blank_check";--> statement-breakpoint
ALTER TABLE "room_messages" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "room_messages" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "room_messages" ADD CONSTRAINT "room_messages_content_not_blank_check" CHECK ((length(trim("room_messages"."content")) > 0 AND "room_messages"."deleted_at" IS NULL) OR ("room_messages"."deleted_at" IS NOT NULL AND "room_messages"."content" = ''));
