CREATE TABLE "room_report_escalations" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"escalated_by" uuid,
	"note" varchar(500) NOT NULL,
	"status" varchar(16) DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	CONSTRAINT "room_report_escalations_note_check" CHECK (octet_length("room_report_escalations"."note") BETWEEN 1 AND 500),
	CONSTRAINT "room_report_escalations_status_check" CHECK ("room_report_escalations"."status" IN ('open', 'resolved', 'dismissed')),
	CONSTRAINT "room_report_escalations_review_state_check" CHECK (
    ("room_report_escalations"."status" = 'open' AND "room_report_escalations"."reviewed_at" IS NULL AND "room_report_escalations"."reviewed_by" IS NULL) OR
    ("room_report_escalations"."status" IN ('resolved', 'dismissed') AND "room_report_escalations"."reviewed_at" IS NOT NULL)
  )
);
--> statement-breakpoint
ALTER TABLE "room_report_escalations" ADD CONSTRAINT "room_report_escalations_report_id_room_message_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."room_message_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_report_escalations" ADD CONSTRAINT "room_report_escalations_escalated_by_users_id_fk" FOREIGN KEY ("escalated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_report_escalations" ADD CONSTRAINT "room_report_escalations_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_report_escalations_status_report_idx" ON "room_report_escalations" USING btree ("status","report_id");