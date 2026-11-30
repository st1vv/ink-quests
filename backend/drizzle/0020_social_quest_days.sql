CREATE TABLE "social_quest_days" (
	"day" date NOT NULL,
	"quest_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_quest_days_day_quest_id_pk" PRIMARY KEY("day","quest_id")
);
--> statement-breakpoint
ALTER TABLE "social_quest_days" ADD CONSTRAINT "social_quest_days_quest_id_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."quests"("id") ON DELETE no action ON UPDATE no action;