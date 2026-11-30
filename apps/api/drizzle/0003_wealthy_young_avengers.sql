ALTER TABLE "room_playback" DROP CONSTRAINT "room_playback_position_range_check";--> statement-breakpoint
ALTER TABLE "room_playback" DROP CONSTRAINT "room_playback_rate_range_check";--> statement-breakpoint
ALTER TABLE "room_playback" DROP CONSTRAINT "room_playback_current_queue_item_id_room_queue_items_id_fk";
--> statement-breakpoint
ALTER TABLE "room_playback" ALTER COLUMN "title" SET DATA TYPE varchar(120);--> statement-breakpoint
ALTER TABLE "room_queue_items" ALTER COLUMN "title" SET DATA TYPE varchar(120);--> statement-breakpoint
CREATE UNIQUE INDEX "room_queue_items_room_id_id_unique" ON "room_queue_items" USING btree ("room_id","id");--> statement-breakpoint
ALTER TABLE "room_playback" ADD CONSTRAINT "room_playback_current_item_room_fk" FOREIGN KEY ("room_id","current_queue_item_id") REFERENCES "public"."room_queue_items"("room_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_playback" ADD CONSTRAINT "room_playback_position_range_check" CHECK ("room_playback"."position_ms" BETWEEN 0 AND 604800000);--> statement-breakpoint
ALTER TABLE "room_playback" ADD CONSTRAINT "room_playback_rate_range_check" CHECK ("room_playback"."playback_rate" BETWEEN 0.25 AND 2.0);
