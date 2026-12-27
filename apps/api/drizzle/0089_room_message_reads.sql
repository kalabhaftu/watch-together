ALTER TABLE "room_members" ADD COLUMN "joined_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "last_read_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "last_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_read_sequence_non_negative_check" CHECK ("room_members"."joined_sequence" >= 0 AND "room_members"."last_read_sequence" >= "room_members"."joined_sequence");
--> statement-breakpoint
UPDATE "room_members" AS member SET "joined_sequence" = room."message_sequence", "last_read_sequence" = room."message_sequence"
FROM "rooms" AS room WHERE member."room_id" = room."id";
