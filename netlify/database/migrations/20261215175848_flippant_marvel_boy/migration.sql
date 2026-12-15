CREATE TABLE "blocked_emails" (
	"email" text PRIMARY KEY,
	"reason" text DEFAULT 'Account access revoked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
