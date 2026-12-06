import type { Config } from "@netlify/functions";
import { and, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { classroomAnnouncements, classroomClasses, classroomDocuments, classroomMembers, classroomPolls, classroomSlides, friendships, profiles } from "../../db/schema.js";
import { requireAccount } from "../../lib/account.js";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

async function membership(classId: number, userId: string) {
  const [klass] = await db.select().from(classroomClasses).where(eq(classroomClasses.id, classId));
  if (!klass) return { klass: null, member: null, owner: false };
  const [member] = await db.select().from(classroomMembers).where(and(eq(classroomMembers.classId, classId), eq(classroomMembers.userId, userId)));
  return { klass, member, owner: klass.ownerId === userId };
}

async function canView(classId: number, userId: string) {
  const access = await membership(classId, userId);
  return access.klass && (access.owner || access.member?.status === "accepted") ? access : null;
}

async function names(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await db.select({ id: profiles.userId, name: profiles.name }).from(profiles).where(inArray(profiles.userId, ids));
  return new Map(rows.map((row) => [row.id, row.name]));
}

export default async (req: Request) => {
  const account = await requireAccount();
  if (!account) return json({ error: "Sign in with your Jenteck account to use Classroom." }, 401);
  const url = new URL(req.url);
  const action = url.pathname.replace(/^\/api\/classroom\/?/, "");
  const body = ["POST", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : {};

  if (req.method === "GET" && action === "home") {
    const owned = await db.select().from(classroomClasses).where(eq(classroomClasses.ownerId, account.id)).orderBy(desc(classroomClasses.id));
    const memberships = await db.select().from(classroomMembers).where(eq(classroomMembers.userId, account.id));
    const ids = memberships.map((m) => m.classId);
    const joined = ids.length ? await db.select().from(classroomClasses).where(inArray(classroomClasses.id, ids)).orderBy(desc(classroomClasses.id)) : [];
    const invites = memberships.filter((m) => m.status === "invited");
    return json({ owned, joined: joined.filter((c) => memberships.find((m) => m.classId === c.id)?.status === "accepted"), invites: invites.map((m) => ({ ...m, class: joined.find((c) => c.id === m.classId) })) });
  }

  if (req.method === "GET" && action === "people") {
    const friendLinks = await db.select().from(friendships).where(and(eq(friendships.status, "accepted"), or(eq(friendships.requesterId, account.id), eq(friendships.addresseeId, account.id))));
    const friendIds = friendLinks.map((f) => f.requesterId === account.id ? f.addresseeId : f.requesterId);
    const friendRows = friendIds.length ? await db.select({ id: profiles.userId, name: profiles.name, email: profiles.email }).from(profiles).where(inArray(profiles.userId, friendIds)) : [];
    const others = await db.select({ id: profiles.userId, name: profiles.name, email: profiles.email }).from(profiles).where(ne(profiles.userId, account.id)).orderBy(desc(profiles.lastSeen)).limit(100);
    return json({ friends: friendRows, others });
  }

  if (req.method === "POST" && action === "classes") {
    const name = clean(body.name, 100);
    if (!name) return json({ error: "Give your class a name." }, 400);
    const [klass] = await db.insert(classroomClasses).values({ ownerId: account.id, name, subject: clean(body.subject, 80), description: clean(body.description, 500) }).returning();
    await db.insert(classroomMembers).values({ classId: klass.id, userId: account.id, status: "accepted" });
    return json({ class: klass }, 201);
  }

  if (req.method === "POST" && action === "accept") {
    const classId = Number(body.classId);
    const [row] = await db.update(classroomMembers).set({ status: body.accept ? "accepted" : "declined" }).where(and(eq(classroomMembers.classId, classId), eq(classroomMembers.userId, account.id), eq(classroomMembers.status, "invited"))).returning();
    return row ? json({ membership: row }) : json({ error: "Invitation not found." }, 404);
  }

  const classMatch = action.match(/^classes\/(\d+)(?:\/(.*))?$/);
  if (!classMatch) return json({ error: "Not found" }, 404);
  const classId = Number(classMatch[1]);
  const sub = classMatch[2] || "";
  const access = await membership(classId, account.id);
  if (!access.klass) return json({ error: "Class not found." }, 404);

  if (sub === "members" && req.method === "GET") {
    if (!access.owner && access.member?.status !== "accepted") return json({ error: "Join the class to view it." }, 403);
    const rows = await db.select().from(classroomMembers).where(eq(classroomMembers.classId, classId));
    const map = await names(rows.map((r) => r.userId));
    return json({ members: rows.map((r) => ({ ...r, name: map.get(r.userId) ?? "Jenteck user" })) });
  }

  if (sub === "invite" && req.method === "POST") {
    if (!access.owner) return json({ error: "Only the class owner can invite people." }, 403);
    const userId = clean(body.userId, 120);
    if (!userId || userId === account.id) return json({ error: "Choose a classmate." }, 400);
    const [profile] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, userId));
    if (!profile) return json({ error: "That account does not exist." }, 404);
    const [trusted] = await db.select({ id: friendships.id }).from(friendships).where(and(eq(friendships.status, "accepted"), or(and(eq(friendships.requesterId, account.id), eq(friendships.addresseeId, userId)), and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, account.id)))));
    const status = trusted ? "accepted" : "invited";
    const [row] = await db.insert(classroomMembers).values({ classId, userId, status }).onConflictDoUpdate({ target: [classroomMembers.classId, classroomMembers.userId], set: { status } }).returning();
    return json({ membership: row }, 201);
  }

  const content = sub.match(/^(slides|documents|announcements|polls)$/)?.[1];
  if (content) {
    const view = await canView(classId, account.id);
    if (!view) return json({ error: "Join the class to access its work." }, 403);
    const tables = { slides: classroomSlides, documents: classroomDocuments, announcements: classroomAnnouncements, polls: classroomPolls } as const;
    const table = tables[content];
    if (req.method === "GET") {
      const rows = await db.select().from(table).where(eq(table.classId, classId)).orderBy(desc(table.id));
      if (content === "polls") return json({ items: rows.map((row) => ({ ...row, votes: JSON.parse(row.votes || "{}"), mine: JSON.parse(row.votes || "{}")[account.id] })) });
      return json({ items: rows });
    }
    if (req.method === "POST") {
      if (content === "slides") {
        const [row] = await db.insert(classroomSlides).values({ classId, authorId: account.id, title: clean(body.title, 160) || "Untitled slide", content: clean(body.content, 10000), position: Number(body.position) || 0 }).returning(); return json({ item: row }, 201);
      }
      if (content === "documents") {
        const [row] = await db.insert(classroomDocuments).values({ classId, authorId: account.id, title: clean(body.title, 160) || "Untitled document", content: clean(body.content, 20000) }).returning(); return json({ item: row }, 201);
      }
      if (content === "announcements") {
        const text = clean(body.body, 4000); if (!text) return json({ error: "Write an announcement first." }, 400);
        const [row] = await db.insert(classroomAnnouncements).values({ classId, authorId: account.id, body: text }).returning(); return json({ item: row }, 201);
      }
      const question = clean(body.question, 400); const options = Array.isArray(body.options) ? body.options.map((o: unknown) => clean(o, 120)).filter(Boolean).slice(0, 6) : [];
      if (!question || options.length < 2) return json({ error: "A poll needs a question and at least two choices." }, 400);
      const [row] = await db.insert(classroomPolls).values({ classId, authorId: account.id, question, options, votes: "{}" }).returning(); return json({ item: { ...row, votes: {} } }, 201);
    }
  }

  if (content === "polls" && req.method === "PATCH") {
    const pollId = Number(body.id); const [poll] = await db.select().from(classroomPolls).where(and(eq(classroomPolls.id, pollId), eq(classroomPolls.classId, classId)));
    if (!poll) return json({ error: "Poll not found." }, 404);
    const votes = JSON.parse(poll.votes || "{}"); if (!poll.options.includes(body.option)) return json({ error: "Choose one of the poll options." }, 400);
    votes[account.id] = body.option; const [updated] = await db.update(classroomPolls).set({ votes: JSON.stringify(votes) }).where(eq(classroomPolls.id, pollId)).returning();
    return json({ item: { ...updated, votes, mine: body.option } });
  }
  return json({ error: "Not found" }, 404);
};

export const config: Config = { path: ["/api/classroom/*"] };
