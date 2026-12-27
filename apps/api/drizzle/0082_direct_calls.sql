CREATE TYPE "public"."direct_call_kind" AS ENUM('audio', 'video');--> statement-breakpoint
CREATE TYPE "public"."direct_call_status" AS ENUM('ringing', 'active', 'ended', 'declined', 'missed', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'missed_call';--> statement-breakpoint
CREATE TABLE "direct_calls" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"caller_id" uuid NOT NULL,
	"callee_id" uuid NOT NULL,
	"kind" "direct_call_kind" NOT NULL,
	"status" "direct_call_status" DEFAULT 'ringing' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"next_check_at" timestamp with time zone DEFAULT now() NOT NULL,
	"provider_cleaned_at" timestamp with time zone,
	CONSTRAINT "direct_calls_distinct_participants" CHECK ("direct_calls"."caller_id" <> "direct_calls"."callee_id")
);
--> statement-breakpoint
ALTER TABLE "direct_calls" ADD CONSTRAINT "direct_calls_conversation_id_direct_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."direct_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_calls" ADD CONSTRAINT "direct_calls_caller_id_users_id_fk" FOREIGN KEY ("caller_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_calls" ADD CONSTRAINT "direct_calls_callee_id_users_id_fk" FOREIGN KEY ("callee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "direct_calls_open_conversation_unique" ON "direct_calls" USING btree ("conversation_id") WHERE "direct_calls"."status" IN ('ringing', 'active');--> statement-breakpoint
CREATE INDEX "direct_calls_open_caller_idx" ON "direct_calls" USING btree ("caller_id") WHERE "direct_calls"."status" IN ('ringing', 'active');--> statement-breakpoint
CREATE INDEX "direct_calls_open_callee_idx" ON "direct_calls" USING btree ("callee_id") WHERE "direct_calls"."status" IN ('ringing', 'active');--> statement-breakpoint
CREATE INDEX "direct_calls_maintenance_idx" ON "direct_calls" USING btree ("next_check_at");