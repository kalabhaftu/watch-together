CREATE TABLE "admin_browser_terminations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"session_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"reason" varchar(240) NOT NULL,
	"outcome" varchar(16) DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "admin_browser_terminations_reason_check" CHECK (length(trim("admin_browser_terminations"."reason")) BETWEEN 8 AND 240),
	CONSTRAINT "admin_browser_terminations_outcome_check" CHECK (
    ("admin_browser_terminations"."outcome" = 'pending' AND "admin_browser_terminations"."resolved_at" IS NULL) OR
    ("admin_browser_terminations"."outcome" IN ('completed', 'failed') AND "admin_browser_terminations"."resolved_at" IS NOT NULL)
  )
);
--> statement-breakpoint
ALTER TABLE "admin_browser_terminations" ADD CONSTRAINT "admin_browser_terminations_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_browser_terminations_session_idx" ON "admin_browser_terminations" USING btree ("session_id","requested_at");--> statement-breakpoint
CREATE INDEX "admin_browser_terminations_actor_idx" ON "admin_browser_terminations" USING btree ("actor_id","requested_at");