ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_anonymous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_credential_type_check" CHECK (
      ("users"."is_anonymous" AND "users"."email" IS NULL AND "users"."password_hash" IS NULL AND "users"."email_verified_at" IS NULL)
      OR (NOT "users"."is_anonymous" AND "users"."email" IS NOT NULL AND "users"."password_hash" IS NOT NULL)
    );