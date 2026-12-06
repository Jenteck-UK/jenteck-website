CREATE TABLE "classroom_announcements" (
	"id" serial PRIMARY KEY,
	"class_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_classes" (
	"id" serial PRIMARY KEY,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_documents" (
	"id" serial PRIMARY KEY,
	"class_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"title" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_members" (
	"id" serial PRIMARY KEY,
	"class_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'invited' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_polls" (
	"id" serial PRIMARY KEY,
	"class_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"question" text NOT NULL,
	"options" text[] DEFAULT '{}'::text[] NOT NULL,
	"votes" text DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_slides" (
	"id" serial PRIMARY KEY,
	"class_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"title" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "classroom_announcements_class_idx" ON "classroom_announcements" ("class_id","id");--> statement-breakpoint
CREATE INDEX "classroom_classes_owner_idx" ON "classroom_classes" ("owner_id","id");--> statement-breakpoint
CREATE INDEX "classroom_documents_class_idx" ON "classroom_documents" ("class_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "classroom_members_class_user_unique" ON "classroom_members" ("class_id","user_id");--> statement-breakpoint
CREATE INDEX "classroom_members_user_idx" ON "classroom_members" ("user_id","status");--> statement-breakpoint
CREATE INDEX "classroom_polls_class_idx" ON "classroom_polls" ("class_id","id");--> statement-breakpoint
CREATE INDEX "classroom_slides_class_idx" ON "classroom_slides" ("class_id","position");--> statement-breakpoint
ALTER TABLE "classroom_announcements" ADD CONSTRAINT "classroom_announcements_class_id_classroom_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classroom_classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "classroom_announcements" ADD CONSTRAINT "classroom_announcements_author_id_profiles_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "classroom_classes" ADD CONSTRAINT "classroom_classes_owner_id_profiles_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "classroom_documents" ADD CONSTRAINT "classroom_documents_class_id_classroom_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classroom_classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "classroom_documents" ADD CONSTRAINT "classroom_documents_author_id_profiles_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_class_id_classroom_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classroom_classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_user_id_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "classroom_polls" ADD CONSTRAINT "classroom_polls_class_id_classroom_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classroom_classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "classroom_polls" ADD CONSTRAINT "classroom_polls_author_id_profiles_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "classroom_slides" ADD CONSTRAINT "classroom_slides_class_id_classroom_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classroom_classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "classroom_slides" ADD CONSTRAINT "classroom_slides_author_id_profiles_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("user_id");