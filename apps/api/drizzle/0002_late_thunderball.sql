CREATE TABLE "room_playback" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"source_url" text NOT NULL,
	"title" varchar(160) NOT NULL,
	"position_ms" integer DEFAULT 0 NOT NULL,
	"is_playing" boolean DEFAULT false NOT NULL,
	"playback_rate" double precision DEFAULT 1 NOT NULL,
	"loop" boolean DEFAULT false NOT NULL,
	"current_queue_item_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_playback_revision_positive_check" CHECK ("room_playback"."revision" > 0),
	CONSTRAINT "room_playback_position_range_check" CHECK ("room_playback"."position_ms" BETWEEN 0 AND 86400000),
	CONSTRAINT "room_playback_rate_range_check" CHECK ("room_playback"."playback_rate" BETWEEN 0.25 AND 4.0),
	CONSTRAINT "room_playback_title_not_blank_check" CHECK (length(trim("room_playback"."title")) > 0)
);
--> statement-breakpoint
CREATE TABLE "room_queue_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"title" varchar(160) NOT NULL,
	"position" integer NOT NULL,
	"added_by_user_id" uuid NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_queue_items_position_non_negative_check" CHECK ("room_queue_items"."position" >= 0),
	CONSTRAINT "room_queue_items_title_not_blank_check" CHECK (length(trim("room_queue_items"."title")) > 0)
);
--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "queue_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_playback" ADD CONSTRAINT "room_playback_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_playback" ADD CONSTRAINT "room_playback_current_queue_item_id_room_queue_items_id_fk" FOREIGN KEY ("current_queue_item_id") REFERENCES "public"."room_queue_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_queue_items" ADD CONSTRAINT "room_queue_items_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_queue_items" ADD CONSTRAINT "room_queue_items_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_queue_items_room_position_unique" ON "room_queue_items" USING btree ("room_id","position");--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_queue_revision_non_negative_check" CHECK ("rooms"."queue_revision" >= 0);