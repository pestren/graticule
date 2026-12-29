DROP INDEX "activity_actor_created";--> statement-breakpoint
DROP INDEX "audit_actor_created";--> statement-breakpoint
DROP INDEX "collections_owner";--> statement-breakpoint
DROP INDEX "maps_owner_created";--> statement-breakpoint
DROP INDEX "maps_type_created_ready";--> statement-breakpoint
DROP INDEX "maps_created_ready";--> statement-breakpoint
DROP INDEX "notifications_user_created";--> statement-breakpoint
DROP INDEX "saves_map_created";--> statement-breakpoint
DROP INDEX "saves_user_created";--> statement-breakpoint
CREATE INDEX "activity_actor_created" ON "activity" USING btree ("actor_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "audit_actor_created" ON "audit_log" USING btree ("actor_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "collections_owner" ON "collections" USING btree ("owner_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "maps_owner_created" ON "maps" USING btree ("owner_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "maps_type_created_ready" ON "maps" USING btree ("type","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST) WHERE "maps"."status" = 'ready' and "maps"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "maps_created_ready" ON "maps" USING btree ("created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST) WHERE "maps"."status" = 'ready' and "maps"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "notifications_user_created" ON "notifications" USING btree ("user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "saves_map_created" ON "saves" USING btree ("map_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "saves_user_created" ON "saves" USING btree ("user_id","created_at" DESC NULLS FIRST);