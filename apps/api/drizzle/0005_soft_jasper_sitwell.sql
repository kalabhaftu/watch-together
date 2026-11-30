DROP INDEX "room_messages_room_created_id_idx";--> statement-breakpoint
ALTER TABLE "room_messages" ADD COLUMN "sequence" bigint;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "message_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
WITH ordered_messages AS (
  SELECT
    "id",
    row_number() OVER (PARTITION BY "room_id" ORDER BY "created_at", "id") AS "sequence"
  FROM "room_messages"
)
UPDATE "room_messages" AS message
SET "sequence" = ordered_messages."sequence"
FROM ordered_messages
WHERE message."id" = ordered_messages."id";--> statement-breakpoint
UPDATE "rooms" AS room
SET "message_sequence" = COALESCE(
  (SELECT max(message."sequence") FROM "room_messages" AS message WHERE message."room_id" = room."id"),
  0
);--> statement-breakpoint
ALTER TABLE "room_messages" ALTER COLUMN "sequence" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "room_messages_room_sequence_unique" ON "room_messages" USING btree ("room_id","sequence");--> statement-breakpoint
ALTER TABLE "room_messages" ADD CONSTRAINT "room_messages_sequence_positive_check" CHECK ("room_messages"."sequence" > 0);--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_message_sequence_non_negative_check" CHECK ("rooms"."message_sequence" >= 0);
