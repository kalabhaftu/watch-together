ALTER TABLE "rooms" ADD COLUMN "buffering_pause_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "last_buffering_pause_at" timestamp with time zone;