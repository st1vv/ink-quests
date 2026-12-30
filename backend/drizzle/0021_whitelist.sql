CREATE TABLE "gtd_codes" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(16) NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"used_at" timestamp with time zone,
	"entry_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gtd_codes_code_unique" UNIQUE("code"),
	CONSTRAINT "gtd_codes_entryId_unique" UNIQUE("entry_id")
);
--> statement-breakpoint
CREATE TABLE "whitelist_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"mint_address" varchar(42) NOT NULL,
	"comment_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whitelist_entries_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "whitelist_entries_commentUrl_unique" UNIQUE("comment_url")
);
--> statement-breakpoint
CREATE TABLE "whitelist_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"post_url" text,
	"is_open" boolean DEFAULT false NOT NULL,
	"opened_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gtd_codes" ADD CONSTRAINT "gtd_codes_entry_id_whitelist_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."whitelist_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whitelist_entries" ADD CONSTRAINT "whitelist_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;