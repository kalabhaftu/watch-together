CREATE TYPE "public"."room_targeted_invitation_status" AS ENUM('pending', 'accepted', 'declined', 'expired', 'revoked');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'room_invitation';--> statement-breakpoint
CREATE TABLE "room_targeted_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"inviter_id" uuid NOT NULL,
	"invitee_id" uuid NOT NULL,
	"status" "room_targeted_invitation_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "room_targeted_invitations_not_self_check" CHECK ("room_targeted_invitations"."inviter_id" <> "room_targeted_invitations"."invitee_id"),
	CONSTRAINT "room_targeted_invitations_expiry_after_creation_check" CHECK ("room_targeted_invitations"."expires_at" > "room_targeted_invitations"."created_at"),
	CONSTRAINT "room_targeted_invitations_pending_unresolved_check" CHECK (("room_targeted_invitations"."status" = 'pending' AND "room_targeted_invitations"."resolved_at" IS NULL) OR ("room_targeted_invitations"."status" <> 'pending' AND "room_targeted_invitations"."resolved_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "user_notification_preferences" ADD COLUMN "room_invitations_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "room_targeted_invitations" ADD CONSTRAINT "room_targeted_invitations_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_targeted_invitations" ADD CONSTRAINT "room_targeted_invitations_inviter_id_users_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_targeted_invitations" ADD CONSTRAINT "room_targeted_invitations_invitee_id_users_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_targeted_invitations_pending_unique" ON "room_targeted_invitations" USING btree ("room_id","invitee_id") WHERE "room_targeted_invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "room_targeted_invitations_invitee_status_created_idx" ON "room_targeted_invitations" USING btree ("invitee_id","status","created_at");--> statement-breakpoint
CREATE INDEX "room_targeted_invitations_room_status_created_idx" ON "room_targeted_invitations" USING btree ("room_id","status","created_at");
