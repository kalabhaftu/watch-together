CREATE TYPE "public"."room_member_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TABLE "room_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"max_uses" smallint NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "room_invites_token_hash_format_check" CHECK ("room_invites"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "room_invites_expiry_after_creation_check" CHECK ("room_invites"."expires_at" > "room_invites"."created_at"),
	CONSTRAINT "room_invites_uses_within_limit_check" CHECK ("room_invites"."max_uses" BETWEEN 1 AND 50 AND "room_invites"."uses" BETWEEN 0 AND "room_invites"."max_uses")
);
--> statement-breakpoint
CREATE TABLE "room_members" (
	"room_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "room_member_role" DEFAULT 'member' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_members_room_id_user_id_pk" PRIMARY KEY("room_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rooms_name_not_blank_check" CHECK (length(trim("rooms"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_invites_token_hash_unique" ON "room_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "room_invites_room_created_idx" ON "room_invites" USING btree ("room_id","created_at");--> statement-breakpoint
CREATE INDEX "room_members_user_joined_idx" ON "room_members" USING btree ("user_id","joined_at");--> statement-breakpoint
CREATE INDEX "room_members_room_joined_idx" ON "room_members" USING btree ("room_id","joined_at");--> statement-breakpoint
CREATE UNIQUE INDEX "room_members_one_owner_unique" ON "room_members" USING btree ("room_id") WHERE "room_members"."role" = 'owner';--> statement-breakpoint
CREATE INDEX "rooms_owner_created_idx" ON "rooms" USING btree ("owner_id","created_at");