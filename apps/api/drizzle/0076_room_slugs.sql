CREATE TABLE "room_slugs" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"slug" varchar(48) NOT NULL,
	CONSTRAINT "room_slugs_slug_check" CHECK (length("room_slugs"."slug") BETWEEN 3 AND 48 AND "room_slugs"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
ALTER TABLE "room_slugs" ADD CONSTRAINT "room_slugs_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "room_slugs_slug_unique" ON "room_slugs" USING btree ("slug");