CREATE TABLE "profile_photos" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"storage_key" varchar(128) NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_photos_size_range_check" CHECK ("profile_photos"."size_bytes" BETWEEN 57 AND 524288),
	CONSTRAINT "profile_photos_sha256_format_check" CHECK ("profile_photos"."sha256" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "profile_photos_storage_key_format_check" CHECK ("profile_photos"."storage_key" ~ '^[0-9a-f-]{36}/profile-photos/[0-9a-f-]{36}\.png$')
);
--> statement-breakpoint
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "profile_photos_storage_key_unique" ON "profile_photos" USING btree ("storage_key");
