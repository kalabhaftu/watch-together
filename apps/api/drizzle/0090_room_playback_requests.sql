CREATE TABLE "room_playback_requests" (
	"room_id" uuid NOT NULL,
	"actor_key" varchar(64) NOT NULL,
	"user_id" uuid,
	"request_id" uuid NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_playback_requests_room_id_actor_key_request_id_pk" PRIMARY KEY("room_id","actor_key","request_id")
);
--> statement-breakpoint
ALTER TABLE "room_playback_requests" ADD CONSTRAINT "room_playback_requests_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_playback_requests" ADD CONSTRAINT "room_playback_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_playback_requests_room_age_idx" ON "room_playback_requests" USING btree ("room_id","created_at" DESC NULLS LAST);