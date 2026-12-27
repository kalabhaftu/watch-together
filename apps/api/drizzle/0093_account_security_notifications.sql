ALTER TYPE "public"."notification_kind" ADD VALUE 'account_password_changed';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'account_email_changed';--> statement-breakpoint
ALTER TABLE "user_notification_preferences" ADD COLUMN "account_security_enabled" boolean DEFAULT true NOT NULL;