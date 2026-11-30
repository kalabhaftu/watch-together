CREATE TABLE "user_watchlist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"title" varchar(120) NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_watchlist_items_title_not_blank_check" CHECK (length(trim("user_watchlist_items"."title")) > 0)
);
--> statement-breakpoint
ALTER TABLE "user_watchlist_items" ADD CONSTRAINT "user_watchlist_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_watchlist_items_user_added_idx" ON "user_watchlist_items" USING btree ("user_id","added_at","id");