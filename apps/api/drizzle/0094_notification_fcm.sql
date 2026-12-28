CREATE TABLE "notification_fcm_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"encrypted_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_fcm_devices_hash_length_check" CHECK (char_length("notification_fcm_devices"."token_hash") = 64)
);
--> statement-breakpoint
CREATE TABLE "notification_fcm_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"dedupe_bucket" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	CONSTRAINT "notification_fcm_outbox_attempts_range_check" CHECK ("notification_fcm_outbox"."attempts" >= 0 AND "notification_fcm_outbox"."attempts" <= 8),
	CONSTRAINT "notification_fcm_outbox_terminal_check" CHECK (NOT ("notification_fcm_outbox"."sent_at" IS NOT NULL AND "notification_fcm_outbox"."failed_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "notification_fcm_devices" ADD CONSTRAINT "notification_fcm_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_fcm_outbox" ADD CONSTRAINT "notification_fcm_outbox_notification_id_user_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."user_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_fcm_outbox" ADD CONSTRAINT "notification_fcm_outbox_device_id_notification_fcm_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."notification_fcm_devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_fcm_devices_token_hash_unique" ON "notification_fcm_devices" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "notification_fcm_devices_user_updated_idx" ON "notification_fcm_devices" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_fcm_outbox_device_notification_bucket_unique" ON "notification_fcm_outbox" USING btree ("device_id","notification_id","dedupe_bucket");--> statement-breakpoint
CREATE INDEX "notification_fcm_outbox_available_idx" ON "notification_fcm_outbox" USING btree ("available_at","created_at","claimed_at");
--> statement-breakpoint
-- Queue within the notification transaction, including writes by the media worker.
CREATE FUNCTION enqueue_notification_fcm() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.read_at IS NOT NULL OR NEW.unread_count <= 0 THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NOT (NEW.unread_count > OLD.unread_count
      OR (OLD.read_at IS NOT NULL AND NEW.read_at IS NULL)) THEN
      RETURN NEW;
    END IF;
  END IF;
  INSERT INTO notification_fcm_outbox (notification_id, device_id, dedupe_bucket)
    SELECT NEW.id, device.id, date_trunc('minute', NEW.updated_at)
    FROM notification_fcm_devices AS device
    WHERE device.user_id = NEW.user_id
    ON CONFLICT (device_id, notification_id, dedupe_bucket) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER user_notifications_enqueue_fcm
AFTER INSERT OR UPDATE OF updated_at, unread_count, read_at ON user_notifications
FOR EACH ROW EXECUTE FUNCTION enqueue_notification_fcm();
