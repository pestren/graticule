CREATE TABLE "search_people" (
	"term" text NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "search_people_term_hour_user_id_pk" PRIMARY KEY("term","hour","user_id")
);
--> statement-breakpoint
ALTER TABLE "maps" ADD COLUMN "topics" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "search_people" ADD CONSTRAINT "search_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "search_people_hour" ON "search_people" USING btree ("hour");--> statement-breakpoint
CREATE INDEX "maps_topics" ON "maps" USING gin ("topics");--> statement-breakpoint
ALTER TABLE "maps" ADD CONSTRAINT "maps_topics_max3" CHECK (cardinality("maps"."topics") <= 3);