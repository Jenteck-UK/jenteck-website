import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/index.js";
import { calls, liveSessions, mediaComments, mediaCommentReactions, mediaFollows, mediaPosts, mediaReactions, mediaReposts, messages, profiles } from "../../db/schema.js";
import { requireAccount } from "../../lib/account.js";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const files = getStore({ name: "jenteck-media", consistency: "strong" });
const chunks = getStore({ name: "jenteck-media-chunks", consistency: "strong" });
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_VIDEO = 500 * 1024 * 1024;
const MAX_TEXT = 4000;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const videoTypes = new Set(["video/mp4", "video/webm", "video/quicktime"]);

function clean(value: unknown, max = MAX_TEXT) {
  return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max) : "";
}
function cursorOf(date: Date | string, id: number) { return Buffer.from(`${new Date(date).toISOString()}|${id}`).toString("base64url"); }
function readCursor(value: string | null) {
  if (!value) return null;
  try { const [date, id] = Buffer.from(value, "base64url").toString().split("|"); const n = Number(id); return date && Number.isInteger(n) ? { date: new Date(date), id: n } : null; } catch { return null; }
}
function tags(value: unknown) { return Array.isArray(value) ? value.map((tag) => clean(tag, 32).replace(/^#/, "")).filter(Boolean).slice(0, 12) : []; }
function validType(type: string, mime: string) { return (type === "image" && imageTypes.has(mime)) || ((type === "video" || type === "reel") && videoTypes.has(mime)); }
function mimeFromKey(key: string) { const ext = key.toLowerCase().split(".").pop(); return ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" } as Record<string, string>)[ext ?? ""] ?? "application/octet-stream"; }

async function profileMap(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await db.select({ id: profiles.userId, name: profiles.name }).from(profiles).where(inArray(profiles.userId, ids));
  return new Map(rows.map((row) => [row.id, row.name]));
}
async function shapePosts(rows: any[], accountId: string) {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [reactionRows, repostRows, followRows, names, liveRows] = await Promise.all([
    db.select().from(mediaReactions).where(inArray(mediaReactions.postId, ids)),
    db.select().from(mediaReposts).where(inArray(mediaReposts.postId, ids)),
    db.select().from(mediaFollows).where(eq(mediaFollows.followerId, accountId)),
    profileMap(rows.map((row) => row.authorId)),
    db.select().from(liveSessions).where(inArray(liveSessions.userId, rows.map((row) => row.authorId))),
  ]);
  const liveByUser = new Map(liveRows.filter((row) => Date.now() - new Date(row.lastHeartbeat).getTime() < 45_000).map((row) => [row.userId, row]));
  return rows.map((post) => {
    const reactions = reactionRows.filter((r) => r.postId === post.id);
    const mine = reactions.find((r) => r.userId === accountId);
    const live = liveByUser.get(post.authorId);
    return { ...post, authorName: names.get(post.authorId) ?? "Jenteck user", mediaUrl: `/api/media/assets/${post.mediaKey}`, thumbnailUrl: post.thumbnailKey ? `/api/media/assets/${post.thumbnailKey}` : null, likes: reactions.filter((r) => r.kind === "like").length, dislikes: reactions.filter((r) => r.kind === "dislike").length, myReaction: mine?.kind ?? null, reposts: repostRows.filter((r) => r.postId === post.id).length, reposted: repostRows.some((r) => r.postId === post.id && r.userId === accountId), followingAuthor: followRows.some((f) => f.followingId === post.authorId), authorLive: live ? { title: live.title, url: `/Live/${encodeURIComponent(post.authorId)}/` } : null, nextCursor: cursorOf(post.createdAt, post.id) };
  });
}

function liveIsFresh(row: any) { return row && Date.now() - new Date(row.lastHeartbeat).getTime() < 45_000; }
async function getPost(idOrSlug: string) {
  const numeric = Number(idOrSlug);
  const [post] = await db.select().from(mediaPosts).where(Number.isInteger(numeric) && numeric > 0 ? eq(mediaPosts.id, numeric) : eq(mediaPosts.slug, idOrSlug)).limit(1);
  return post;
}
async function requirePost(idOrSlug: string) { const post = await getPost(idOrSlug); return post ?? null; }

async function saveMultipartFile(req: Request, max: number, allowed: Set<string>) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Choose a file.");
  if (!allowed.has(file.type) || file.size > max || file.size === 0) throw new Error("That file type or size is not supported.");
  const key = `${randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  await files.set(key, await file.arrayBuffer());
  return { key, file };
}

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const action = url.pathname.replace(/^\/api\/media\/?/, "");
  const account = await requireAccount();
  if (!account) return json({ error: "Please sign in to use Jenteck Media." }, 401);
  if (action.startsWith("assets/")) {
    const key = decodeURIComponent(action.slice(7));
    if (!/^[a-zA-Z0-9._/-]+$/.test(key)) return new Response("Not found", { status: 404 });
    const blob = await files.get(key, { type: "arrayBuffer" });
    if (!blob) return new Response("Not found", { status: 404 });
    const [post] = await db.select({ mime: mediaPosts.mimeType }).from(mediaPosts).where(or(eq(mediaPosts.mediaKey, key), eq(mediaPosts.thumbnailKey, key))).limit(1);
    return new Response(blob, { headers: { "Content-Type": post?.mime ?? mimeFromKey(key), "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  }
  try {
    if (req.method === "GET" && (action === "feed" || action === "reels" || action === "following")) {
      const cursor = readCursor(url.searchParams.get("cursor"));
      const typeFilter = action === "reels" ? eq(mediaPosts.type, "reel") : action === "feed" ? undefined : sql`${mediaPosts.authorId} IN (SELECT following_id FROM media_follows WHERE follower_id = ${account.id})`;
      const where = cursor ? and(typeFilter, or(lt(mediaPosts.createdAt, cursor.date), and(eq(mediaPosts.createdAt, cursor.date), lt(mediaPosts.id, cursor.id)))) : typeFilter;
      const rows = await db.select().from(mediaPosts).where(where).orderBy(desc(mediaPosts.createdAt), desc(mediaPosts.id)).limit(15);
      return json({ posts: await shapePosts(rows, account.id), hasMore: rows.length === 15 });
    }
    if (req.method === "GET" && action.startsWith("post/")) {
      const post = await requirePost(action.slice(5));
      if (!post) return json({ error: "Post not found." }, 404);
      return json({ post: (await shapePosts([post], account.id))[0] });
    }
    if (req.method === "GET" && action.startsWith("profile/")) {
      const userId = decodeURIComponent(action.slice(8));
      const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
      if (!profile) return json({ error: "Profile not found." }, 404);
      const [posts, followers, following, follows, session] = await Promise.all([
        db.select().from(mediaPosts).where(eq(mediaPosts.authorId, userId)).orderBy(desc(mediaPosts.createdAt), desc(mediaPosts.id)).limit(30),
        db.select({ id: mediaFollows.id }).from(mediaFollows).where(eq(mediaFollows.followingId, userId)),
        db.select({ id: mediaFollows.id }).from(mediaFollows).where(eq(mediaFollows.followerId, userId)),
        db.select({ id: mediaFollows.id }).from(mediaFollows).where(and(eq(mediaFollows.followerId, account.id), eq(mediaFollows.followingId, userId))),
        db.select().from(liveSessions).where(eq(liveSessions.userId, userId)).limit(1),
      ]);
      const live = liveIsFresh(session[0]) ? { title: session[0].title, url: `/Live/${encodeURIComponent(userId)}/` } : null;
      return json({ profile: { id: profile.userId, name: profile.name, followers: followers.length, following: following.length, isFollowing: follows.length > 0, isSelf: profile.userId === account.id, live }, posts: await shapePosts(posts, account.id) });
    }
    if (req.method === "GET" && action.startsWith("live/frame/")) {
      const userId = clean(decodeURIComponent(action.slice(11)), 120);
      if (!userId) return new Response("Not found", { status: 404 });
      const frame = await files.get(`live-frame/${userId}`, { type: "arrayBuffer" });
      if (!frame) return new Response("Not found", { status: 404 });
      return new Response(frame, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (action === "live/status" && req.method === "GET") {
      const userId = clean(url.searchParams.get("userId"), 120);
      const [profile] = await db.select({ id: profiles.userId, name: profiles.name }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
      const [session] = await db.select().from(liveSessions).where(eq(liveSessions.userId, userId)).limit(1);
      const current = session;
      return json({ live: !!profile && !!liveIsFresh(current), session: profile && liveIsFresh(current) ? { title: current.title, name: profile.name, url: `/Live/${encodeURIComponent(userId)}/` } : null });
    }
    if (action === "live/list" && req.method === "GET") {
      const [sessions, profileRows] = await Promise.all([
        db.select().from(liveSessions),
        db.select({ id: profiles.userId, name: profiles.name }).from(profiles),
      ]);
      const names = new Map(profileRows.map((profile) => [profile.id, profile.name]));
      const streams = sessions
        .filter((session) => liveIsFresh(session) && names.has(session.userId))
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .map((session) => ({
          userId: session.userId,
          name: names.get(session.userId),
          title: session.title,
          url: `/Live/${encodeURIComponent(session.userId)}/`,
          startedAt: session.startedAt,
        }));
      return json({ streams });
    }
    if (action === "live/start" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const title = clean(body.title, 100) || `${account.name} is live`;
      const sessionId = clean(body.sessionId || body.peerId, 180) || randomUUID();
      const roomKey = `live:${account.id}`;
      await Promise.all([
        db.insert(liveSessions).values({ userId: account.id, title, peerId: sessionId }).onConflictDoUpdate({
          target: liveSessions.userId,
          set: { title, peerId: sessionId, lastHeartbeat: sql`now()`, startedAt: sql`now()` },
        }),
        db.delete(calls).where(eq(calls.calleeId, roomKey)),
        db.delete(messages).where(eq(messages.room, roomKey)),
      ]);
      return json({ ok: true, sessionId, url: `/Live/${encodeURIComponent(account.id)}/` });
    }
    if (action === "live/heartbeat" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const roomKey = `live:${account.id}`;
      const after = Number(body.after ?? 0);
      const updates: Promise<unknown>[] = [
        db.update(liveSessions).set({ lastHeartbeat: sql`now()` }).where(eq(liveSessions.userId, account.id)),
      ];
      if (typeof body.frame === "string" && body.frame.startsWith("data:image/jpeg;base64,")) {
        const b64 = body.frame.slice("data:image/jpeg;base64,".length);
        if (b64.length > 0 && b64.length < 350_000) {
          updates.push(files.set(`live-frame/${account.id}`, Buffer.from(b64, "base64")));
        }
      }
      if (Array.isArray(body.answers)) {
        for (const item of body.answers.slice(0, 12)) {
          const id = Number(item?.id);
          const answer = typeof item?.answer === "string" ? item.answer.slice(0, 20_000) : "";
          if (Number.isInteger(id) && id > 0 && answer) {
            updates.push(
              db.update(calls).set({ answer, status: "connected" }).where(and(eq(calls.id, id), eq(calls.calleeId, roomKey))),
            );
          }
        }
      }
      await Promise.all(updates);
      const [signalRows, chatRows] = await Promise.all([
        db.select().from(calls).where(eq(calls.calleeId, roomKey)).orderBy(asc(calls.id)),
        db
          .select()
          .from(messages)
          .where(after > 0 ? and(eq(messages.room, roomKey), gt(messages.id, after)) : eq(messages.room, roomKey))
          .orderBy(asc(messages.id))
          .limit(100),
      ]);
      const now = Date.now();
      const freshSignals = signalRows.filter((row) => now - new Date(row.createdAt).getTime() < 20_000);
      const staleIds = signalRows.filter((row) => now - new Date(row.createdAt).getTime() >= 20_000).map((r) => r.id);
      if (staleIds.length) {
        await db.delete(calls).where(inArray(calls.id, staleIds));
      }
      const uniqueViewers = new Set(freshSignals.map((r) => r.callerId));
      const offers = freshSignals
        .filter((r) => r.status === "ringing" && r.offer && !r.answer)
        .map((r) => ({ id: r.id, viewerId: r.callerId, name: r.kind, offer: r.offer }));
      return json({
        ok: true,
        viewers: uniqueViewers.size,
        offers,
        messages: chatRows.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.userName,
          body: m.body,
          host: m.userId === account.id,
          createdAt: m.createdAt,
        })),
      });
    }
    if (action === "live/room" && req.method === "GET") {
      const hostId = clean(url.searchParams.get("userId"), 120);
      const viewerId = clean(url.searchParams.get("viewerId"), 120);
      const after = Number(url.searchParams.get("after") ?? 0);
      if (!hostId) return json({ error: "Missing host userId." }, 400);
      const [[profile], [session]] = await Promise.all([
        db.select({ id: profiles.userId, name: profiles.name }).from(profiles).where(eq(profiles.userId, hostId)).limit(1),
        db.select().from(liveSessions).where(eq(liveSessions.userId, hostId)).limit(1),
      ]);
      if (!profile || !liveIsFresh(session)) {
        return json({ live: false, session: null, signal: null, messages: [] });
      }
      const roomKey = `live:${hostId}`;
      const callerKey = viewerId ? `live-viewer:${viewerId}` : "";
      if (callerKey) {
        const [existing] = await db
          .select()
          .from(calls)
          .where(and(eq(calls.calleeId, roomKey), eq(calls.callerId, callerKey)))
          .orderBy(desc(calls.id))
          .limit(1);
        if (existing) {
          await db.update(calls).set({ createdAt: sql`now()` }).where(eq(calls.id, existing.id));
        } else {
          await db.insert(calls).values({
            callerId: callerKey,
            calleeId: roomKey,
            kind: account.name,
            status: "watching",
          });
        }
      }
      const [signalRows, chatRows] = await Promise.all([
        db.select().from(calls).where(eq(calls.calleeId, roomKey)).orderBy(desc(calls.id)),
        db
          .select()
          .from(messages)
          .where(after > 0 ? and(eq(messages.room, roomKey), gt(messages.id, after)) : eq(messages.room, roomKey))
          .orderBy(asc(messages.id))
          .limit(100),
      ]);
      const now = Date.now();
      const freshSignals = signalRows.filter((row) => now - new Date(row.createdAt).getTime() < 20_000);
      const uniqueViewers = new Set(freshSignals.map((r) => r.callerId));
      const mySignal = callerKey ? freshSignals.find((r) => r.callerId === callerKey) ?? null : null;
      return json({
        live: true,
        session: {
          userId: hostId,
          name: profile.name,
          title: session.title,
          sessionId: session.peerId,
          startedAt: session.startedAt,
          viewers: uniqueViewers.size,
          frameUrl: `/api/media/live/frame/${encodeURIComponent(hostId)}?t=${new Date(session.lastHeartbeat).getTime()}`,
        },
        signal: mySignal ? { id: mySignal.id, status: mySignal.status, answer: mySignal.answer } : null,
        messages: chatRows.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.userName,
          body: m.body,
          host: m.userId === hostId,
          createdAt: m.createdAt,
        })),
      });
    }
    if (action === "live/signal" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const hostId = clean(body.userId, 120);
      const viewerId = clean(body.viewerId, 120);
      const offer = typeof body.offer === "string" ? body.offer.slice(0, 20_000) : "";
      if (!hostId || !viewerId || !offer) return json({ error: "Invalid live signal." }, 400);
      const [session] = await db.select().from(liveSessions).where(eq(liveSessions.userId, hostId)).limit(1);
      if (!liveIsFresh(session)) return json({ error: "This broadcast is not currently live." }, 404);
      const roomKey = `live:${hostId}`;
      const callerKey = `live-viewer:${viewerId}`;
      await db.delete(calls).where(and(eq(calls.calleeId, roomKey), eq(calls.callerId, callerKey)));
      const [row] = await db
        .insert(calls)
        .values({
          callerId: callerKey,
          calleeId: roomKey,
          kind: account.name,
          status: "ringing",
          offer,
          answer: null,
        })
        .returning();
      return json({ ok: true, signalId: row.id });
    }
    if (action === "live/chat" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const hostId = clean(body.userId, 120);
      const text = clean(body.body, 300);
      if (!hostId || !text) return json({ error: "Enter a message." }, 400);
      const [session] = await db.select().from(liveSessions).where(eq(liveSessions.userId, hostId)).limit(1);
      if (!liveIsFresh(session)) return json({ error: "Stream is offline." }, 404);
      const [msg] = await db
        .insert(messages)
        .values({
          room: `live:${hostId}`,
          userId: account.id,
          userName: account.name,
          body: text,
        })
        .returning();
      return json(
        {
          message: {
            id: msg.id,
            userId: msg.userId,
            name: msg.userName,
            body: msg.body,
            host: msg.userId === hostId,
            createdAt: msg.createdAt,
          },
        },
        201,
      );
    }
    if (action === "live/leave" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const hostId = clean(body.userId, 120);
      const viewerId = clean(body.viewerId, 120);
      if (hostId && viewerId) {
        await db.delete(calls).where(and(eq(calls.calleeId, `live:${hostId}`), eq(calls.callerId, `live-viewer:${viewerId}`)));
      }
      return json({ ok: true });
    }
    if (action === "live/stop" && req.method === "POST") {
      const roomKey = `live:${account.id}`;
      await Promise.all([
        db.delete(liveSessions).where(eq(liveSessions.userId, account.id)),
        db.delete(calls).where(eq(calls.calleeId, roomKey)),
        db.delete(messages).where(eq(messages.room, roomKey)),
        files.delete(`live-frame/${account.id}`).catch(() => {}),
      ]);
      return json({ ok: true });
    }
    if (req.method === "POST" && action === "upload") {
      const form = await req.formData();
      const type = clean(form.get("type"), 10); const file = form.get("file");
      if (!(file instanceof File) || !validType(type, file.type)) return json({ error: "Choose a supported image or video format." }, 400);
      const max = type === "image" ? MAX_IMAGE : MAX_VIDEO;
      if (file.size > max || file.size === 0) return json({ error: `Files are limited to ${type === "image" ? "5 MB" : "500 MB"}.` }, 400);
      const key = `${account.id}/${randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      await files.set(key, await file.arrayBuffer());
      const title = clean(form.get("title"), 160); if (!title) return json({ error: "Add a title." }, 400);
      const [post] = await db.insert(mediaPosts).values({ authorId: account.id, slug: randomUUID(), type, title, description: clean(form.get("description")), tags: tags(form.get("tags")?.toString().split(",")), mediaKey: key, mimeType: file.type, sizeBytes: file.size }).returning();
      return json({ post: (await shapePosts([post], account.id))[0] }, 201);
    }
    if (req.method === "POST" && action === "upload-chunk") {
      const form = await req.formData(); const file = form.get("file"); const uploadId = clean(form.get("uploadId"), 80); const chunk = Number(form.get("chunk"));
      if (!(file instanceof File) || file.size > 5 * 1024 * 1024 || !/^[a-zA-Z0-9_-]{20,80}$/.test(uploadId) || !Number.isInteger(chunk) || chunk < 0) return json({ error: "Invalid upload chunk." }, 400);
      await chunks.set(`${account.id}/${uploadId}/${chunk}`, await file.arrayBuffer()); return json({ ok: true });
    }
    if (req.method === "POST" && action === "finalize-upload") {
      const body = await req.json().catch(() => ({})); const uploadId = clean(body.uploadId, 80); const count = Number(body.chunks); const size = Number(body.size); const type = clean(body.type, 10); const mime = clean(body.mime, 80);
      if (!/^[a-zA-Z0-9_-]{20,80}$/.test(uploadId) || !Number.isInteger(count) || count < 1 || count > 150 || !Number.isInteger(size) || size < 1 || size > MAX_VIDEO || !validType(type, mime)) return json({ error: "Invalid upload." }, 400);
      const pieces: ArrayBuffer[] = []; let total = 0;
      for (let i = 0; i < count; i++) { const piece = await chunks.get(`${account.id}/${uploadId}/${i}`, { type: "arrayBuffer" }); if (!piece) return json({ error: "An upload chunk is missing." }, 400); pieces.push(piece); total += piece.byteLength; }
      if (total !== size) return json({ error: "Upload size verification failed." }, 400);
      const all = new Uint8Array(total); let at = 0; for (const piece of pieces) { all.set(new Uint8Array(piece), at); at += piece.byteLength; }
      const key = `${account.id}/${randomUUID()}.media`; await files.set(key, all);
      const title = clean(body.title, 160); if (!title) return json({ error: "Add a title." }, 400);
      const [post] = await db.insert(mediaPosts).values({ authorId: account.id, slug: randomUUID(), type, title, description: clean(body.description), tags: tags(body.tags), mediaKey: key, mimeType: mime, sizeBytes: size }).returning();
      return json({ post: (await shapePosts([post], account.id))[0] }, 201);
    }
    if (req.method === "POST" && action === "react") {
      const body = await req.json().catch(() => ({})); const post = await requirePost(String(body.post ?? "")); if (!post) return json({ error: "Post not found." }, 404);
      const kind = body.kind === "like" || body.kind === "dislike" ? body.kind : null;
      if (!kind) await db.delete(mediaReactions).where(and(eq(mediaReactions.postId, post.id), eq(mediaReactions.userId, account.id)));
      else await db.insert(mediaReactions).values({ postId: post.id, userId: account.id, kind }).onConflictDoUpdate({ target: [mediaReactions.postId, mediaReactions.userId], set: { kind } });
      return json({ post: (await shapePosts([post], account.id))[0] });
    }
    if (req.method === "POST" && action === "repost") {
      const body = await req.json().catch(() => ({})); const post = await requirePost(String(body.post ?? "")); if (!post) return json({ error: "Post not found." }, 404);
      if (body.repost) await db.insert(mediaReposts).values({ postId: post.id, userId: account.id }).onConflictDoNothing(); else await db.delete(mediaReposts).where(and(eq(mediaReposts.postId, post.id), eq(mediaReposts.userId, account.id)));
      return json({ reposted: !!body.repost });
    }
    if (req.method === "POST" && action === "follow") {
      const body = await req.json().catch(() => ({})); const target = clean(body.userId, 120); if (!target || target === account.id) return json({ error: "Choose another user." }, 400);
      const [exists] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, target)); if (!exists) return json({ error: "Profile not found." }, 404);
      if (body.follow) await db.insert(mediaFollows).values({ followerId: account.id, followingId: target }).onConflictDoNothing(); else await db.delete(mediaFollows).where(and(eq(mediaFollows.followerId, account.id), eq(mediaFollows.followingId, target)));
      return json({ following: !!body.follow });
    }
    if (req.method === "GET" && action.startsWith("comments/")) {
      const post = await requirePost(action.slice(9)); if (!post) return json({ error: "Post not found." }, 404); const cursor = Number(url.searchParams.get("cursor") ?? 0);
      const rows = await db.select().from(mediaComments).where(and(eq(mediaComments.postId, post.id), cursor ? lt(mediaComments.id, cursor) : undefined)).orderBy(desc(mediaComments.id)).limit(30); const names = await profileMap(rows.map((r) => r.userId));
      return json({ comments: rows.map((row) => ({ ...row, userName: names.get(row.userId) ?? "Jenteck user", imageUrl: row.imageKey ? `/api/media/assets/${row.imageKey}` : null })), nextCursor: rows.length === 30 ? rows.at(-1)?.id : null });
    }
    if (req.method === "POST" && action === "comments") {
      const body = await req.json().catch(() => ({})); const post = await requirePost(String(body.post ?? "")); const gifUrl = clean(body.gifUrl, 500) || (/^https?:\/\/(?:media\.)?giphy\.com\//i.test(clean(body.body, 1000)) ? clean(body.body, 500) : ""); const text = clean(body.body, 1000); if (!post || (!text && !gifUrl && !clean(body.imageKey, 250))) return json({ error: "Add a comment, image, or GIF." }, 400);
      const parentId = Number(body.parentId); if (Number.isInteger(parentId) && parentId > 0) { const [parent] = await db.select({ postId: mediaComments.postId }).from(mediaComments).where(eq(mediaComments.id, parentId)); if (!parent || parent.postId !== post.id) return json({ error: "Reply not found." }, 400); }
      const [comment] = await db.insert(mediaComments).values({ postId: post.id, userId: account.id, body: gifUrl === text ? "" : text, gifUrl: gifUrl || null, imageKey: clean(body.imageKey, 250) || null, parentId: Number.isInteger(parentId) && parentId > 0 ? parentId : null }).returning(); return json({ comment }, 201);
    }
    if (req.method === "POST" && action === "comment-react") {
      const body = await req.json().catch(() => ({})); const commentId = Number(body.commentId);
      if (!Number.isInteger(commentId)) return json({ error: "Comment not found." }, 400);
      if (body.like) await db.insert(mediaCommentReactions).values({ commentId, userId: account.id }).onConflictDoNothing();
      else await db.delete(mediaCommentReactions).where(and(eq(mediaCommentReactions.commentId, commentId), eq(mediaCommentReactions.userId, account.id)));
      const reactions = await db.select({ id: mediaCommentReactions.id }).from(mediaCommentReactions).where(eq(mediaCommentReactions.commentId, commentId));
      return json({ liked: !!body.like, likes: reactions.length });
    }
    if (req.method === "DELETE" && action.startsWith("comments/")) { const id = Number(action.slice(9)); await db.delete(mediaComments).where(and(eq(mediaComments.id, id), eq(mediaComments.userId, account.id))); return json({ ok: true }); }
    if (req.method === "POST" && action === "comment-image") { const { key } = await saveMultipartFile(req, MAX_IMAGE, imageTypes); return json({ imageKey: key }); }
  } catch (error) { console.error("Media request failed", error); return json({ error: error instanceof Error ? error.message : "Media request failed." }, 400); }
  return json({ error: "Not found" }, 404);
}

export const config: Config = { path: ["/api/media", "/api/media/*"] };
