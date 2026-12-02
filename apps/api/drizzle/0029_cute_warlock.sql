CREATE TABLE "direct_message_read_positions" (
	"conversation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"last_read_sequence" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "direct_message_read_positions_conversation_id_user_id_pk" PRIMARY KEY("conversation_id","user_id"),
	CONSTRAINT "direct_message_read_positions_sequence_range_check" CHECK ("direct_message_read_positions"."last_read_sequence" BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
ALTER TABLE "direct_message_read_positions" ADD CONSTRAINT "direct_message_read_positions_conversation_id_direct_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."direct_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_message_read_positions" ADD CONSTRAINT "direct_message_read_positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;