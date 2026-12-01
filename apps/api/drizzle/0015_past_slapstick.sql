CREATE TABLE "user_watch_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"source_hash" varchar(64) NOT NULL,
	"title" varchar(120) NOT NULL,
	"position_ms" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"last_watched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_watch_history_source_hash_format_check" CHECK ("user_watch_history"."source_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "user_watch_history_position_range_check" CHECK ("user_watch_history"."position_ms" BETWEEN 0 AND 604800000),
	CONSTRAINT "user_watch_history_duration_range_check" CHECK ("user_watch_history"."duration_ms" BETWEEN 0 AND 604800000),
	CONSTRAINT "user_watch_history_title_not_blank_check" CHECK (length(trim("user_watch_history"."title")) > 0)
);
--> statement-breakpoint
ALTER TABLE "user_watch_history" ADD CONSTRAINT "user_watch_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_watch_history_user_source_unique" ON "user_watch_history" USING btree ("user_id","source_hash");--> statement-breakpoint
CREATE INDEX "user_watch_history_user_recent_idx" ON "user_watch_history" USING btree ("user_id","last_watched_at","id");