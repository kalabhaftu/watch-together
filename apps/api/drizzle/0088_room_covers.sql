CREATE TABLE "room_covers" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"image" "bytea" NOT NULL,
	"size_bytes" integer NOT NULL,
	"revision" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_covers_size_check" CHECK ("room_covers"."size_bytes" BETWEEN 57 AND 524288 AND octet_length("room_covers"."image") = "room_covers"."size_bytes"),
	CONSTRAINT "room_covers_revision_check" CHECK ("room_covers"."revision" > 0)
);
--> statement-breakpoint
ALTER TABLE "room_covers" ADD CONSTRAINT "room_covers_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;