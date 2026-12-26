CREATE TABLE "admin_user_session_revocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"revoked_sessions" integer NOT NULL,
	"reason" varchar(240) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_user_session_revocations_count_check" CHECK ("admin_user_session_revocations"."revoked_sessions" >= 0),
	CONSTRAINT "admin_user_session_revocations_distinct_check" CHECK ("admin_user_session_revocations"."actor_id" <> "admin_user_session_revocations"."target_id"),
	CONSTRAINT "admin_user_session_revocations_reason_check" CHECK (length(trim("admin_user_session_revocations"."reason")) BETWEEN 8 AND 240)
);
--> statement-breakpoint
CREATE TABLE "admin_feature_flag_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(32) NOT NULL,
	"actor_id" uuid NOT NULL,
	"enabled" boolean NOT NULL,
	"revision" integer NOT NULL,
	"reason" varchar(240) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_feature_flag_events_key_check" CHECK ("admin_feature_flag_events"."key" IN ('room_creation', 'media_uploads')),
	CONSTRAINT "admin_feature_flag_events_reason_check" CHECK (length(trim("admin_feature_flag_events"."reason")) BETWEEN 8 AND 240),
	CONSTRAINT "admin_feature_flag_events_revision_check" CHECK ("admin_feature_flag_events"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "admin_feature_flags" (
	"key" varchar(32) PRIMARY KEY NOT NULL,
	"enabled" boolean NOT NULL,
	"revision" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_feature_flags_key_check" CHECK ("admin_feature_flags"."key" IN ('room_creation', 'media_uploads')),
	CONSTRAINT "admin_feature_flags_revision_check" CHECK ("admin_feature_flags"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "admin_room_suspension_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"suspended" boolean NOT NULL,
	"reason" varchar(240) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_room_suspension_events_reason_check" CHECK (length(trim("admin_room_suspension_events"."reason")) BETWEEN 8 AND 240)
);
--> statement-breakpoint
CREATE TABLE "admin_room_suspensions" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"suspended" boolean NOT NULL,
	"reason" varchar(240) NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_room_suspensions_reason_check" CHECK (length(trim("admin_room_suspensions"."reason")) BETWEEN 8 AND 240)
);
--> statement-breakpoint
ALTER TABLE "admin_room_suspensions" ADD CONSTRAINT "admin_room_suspensions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_user_session_revocations_target_idx" ON "admin_user_session_revocations" USING btree ("target_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_user_session_revocations_actor_idx" ON "admin_user_session_revocations" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_feature_flag_events_key_revision_unique" ON "admin_feature_flag_events" USING btree ("key","revision");--> statement-breakpoint
CREATE INDEX "admin_room_suspension_events_room_idx" ON "admin_room_suspension_events" USING btree ("room_id","created_at");