CREATE TABLE "room_presence_sessions" (
	"room_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_presence_sessions_room_id_user_id_client_id_pk" PRIMARY KEY("room_id","user_id","client_id")
);
--> statement-breakpoint
ALTER TABLE "room_presence_sessions" ADD CONSTRAINT "room_presence_sessions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_presence_sessions" ADD CONSTRAINT "room_presence_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_presence_sessions_room_last_seen_idx" ON "room_presence_sessions" USING btree ("room_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "room_presence_sessions_user_idx" ON "room_presence_sessions" USING btree ("user_id");