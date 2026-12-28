ALTER TABLE "reserved_handles" ADD COLUMN "held_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "handle_fold" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_handle_fold_unique" UNIQUE("handle_fold");