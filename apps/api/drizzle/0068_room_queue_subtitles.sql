CREATE TABLE "room_queue_subtitles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"queue_item_id" uuid NOT NULL,
	"language" varchar(35) NOT NULL,
	"label" varchar(64) NOT NULL,
	"content" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_queue_subtitles_size_range" CHECK ("room_queue_subtitles"."size_bytes" BETWEEN 1 AND 524288 AND octet_length("room_queue_subtitles"."content") = "room_queue_subtitles"."size_bytes")
);
--> statement-breakpoint
ALTER TABLE "room_queue_subtitles" ADD CONSTRAINT "room_queue_subtitles_room_id_queue_item_id_room_queue_items_room_id_id_fk" FOREIGN KEY ("room_id","queue_item_id") REFERENCES "public"."room_queue_items"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_queue_subtitles_language_unique" ON "room_queue_subtitles" USING btree ("queue_item_id","language");