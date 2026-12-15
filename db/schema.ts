import { pgTable, serial, text, timestamp, integer, date, index, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

// Public profile for each Jenteck account, refreshed whenever the user hits the API
export const profiles = pgTable("profiles", {
  userId: text("user_id").primaryKey(),
  name: text().notNull(),
  email: text().notNull(),
  lastSeen: timestamp("last_seen", { withTimezone: true }).defaultNow().notNull(),
});

// Email addresses that are permanently barred from creating or using a Jenteck account.
export const blockedEmails = pgTable("blocked_emails", {
  email: text().primaryKey(),
  reason: text().notNull().default("Account access revoked"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// A short-lived presence record shared by Jenteck Live and Media profiles.
// The browser refreshes lastHeartbeat while the peer-to-peer room is open.
export const liveSessions = pgTable("live_sessions", {
  userId: text("user_id").primaryKey().references(() => profiles.userId, { onDelete: "cascade" }),
  title: text().notNull(),
  peerId: text("peer_id").notNull(),
  lastHeartbeat: timestamp("last_heartbeat", { withTimezone: true }).defaultNow().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
});

// Messages for public rooms ("room:general") and direct messages ("dm:<idA>:<idB>")
export const messages = pgTable(
  "messages",
  {
    id: serial().primaryKey(),
    room: text().notNull(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    body: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("messages_room_id_idx").on(t.room, t.id)],
);

// Daily Jenteck AI Pro usage per account, used to cap Gemini costs
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: text("user_id").notNull(),
    day: date().notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const friendships = pgTable("friendships", {
  id: serial().primaryKey(),
  requesterId: text("requester_id").notNull(),
  addresseeId: text("addressee_id").notNull(),
  status: text().notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const calls = pgTable("calls", {
  id: serial().primaryKey(),
  callerId: text("caller_id").notNull(),
  calleeId: text("callee_id").notNull(),
  kind: text().notNull(),
  status: text().notNull().default("ringing"),
  offer: text(),
  answer: text(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Jenteck Media uses the existing Identity-backed profiles as its account relation.
export const mediaPosts = pgTable("media_posts", {
  id: serial().primaryKey(),
  authorId: text("author_id").notNull().references(() => profiles.userId),
  slug: text().notNull().unique(),
  type: text().notNull(),
  title: text().notNull(),
  description: text().notNull().default(""),
  tags: text().array().notNull().default([]),
  mediaKey: text("media_key").notNull(),
  thumbnailKey: text("thumbnail_key"),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("media_posts_created_idx").on(t.createdAt, t.id), index("media_posts_author_idx").on(t.authorId, t.id)]);

export const mediaReactions = pgTable("media_reactions", {
  id: serial().primaryKey(),
  postId: integer("post_id").notNull().references(() => mediaPosts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => profiles.userId),
  kind: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("media_reactions_post_user_unique").on(t.postId, t.userId), index("media_reactions_post_idx").on(t.postId)]);

export const mediaReposts = pgTable("media_reposts", {
  id: serial().primaryKey(),
  postId: integer("post_id").notNull().references(() => mediaPosts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => profiles.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("media_reposts_post_user_unique").on(t.postId, t.userId), index("media_reposts_user_idx").on(t.userId, t.id)]);

export const mediaFollows = pgTable("media_follows", {
  id: serial().primaryKey(),
  followerId: text("follower_id").notNull().references(() => profiles.userId),
  followingId: text("following_id").notNull().references(() => profiles.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("media_follows_pair_unique").on(t.followerId, t.followingId), index("media_follows_following_idx").on(t.followingId)]);

export const mediaComments = pgTable("media_comments", {
  id: serial().primaryKey(),
  postId: integer("post_id").notNull().references(() => mediaPosts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => profiles.userId),
  body: text().notNull(),
  imageKey: text("image_key"),
  gifUrl: text("gif_url"),
  parentId: integer("parent_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("media_comments_post_idx").on(t.postId, t.id)]);

export const mediaCommentReactions = pgTable("media_comment_reactions", {
  id: serial().primaryKey(),
  commentId: integer("comment_id").notNull().references(() => mediaComments.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => profiles.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("media_comment_reactions_unique").on(t.commentId, t.userId)]);

export const classroomClasses = pgTable("classroom_classes", {
  id: serial().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => profiles.userId),
  name: text().notNull(),
  subject: text().notNull().default(""),
  description: text().notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("classroom_classes_owner_idx").on(t.ownerId, t.id)]);

export const classroomMembers = pgTable("classroom_members", {
  id: serial().primaryKey(),
  classId: integer("class_id").notNull().references(() => classroomClasses.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => profiles.userId),
  status: text().notNull().default("invited"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("classroom_members_class_user_unique").on(t.classId, t.userId), index("classroom_members_user_idx").on(t.userId, t.status)]);

export const classroomSlides = pgTable("classroom_slides", {
  id: serial().primaryKey(),
  classId: integer("class_id").notNull().references(() => classroomClasses.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => profiles.userId),
  title: text().notNull(),
  content: text().notNull().default(""),
  position: integer().notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("classroom_slides_class_idx").on(t.classId, t.position)]);

export const classroomDocuments = pgTable("classroom_documents", {
  id: serial().primaryKey(),
  classId: integer("class_id").notNull().references(() => classroomClasses.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => profiles.userId),
  title: text().notNull(),
  content: text().notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("classroom_documents_class_idx").on(t.classId, t.id)]);

export const classroomAnnouncements = pgTable("classroom_announcements", {
  id: serial().primaryKey(),
  classId: integer("class_id").notNull().references(() => classroomClasses.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => profiles.userId),
  body: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("classroom_announcements_class_idx").on(t.classId, t.id)]);

export const classroomPolls = pgTable("classroom_polls", {
  id: serial().primaryKey(),
  classId: integer("class_id").notNull().references(() => classroomClasses.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => profiles.userId),
  question: text().notNull(),
  options: text().array().notNull().default([]),
  votes: text().notNull().default("{}"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("classroom_polls_class_idx").on(t.classId, t.id)]);
