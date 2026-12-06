CREATE TABLE IF NOT EXISTS "live_sessions" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "profiles"("user_id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "peer_id" text NOT NULL,
  "last_heartbeat" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL
);
