CREATE TABLE "room_message_pins" (
	"room_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"pinned_by" uuid,
	"pinned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_message_pins_room_id_message_id_pk" PRIMARY KEY("room_id","message_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "room_messages_room_id_id_unique" ON "room_messages" USING btree ("room_id","id");--> statement-breakpoint
ALTER TABLE "room_message_pins" ADD CONSTRAINT "room_message_pins_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_message_pins" ADD CONSTRAINT "room_message_pins_pinned_by_users_id_fk" FOREIGN KEY ("pinned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_message_pins" ADD CONSTRAINT "room_message_pins_room_message_fk" FOREIGN KEY ("room_id","message_id") REFERENCES "public"."room_messages"("room_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_message_pins_message_unique" ON "room_message_pins" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "room_message_pins_room_pinned_at_idx" ON "room_message_pins" USING btree ("room_id","pinned_at");--> statement-breakpoint
