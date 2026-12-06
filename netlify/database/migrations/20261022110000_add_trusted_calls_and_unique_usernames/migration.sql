CREATE UNIQUE INDEX "profiles_name_lower_unique" ON "profiles" (lower("name"));
--> statement-breakpoint
CREATE UNIQUE INDEX "friendships_pair_unique" ON "friendships" (least("requester_id", "addressee_id"), greatest("requester_id", "addressee_id"));
--> statement-breakpoint
CREATE INDEX "calls_participants_idx" ON "calls" ("caller_id", "callee_id", "id");
