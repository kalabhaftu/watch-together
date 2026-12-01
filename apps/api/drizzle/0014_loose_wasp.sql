CREATE TABLE "auth_email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "auth_challenge_purpose" NOT NULL,
	"token_ciphertext" varchar(58) NOT NULL,
	"token_nonce" varchar(16) NOT NULL,
	"token_auth_tag" varchar(22) NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_email_outbox_attempts_range_check" CHECK ("auth_email_outbox"."attempts" BETWEEN 0 AND 20),
	CONSTRAINT "auth_email_outbox_encrypted_token_format_check" CHECK ("auth_email_outbox"."token_ciphertext" ~ '^[A-Za-z0-9_-]{58}$' AND "auth_email_outbox"."token_nonce" ~ '^[A-Za-z0-9_-]{16}$' AND "auth_email_outbox"."token_auth_tag" ~ '^[A-Za-z0-9_-]{22}$'),
	CONSTRAINT "auth_email_outbox_terminal_state_exclusive_check" CHECK ("auth_email_outbox"."delivered_at" IS NULL OR "auth_email_outbox"."failed_at" IS NULL)
);
--> statement-breakpoint
ALTER TABLE "auth_email_outbox" ADD CONSTRAINT "auth_email_outbox_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_email_outbox_claimable_idx" ON "auth_email_outbox" USING btree ("available_at","claimed_at","created_at") WHERE "auth_email_outbox"."delivered_at" IS NULL AND "auth_email_outbox"."failed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "auth_email_outbox_user_created_idx" ON "auth_email_outbox" USING btree ("user_id","created_at");