CREATE TABLE "room_playback_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"position_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_playback_activities_kind_check" CHECK ("room_playback_activities"."kind" IN (
    'source_changed', 'played', 'paused', 'seeked', 'rate_changed', 'queue_added', 'queue_removed', 'queue_moved', 'queue_selected'
  )),
	CONSTRAINT "room_playback_activities_position_check" CHECK ("room_playback_activities"."position_ms" IS NULL OR "room_playback_activities"."position_ms" BETWEEN 0 AND 604800000)
);
--> statement-breakpoint
ALTER TABLE "room_playback_activities" ADD CONSTRAINT "room_playback_activities_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_playback_activities_room_history_idx" ON "room_playback_activities" USING btree ("room_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);