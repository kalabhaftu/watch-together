CREATE TABLE "notification_push_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "notification_kind" NOT NULL,
	"dedupe_bucket" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_status_code" integer,
	"sent_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	CONSTRAINT "notification_push_outbox_attempts_range_check" CHECK ("notification_push_outbox"."attempts" >= 0 AND "notification_push_outbox"."attempts" <= 8),
	CONSTRAINT "notification_push_outbox_status_code_range_check" CHECK ("notification_push_outbox"."last_status_code" IS NULL OR ("notification_push_outbox"."last_status_code" >= 100 AND "notification_push_outbox"."last_status_code" <= 599)),
	CONSTRAINT "notification_push_outbox_terminal_state_check" CHECK (NOT ("notification_push_outbox"."sent_at" IS NOT NULL AND "notification_push_outbox"."failed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "notification_push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"endpoint_hash" varchar(64) NOT NULL,
	"p256dh" text NOT NULL,
	"auth_secret" text NOT NULL,
	"expiration_time" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_push_subscriptions_endpoint_length_check" CHECK (char_length("notification_push_subscriptions"."endpoint") <= 2048),
	CONSTRAINT "notification_push_subscriptions_endpoint_hash_length_check" CHECK (char_length("notification_push_subscriptions"."endpoint_hash") = 64)
);
--> statement-breakpoint
ALTER TABLE "notification_push_outbox" ADD CONSTRAINT "notification_push_outbox_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_push_subscriptions" ADD CONSTRAINT "notification_push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_push_outbox_user_kind_bucket_unique" ON "notification_push_outbox" USING btree ("user_id","kind","dedupe_bucket");--> statement-breakpoint
CREATE INDEX "notification_push_outbox_available_idx" ON "notification_push_outbox" USING btree ("available_at","created_at","claimed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_push_subscriptions_endpoint_hash_unique" ON "notification_push_subscriptions" USING btree ("endpoint_hash");--> statement-breakpoint
CREATE INDEX "notification_push_subscriptions_user_updated_idx" ON "notification_push_subscriptions" USING btree ("user_id","updated_at");