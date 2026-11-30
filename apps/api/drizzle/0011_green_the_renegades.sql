CREATE TABLE "room_watchlist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"title" varchar(120) NOT NULL,
	"added_by_user_id" uuid NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_watchlist_items_title_not_blank_check" CHECK (length(trim("room_watchlist_items"."title")) > 0)
);
--> statement-breakpoint
ALTER TABLE "room_watchlist_items" ADD CONSTRAINT "room_watchlist_items_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_watchlist_items" ADD CONSTRAINT "room_watchlist_items_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_watchlist_items_room_added_idx" ON "room_watchlist_items" USING btree ("room_id","added_at","id");--> statement-breakpoint
CREATE INDEX "room_watchlist_items_user_added_idx" ON "room_watchlist_items" USING btree ("added_by_user_id","added_at");