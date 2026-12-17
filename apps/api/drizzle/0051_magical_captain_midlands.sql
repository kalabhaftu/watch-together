CREATE TYPE "public"."message_attachment_status" AS ENUM('uploading', 'pending', 'attached', 'cleanup_pending');--> statement-breakpoint
CREATE TABLE "message_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"room_id" uuid,
	"conversation_id" uuid,
	"room_message_id" uuid,
	"direct_message_id" uuid,
	"position" smallint,
	"file_name" varchar(255) NOT NULL,
	"media_type" varchar(40),
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64),
	"status" "message_attachment_status" DEFAULT 'uploading' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_attachments_scope_check" CHECK (("message_attachments"."room_id" IS NOT NULL AND "message_attachments"."conversation_id" IS NULL AND "message_attachments"."direct_message_id" IS NULL) OR ("message_attachments"."room_id" IS NULL AND "message_attachments"."conversation_id" IS NOT NULL AND "message_attachments"."room_message_id" IS NULL)),
	CONSTRAINT "message_attachments_parent_state_check" CHECK (("message_attachments"."status" IN ('uploading', 'pending') AND "message_attachments"."room_message_id" IS NULL AND "message_attachments"."direct_message_id" IS NULL AND "message_attachments"."position" IS NULL) OR ("message_attachments"."status" = 'attached' AND (("message_attachments"."room_id" IS NOT NULL AND "message_attachments"."room_message_id" IS NOT NULL AND "message_attachments"."direct_message_id" IS NULL) OR ("message_attachments"."conversation_id" IS NOT NULL AND "message_attachments"."direct_message_id" IS NOT NULL AND "message_attachments"."room_message_id" IS NULL)) AND "message_attachments"."position" IS NOT NULL AND "message_attachments"."position" BETWEEN 0 AND 4) OR ("message_attachments"."status" = 'cleanup_pending' AND (("message_attachments"."room_id" IS NOT NULL AND "message_attachments"."room_message_id" IS NOT NULL AND "message_attachments"."direct_message_id" IS NULL) OR ("message_attachments"."conversation_id" IS NOT NULL AND "message_attachments"."direct_message_id" IS NOT NULL AND "message_attachments"."room_message_id" IS NULL)) AND "message_attachments"."position" IS NOT NULL AND "message_attachments"."position" BETWEEN 0 AND 4)),
	CONSTRAINT "message_attachments_expiry_state_check" CHECK (("message_attachments"."status" IN ('uploading', 'pending') AND "message_attachments"."expires_at" IS NOT NULL) OR ("message_attachments"."status" IN ('attached', 'cleanup_pending') AND "message_attachments"."expires_at" IS NULL)),
	CONSTRAINT "message_attachments_media_type_check" CHECK (("message_attachments"."status" = 'uploading' AND "message_attachments"."media_type" IS NULL) OR ("message_attachments"."status" <> 'uploading' AND "message_attachments"."media_type" IS NOT NULL AND "message_attachments"."media_type" IN ('image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/octet-stream'))),
	CONSTRAINT "message_attachments_size_check" CHECK ("message_attachments"."size_bytes" BETWEEN 1 AND 4194304),
	CONSTRAINT "message_attachments_sha256_check" CHECK (("message_attachments"."status" = 'uploading' AND "message_attachments"."sha256" IS NULL) OR ("message_attachments"."status" <> 'uploading' AND "message_attachments"."sha256" IS NOT NULL AND "message_attachments"."sha256" ~ '^[0-9a-f]{64}$'))
);
--> statement-breakpoint
ALTER TABLE "direct_messages" DROP CONSTRAINT "direct_messages_content_state_check";--> statement-breakpoint
ALTER TABLE "room_messages" DROP CONSTRAINT "room_messages_content_not_blank_check";--> statement-breakpoint
ALTER TABLE "direct_messages" ADD COLUMN "attachment_count" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_messages" ADD COLUMN "attachment_count" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_conversation_id_direct_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."direct_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_room_message_fk" FOREIGN KEY ("room_id","room_message_id") REFERENCES "public"."room_messages"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "direct_messages_conversation_id_id_unique" ON "direct_messages" USING btree ("conversation_id","id");--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_direct_message_fk" FOREIGN KEY ("conversation_id","direct_message_id") REFERENCES "public"."direct_messages"("conversation_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_attachments_owner_status_expiry_idx" ON "message_attachments" USING btree ("owner_id","status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "message_attachments_room_parent_position_unique" ON "message_attachments" USING btree ("room_id","room_message_id","position") WHERE "message_attachments"."room_message_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "message_attachments_conversation_parent_position_unique" ON "message_attachments" USING btree ("conversation_id","direct_message_id","position") WHERE "message_attachments"."direct_message_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "direct_messages" ADD CONSTRAINT "direct_messages_attachment_count_range_check" CHECK ("direct_messages"."attachment_count" BETWEEN 0 AND 5);--> statement-breakpoint
ALTER TABLE "direct_messages" ADD CONSTRAINT "direct_messages_content_state_check" CHECK (("direct_messages"."deleted_at" IS NULL AND (length(trim("direct_messages"."content")) > 0 OR "direct_messages"."attachment_count" > 0)) OR ("direct_messages"."deleted_at" IS NOT NULL AND "direct_messages"."content" = '' AND "direct_messages"."attachment_count" = 0));--> statement-breakpoint
ALTER TABLE "room_messages" ADD CONSTRAINT "room_messages_attachment_count_range_check" CHECK ("room_messages"."attachment_count" BETWEEN 0 AND 5);--> statement-breakpoint
ALTER TABLE "room_messages" ADD CONSTRAINT "room_messages_content_not_blank_check" CHECK (("room_messages"."deleted_at" IS NULL AND (length(trim("room_messages"."content")) > 0 OR "room_messages"."attachment_count" > 0)) OR ("room_messages"."deleted_at" IS NOT NULL AND "room_messages"."content" = '' AND "room_messages"."attachment_count" = 0));
