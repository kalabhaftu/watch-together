CREATE TABLE "room_queue_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"added_by_user_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"title" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_queue_suggestions" ADD CONSTRAINT "room_queue_suggestions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_queue_suggestions" ADD CONSTRAINT "room_queue_suggestions_member_fk" FOREIGN KEY ("room_id","added_by_user_id") REFERENCES "public"."room_members"("room_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_queue_suggestions_room_created_idx" ON "room_queue_suggestions" USING btree ("room_id","created_at");