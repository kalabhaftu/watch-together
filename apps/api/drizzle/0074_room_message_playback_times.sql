CREATE TABLE "room_message_playback_times" (
	"message_id" uuid PRIMARY KEY NOT NULL,
	"position_ms" integer NOT NULL,
	CONSTRAINT "room_message_playback_times_position_check" CHECK ("room_message_playback_times"."position_ms" BETWEEN 0 AND 604800000)
);
--> statement-breakpoint
ALTER TABLE "room_message_playback_times" ADD CONSTRAINT "room_message_playback_times_message_id_room_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."room_messages"("id") ON DELETE cascade ON UPDATE no action;