CREATE TABLE "media_comment_reactions" (
	"id" serial PRIMARY KEY,
	"comment_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_comments" (
	"id" serial PRIMARY KEY,
	"post_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"body" text NOT NULL,
	"image_key" text,
	"gif_url" text,
	"parent_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_follows" (
	"id" serial PRIMARY KEY,
	"follower_id" text NOT NULL,
	"following_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_posts" (
	"id" serial PRIMARY KEY,
	"author_id" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"media_key" text NOT NULL,
	"thumbnail_key" text,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_reactions" (
	"id" serial PRIMARY KEY,
	"post_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_reposts" (
	"id" serial PRIMARY KEY,
	"post_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "media_comment_reactions_unique" ON "media_comment_reactions" ("comment_id","user_id");--> statement-breakpoint
CREATE INDEX "media_comments_post_idx" ON "media_comments" ("post_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_follows_pair_unique" ON "media_follows" ("follower_id","following_id");--> statement-breakpoint
CREATE INDEX "media_follows_following_idx" ON "media_follows" ("following_id");--> statement-breakpoint
CREATE INDEX "media_posts_created_idx" ON "media_posts" ("created_at","id");--> statement-breakpoint
CREATE INDEX "media_posts_author_idx" ON "media_posts" ("author_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_reactions_post_user_unique" ON "media_reactions" ("post_id","user_id");--> statement-breakpoint
CREATE INDEX "media_reactions_post_idx" ON "media_reactions" ("post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_reposts_post_user_unique" ON "media_reposts" ("post_id","user_id");--> statement-breakpoint
CREATE INDEX "media_reposts_user_idx" ON "media_reposts" ("user_id","id");--> statement-breakpoint
ALTER TABLE "media_comment_reactions" ADD CONSTRAINT "media_comment_reactions_comment_id_media_comments_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "media_comments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media_comment_reactions" ADD CONSTRAINT "media_comment_reactions_user_id_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_post_id_media_posts_id_fkey" FOREIGN KEY ("post_id") REFERENCES "media_posts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_user_id_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_follows" ADD CONSTRAINT "media_follows_follower_id_profiles_user_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_follows" ADD CONSTRAINT "media_follows_following_id_profiles_user_id_fkey" FOREIGN KEY ("following_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_author_id_profiles_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_reactions" ADD CONSTRAINT "media_reactions_post_id_media_posts_id_fkey" FOREIGN KEY ("post_id") REFERENCES "media_posts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media_reactions" ADD CONSTRAINT "media_reactions_user_id_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("user_id");--> statement-breakpoint
ALTER TABLE "media_reposts" ADD CONSTRAINT "media_reposts_post_id_media_posts_id_fkey" FOREIGN KEY ("post_id") REFERENCES "media_posts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media_reposts" ADD CONSTRAINT "media_reposts_user_id_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("user_id");