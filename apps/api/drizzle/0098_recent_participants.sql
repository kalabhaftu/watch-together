CREATE TABLE "recent_participants" (
	"user_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "recent_participants_user_id_participant_id_pk" PRIMARY KEY("user_id","participant_id"),
	CONSTRAINT "recent_participants_not_self_check" CHECK ("recent_participants"."user_id" <> "recent_participants"."participant_id")
);
--> statement-breakpoint
ALTER TABLE "recent_participants" ADD CONSTRAINT "recent_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recent_participants" ADD CONSTRAINT "recent_participants_participant_id_users_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recent_participants_user_seen_idx" ON "recent_participants" USING btree ("user_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "recent_participants_seen_idx" ON "recent_participants" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "recent_participants_peer_idx" ON "recent_participants" USING btree ("participant_id");