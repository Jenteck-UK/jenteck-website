INSERT INTO "blocked_emails" ("email", "reason") VALUES
	('pomakes205@diycharm.com', 'Account access revoked'),
	('heniho824@mitsibishi.com', 'Account access revoked')
ON CONFLICT ("email") DO NOTHING;

-- Remove all database-owned data for the two confirmed accounts.
DELETE FROM "media_comment_reactions" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "comment_id" IN (SELECT c."id" FROM "media_comments" c JOIN "media_posts" p ON p."id" = c."post_id" WHERE p."author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "media_comments" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "media_reactions" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "media_reposts" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "post_id" IN (SELECT "id" FROM "media_posts" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "media_posts" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "media_follows" WHERE "follower_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "following_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "classroom_members" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "classroom_slides" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "classroom_documents" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "classroom_announcements" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "classroom_polls" WHERE "author_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "class_id" IN (SELECT "id" FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3'));
DELETE FROM "classroom_classes" WHERE "owner_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "friendships" WHERE "requester_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "addressee_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "calls" WHERE "caller_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "callee_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "callee_id" LIKE '%de768d20-3e75-4fbc-9093-5a6c44fd72d2%' OR "callee_id" LIKE '%7b32212f-1a2c-4695-b3a2-6476f63771f3%';
DELETE FROM "messages" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3') OR "room" LIKE '%de768d20-3e75-4fbc-9093-5a6c44fd72d2%' OR "room" LIKE '%7b32212f-1a2c-4695-b3a2-6476f63771f3%';
DELETE FROM "ai_usage" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "live_sessions" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
DELETE FROM "profiles" WHERE "user_id" IN ('de768d20-3e75-4fbc-9093-5a6c44fd72d2', '7b32212f-1a2c-4695-b3a2-6476f63771f3');
