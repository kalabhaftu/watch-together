CREATE TABLE "room_media_pick_states" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "room_media_pick_states_revision_check" CHECK ("room_media_pick_states"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "room_media_picks" (
	"room_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "room_media_picks_room_id_item_id_pk" PRIMARY KEY("room_id","item_id"),
	CONSTRAINT "room_media_picks_position_check" CHECK ("room_media_picks"."position" BETWEEN 0 AND 29)
);
--> statement-breakpoint
ALTER TABLE "room_media_pick_states" ADD CONSTRAINT "room_media_pick_states_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_media_picks" ADD CONSTRAINT "room_media_picks_room_id_room_media_pick_states_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room_media_pick_states"("room_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_watchlist_items_room_id_id_unique" ON "room_watchlist_items" USING btree ("room_id","id");--> statement-breakpoint
ALTER TABLE "room_media_picks" ADD CONSTRAINT "room_media_picks_room_item_fk" FOREIGN KEY ("room_id","item_id") REFERENCES "public"."room_watchlist_items"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_media_picks_room_position_unique" ON "room_media_picks" USING btree ("room_id","position");
