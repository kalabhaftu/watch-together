CREATE TYPE "public"."room_screening_rsvp" AS ENUM('going', 'maybe', 'declined');--> statement-breakpoint
CREATE TYPE "public"."room_screening_status" AS ENUM('scheduled', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'screening_reminder';--> statement-breakpoint
CREATE TABLE "room_screening_rsvps" (
	"room_id" uuid NOT NULL,
	"screening_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"response" "room_screening_rsvp" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reminder_processed_at" timestamp with time zone,
	CONSTRAINT "room_screening_rsvps_screening_id_user_id_pk" PRIMARY KEY("screening_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "room_screenings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"title" varchar(240) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"status" "room_screening_status" DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "room_screenings_title_not_blank_check" CHECK (length(trim("room_screenings"."title")) > 0),
	CONSTRAINT "room_screenings_cancelled_consistent_check" CHECK (("room_screenings"."status" = 'cancelled') = ("room_screenings"."cancelled_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "room_screenings_room_id_id_unique" ON "room_screenings" USING btree ("room_id","id");--> statement-breakpoint
ALTER TABLE "room_screening_rsvps" ADD CONSTRAINT "room_screening_rsvps_screening_fk" FOREIGN KEY ("room_id","screening_id") REFERENCES "public"."room_screenings"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_screening_rsvps" ADD CONSTRAINT "room_screening_rsvps_member_fk" FOREIGN KEY ("room_id","user_id") REFERENCES "public"."room_members"("room_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_screenings" ADD CONSTRAINT "room_screenings_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_screening_rsvps_pending_idx" ON "room_screening_rsvps" USING btree ("screening_id","reminder_processed_at");--> statement-breakpoint
CREATE INDEX "room_screenings_room_starts_idx" ON "room_screenings" USING btree ("room_id","starts_at");--> statement-breakpoint
CREATE INDEX "room_screenings_due_idx" ON "room_screenings" USING btree ("status","starts_at");
