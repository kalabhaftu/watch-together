CREATE TABLE "shared_browser_gateway_activity" (
	"gateway_instance_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"active" boolean NOT NULL,
	"idle_since" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_browser_gateway_activity_pk" PRIMARY KEY("gateway_instance_id","session_id"),
	CONSTRAINT "shared_browser_gateway_activity_lease_state_check" CHECK ((
        ("shared_browser_gateway_activity"."active" = true AND "shared_browser_gateway_activity"."idle_since" IS NULL AND "shared_browser_gateway_activity"."lease_expires_at" IS NOT NULL) OR
        ("shared_browser_gateway_activity"."active" = false AND "shared_browser_gateway_activity"."idle_since" IS NOT NULL AND "shared_browser_gateway_activity"."lease_expires_at" IS NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "shared_browser_gateway_activity" ADD CONSTRAINT "shared_browser_gateway_activity_session_id_shared_browser_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."shared_browser_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_browser_gateway_activity_session_idx" ON "shared_browser_gateway_activity" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "shared_browser_gateway_activity_active_expiry_idx" ON "shared_browser_gateway_activity" USING btree ("session_id","lease_expires_at") WHERE "shared_browser_gateway_activity"."active" = true;