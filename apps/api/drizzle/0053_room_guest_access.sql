CREATE TABLE "room_guest_sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"invite_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "room_guest_sessions_token_hash_check" CHECK ("room_guest_sessions"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "room_guest_sessions_expiry_check" CHECK ("room_guest_sessions"."expires_at" > "room_guest_sessions"."created_at")
);
--> statement-breakpoint
ALTER TABLE "room_invites" ADD COLUMN "allow_guests" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "room_guest_sessions" ADD CONSTRAINT "room_guest_sessions_invite_id_room_invites_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."room_invites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_guest_sessions_invite_idx" ON "room_guest_sessions" USING btree ("invite_id");