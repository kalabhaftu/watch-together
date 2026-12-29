ALTER TABLE "room_message_reactions" DROP CONSTRAINT "room_message_reactions_emoji_check";--> statement-breakpoint
ALTER TABLE "room_message_reactions" ALTER COLUMN "emoji" SET DATA TYPE varchar(32);--> statement-breakpoint
ALTER TABLE "room_message_reactions" ADD CONSTRAINT "room_message_reactions_emoji_check" CHECK (char_length("room_message_reactions"."emoji") BETWEEN 1 AND 32);