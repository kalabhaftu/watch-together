CREATE INDEX "admin_browser_terminations_audit_order_idx" ON "admin_browser_terminations" USING btree ("requested_at","id");--> statement-breakpoint
CREATE INDEX "admin_media_storage_limit_audit_order_idx" ON "admin_media_storage_limit_audit" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "admin_user_session_revocations_audit_order_idx" ON "admin_user_session_revocations" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "admin_feature_flag_events_audit_order_idx" ON "admin_feature_flag_events" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "admin_room_suspension_events_audit_order_idx" ON "admin_room_suspension_events" USING btree ("created_at","id");