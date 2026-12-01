CREATE TYPE "public"."room_activity_type" AS ENUM('room_created', 'member_joined', 'member_left', 'member_removed', 'room_details_updated', 'targeted_invite_created', 'invite_created', 'invite_revoked', 'room_locked', 'room_unlocked', 'capacity_changed', 'ownership_transferred', 'password_set', 'password_changed', 'password_removed');--> statement-breakpoint
CREATE TABLE "room_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"sequence" bigint NOT NULL,
	"type" "room_activity_type" NOT NULL,
	"actor_id" uuid,
	"subject_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_activity_sequence_positive_check" CHECK ("room_activity"."sequence" > 0)
);
--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "activity_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_activity" ADD CONSTRAINT "room_activity_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_activity" ADD CONSTRAINT "room_activity_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_activity" ADD CONSTRAINT "room_activity_subject_id_users_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_activity_room_sequence_unique" ON "room_activity" USING btree ("room_id","sequence");--> statement-breakpoint
CREATE INDEX "room_activity_room_sequence_recent_idx" ON "room_activity" USING btree ("room_id","sequence" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_activity_sequence_non_negative_check" CHECK ("rooms"."activity_sequence" >= 0);
