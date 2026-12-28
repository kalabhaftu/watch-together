CREATE TABLE "direct_message_pins" (
	"message_id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"pinned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "direct_message_pins" ADD CONSTRAINT "direct_message_pins_message_conversation_fk" FOREIGN KEY ("conversation_id","message_id") REFERENCES "public"."direct_messages"("conversation_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_message_pins_conversation_pinned_idx" ON "direct_message_pins" USING btree ("conversation_id","pinned_at");