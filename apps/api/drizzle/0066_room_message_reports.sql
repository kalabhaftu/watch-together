CREATE TABLE "room_message_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reason" varchar(20) NOT NULL,
	"details" varchar(500),
	"status" varchar(16) DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	CONSTRAINT "room_message_reports_reason_check" CHECK ("room_message_reports"."reason" IN ('spam', 'harassment', 'inappropriate', 'other')),
	CONSTRAINT "room_message_reports_status_check" CHECK ("room_message_reports"."status" IN ('open', 'resolved', 'dismissed')),
	CONSTRAINT "room_message_reports_details_bytes_check" CHECK ("room_message_reports"."details" IS NULL OR octet_length("room_message_reports"."details") <= 500),
	CONSTRAINT "room_message_reports_review_state_check" CHECK (("room_message_reports"."status" = 'open' AND "room_message_reports"."reviewed_at" IS NULL AND "room_message_reports"."reviewed_by" IS NULL) OR ("room_message_reports"."status" IN ('resolved', 'dismissed') AND "room_message_reports"."reviewed_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "room_message_reports" ADD CONSTRAINT "room_message_reports_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_message_reports" ADD CONSTRAINT "room_message_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_message_reports" ADD CONSTRAINT "room_message_reports_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_message_reports" ADD CONSTRAINT "room_message_reports_room_message_fk" FOREIGN KEY ("room_id","message_id") REFERENCES "public"."room_messages"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_message_reports_reporter_message_unique" ON "room_message_reports" USING btree ("reporter_id","message_id");--> statement-breakpoint
CREATE INDEX "room_message_reports_room_status_id_idx" ON "room_message_reports" USING btree ("room_id","status","id");--> statement-breakpoint
CREATE INDEX "room_message_reports_message_idx" ON "room_message_reports" USING btree ("message_id");