CREATE TABLE "room_media_shares" (
	"room_id" uuid NOT NULL,
	"queue_item_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_media_shares_room_id_queue_item_id_pk" PRIMARY KEY("room_id","queue_item_id")
);
--> statement-breakpoint
ALTER TABLE "room_media_shares" ADD CONSTRAINT "room_media_shares_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_media_shares" ADD CONSTRAINT "room_media_shares_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_media_shares" ADD CONSTRAINT "room_media_shares_queue_item_fk" FOREIGN KEY ("room_id","queue_item_id") REFERENCES "public"."room_queue_items"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_media_shares_asset_idx" ON "room_media_shares" USING btree ("asset_id","room_id");