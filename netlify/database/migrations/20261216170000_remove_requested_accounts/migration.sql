-- Permanently prevent the two requested accounts from signing up or logging in.
INSERT INTO "blocked_emails" ("email", "reason") VALUES
  ('jiyeri6476@pubtn.com', 'Account access revoked'),
  ('dabexoy591@romblad.com', 'Account access revoked')
ON CONFLICT ("email") DO NOTHING;

-- Remove all database-owned data for the two confirmed accounts.
DELETE FROM "media_comment_reactions"
WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820')
   OR "comment_id" IN (
     SELECT c."id" FROM "media_comments" c
     JOIN "media_posts" p ON p."id" = c."post_id"
     WHERE p."author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820')
   );
DELETE FROM "media_comments"
WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820')
   OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "media_reactions"
WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820')
   OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "media_reposts"
WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820')
   OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "media_posts" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "media_follows" WHERE "follower_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "following_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "classroom_members" WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "classroom_slides" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "classroom_documents" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "classroom_announcements" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "classroom_polls" WHERE "author_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820'));
DELETE FROM "classroom_classes" WHERE "owner_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "friendships" WHERE "requester_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "addressee_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "calls" WHERE "caller_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "callee_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "callee_id" LIKE '%e0fbff1b-13c3-499e-9f53-c0b09e918c12%' OR "callee_id" LIKE '%cfba1f25-db1d-41c8-8f93-505431f69820%';
DELETE FROM "messages" WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820') OR "room" LIKE '%e0fbff1b-13c3-499e-9f53-c0b09e918c12%' OR "room" LIKE '%cfba1f25-db1d-41c8-8f93-505431f69820%';
DELETE FROM "ai_usage" WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "live_sessions" WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
DELETE FROM "profiles" WHERE "user_id" IN ('e0fbff1b-13c3-499e-9f53-c0b09e918c12', 'cfba1f25-db1d-41c8-8f93-505431f69820');
