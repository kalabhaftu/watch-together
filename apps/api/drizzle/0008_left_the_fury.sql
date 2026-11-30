CREATE TABLE "direct_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_one_id" uuid NOT NULL,
	"user_two_id" uuid NOT NULL,
	"message_sequence" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "direct_conversations_canonical_pair_check" CHECK ("direct_conversations"."user_one_id" < "direct_conversations"."user_two_id"),
	CONSTRAINT "direct_conversations_sequence_range_check" CHECK ("direct_conversations"."message_sequence" BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "direct_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"sequence" bigint NOT NULL,
	"content" varchar(2000) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "direct_messages_sequence_positive_check" CHECK ("direct_messages"."sequence" > 0),
	CONSTRAINT "direct_messages_content_not_blank_check" CHECK (length(trim("direct_messages"."content")) > 0)
);
--> statement-breakpoint
ALTER TABLE "direct_conversations" ADD CONSTRAINT "direct_conversations_user_one_id_users_id_fk" FOREIGN KEY ("user_one_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_conversations" ADD CONSTRAINT "direct_conversations_user_two_id_users_id_fk" FOREIGN KEY ("user_two_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_messages" ADD CONSTRAINT "direct_messages_conversation_id_direct_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."direct_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_messages" ADD CONSTRAINT "direct_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "direct_conversations_pair_unique" ON "direct_conversations" USING btree ("user_one_id","user_two_id");--> statement-breakpoint
CREATE INDEX "direct_conversations_user_one_activity_idx" ON "direct_conversations" USING btree ("user_one_id","updated_at");--> statement-breakpoint
CREATE INDEX "direct_conversations_user_two_activity_idx" ON "direct_conversations" USING btree ("user_two_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "direct_messages_conversation_sequence_unique" ON "direct_messages" USING btree ("conversation_id","sequence");