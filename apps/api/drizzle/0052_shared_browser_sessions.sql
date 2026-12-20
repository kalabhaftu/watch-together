CREATE TYPE "public"."shared_browser_gateway_permission" AS ENUM('viewer', 'controller');--> statement-breakpoint
CREATE TYPE "public"."shared_browser_session_status" AS ENUM('starting', 'running', 'stopping', 'ended', 'failed');--> statement-breakpoint
CREATE TABLE "shared_browser_gateway_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"permission" "shared_browser_gateway_permission" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_browser_gateway_grants_token_hash_shape_check" CHECK ("shared_browser_gateway_grants"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "shared_browser_gateway_grants_expiry_after_creation_check" CHECK ("shared_browser_gateway_grants"."expires_at" > "shared_browser_gateway_grants"."created_at"),
	CONSTRAINT "shared_browser_gateway_grants_revocation_after_creation_check" CHECK ("shared_browser_gateway_grants"."revoked_at" IS NULL OR "shared_browser_gateway_grants"."revoked_at" >= "shared_browser_gateway_grants"."created_at")
);
--> statement-breakpoint
CREATE TABLE "shared_browser_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"initiated_by_user_id" uuid,
	"controller_user_id" uuid,
	"request_id" uuid NOT NULL,
	"supervisor_session_id" varchar(128),
	"status" "shared_browser_session_status" DEFAULT 'starting' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "shared_browser_sessions_revision_positive_check" CHECK ("shared_browser_sessions"."revision" > 0),
	CONSTRAINT "shared_browser_sessions_expiry_after_creation_check" CHECK ("shared_browser_sessions"."expires_at" > "shared_browser_sessions"."created_at"),
	CONSTRAINT "shared_browser_sessions_lifecycle_timestamps_check" CHECK ((
        ("shared_browser_sessions"."status" = 'starting' AND "shared_browser_sessions"."started_at" IS NULL AND "shared_browser_sessions"."ended_at" IS NULL) OR
        ("shared_browser_sessions"."status" = 'running' AND "shared_browser_sessions"."started_at" IS NOT NULL AND "shared_browser_sessions"."ended_at" IS NULL) OR
        ("shared_browser_sessions"."status" = 'stopping' AND "shared_browser_sessions"."ended_at" IS NULL) OR
        ("shared_browser_sessions"."status" IN ('ended', 'failed') AND "shared_browser_sessions"."ended_at" IS NOT NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "shared_browser_gateway_grants" ADD CONSTRAINT "shared_browser_gateway_grants_session_id_shared_browser_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."shared_browser_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_browser_gateway_grants" ADD CONSTRAINT "shared_browser_gateway_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_browser_sessions" ADD CONSTRAINT "shared_browser_sessions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_browser_sessions" ADD CONSTRAINT "shared_browser_sessions_initiated_by_user_id_users_id_fk" FOREIGN KEY ("initiated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_browser_sessions" ADD CONSTRAINT "shared_browser_sessions_controller_user_id_users_id_fk" FOREIGN KEY ("controller_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_browser_gateway_grants_token_hash_unique" ON "shared_browser_gateway_grants" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "shared_browser_gateway_grants_active_session_user_idx" ON "shared_browser_gateway_grants" USING btree ("session_id","user_id","expires_at") WHERE "shared_browser_gateway_grants"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_browser_sessions_room_request_unique" ON "shared_browser_sessions" USING btree ("room_id","request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_browser_sessions_one_active_per_room_unique" ON "shared_browser_sessions" USING btree ("room_id") WHERE "shared_browser_sessions"."status" IN ('starting', 'running', 'stopping');--> statement-breakpoint
CREATE UNIQUE INDEX "shared_browser_sessions_supervisor_id_unique" ON "shared_browser_sessions" USING btree ("supervisor_session_id") WHERE "shared_browser_sessions"."supervisor_session_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "shared_browser_sessions_room_created_idx" ON "shared_browser_sessions" USING btree ("room_id","created_at");--> statement-breakpoint
CREATE INDEX "shared_browser_sessions_status_expiry_idx" ON "shared_browser_sessions" USING btree ("status","expires_at");