ALTER TYPE "public"."auth_challenge_purpose" ADD VALUE 'change_email';--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD COLUMN "pending_email" varchar(320);