ALTER TABLE "direct_message_reactions" DROP CONSTRAINT "direct_message_reactions_emoji_check";--> statement-breakpoint
ALTER TABLE "direct_message_reactions" ALTER COLUMN "emoji" SET DATA TYPE varchar(32);--> statement-breakpoint
ALTER TABLE "direct_message_reactions" ADD CONSTRAINT "direct_message_reactions_emoji_check" CHECK (char_length("direct_message_reactions"."emoji") BETWEEN 1 AND 32);