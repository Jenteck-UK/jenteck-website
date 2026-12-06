import type { Config } from "@netlify/functions";
import { and, asc, desc, eq, gt, ne, or, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { calls, friendships, messages, profiles } from "../../db/schema.js";
import { requireAccount } from "../../lib/account.js";

const PUBLIC_ROOMS = ["general", "tech", "random"];
const MAX_BODY = 2000;

const json = (data: unknown, status = 200) => Response.json(data, { status });

// A room key is either "room:<name>" or "dm:<userA>:<userB>" (ids sorted)
function canAccess(room: string, userId: string) {
  if (room.startsWith("room:")) return PUBLIC_ROOMS.includes(room.slice(5));
  if (room.startsWith("dm:")) {
    const ids = room.slice(3).split(":");
    return ids.length === 2 && ids.includes(userId) && [...ids].sort().join(":") === ids.join(":");
  }
  return false;
}

async function areFriends(a: string, b: string) {
  const [row] = await db.select({ id: friendships.id }).from(friendships).where(and(
    eq(friendships.status, "accepted"),
    or(and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)), and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a))),
  ));
  return !!row;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const action = url.pathname.replace(/^\/api\/messenger\/?/, "");

  if (req.method === "GET" && action === "check-username") {
    const raw = (url.searchParams.get("name") ?? "").trim().slice(0, 60);
    if (!raw) return json({ available: false, error: "Please choose a display name." }, 400);
    const [existing] = await db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(sql`lower(${profiles.name}) = lower(${raw})`)
      .limit(1);
    return json({ available: !existing });
  }

  const account = await requireAccount();
  if (!account) return json({ error: "Please sign in to use Jenteck Messenger." }, 401);

  if (req.method === "GET" && action === "me") {
    return json({ user: account, rooms: PUBLIC_ROOMS });
  }

  if (req.method === "GET" && action === "users") {
    const users = await db
      .select({ id: profiles.userId, name: profiles.name, lastSeen: profiles.lastSeen })
      .from(profiles)
      .where(ne(profiles.userId, account.id))
      .orderBy(desc(profiles.lastSeen))
      .limit(100);
    const links = await db.select().from(friendships).where(or(eq(friendships.requesterId, account.id), eq(friendships.addresseeId, account.id)));
    return json({ users: users.map((u) => ({ ...u, friendship: links.find((f) => f.requesterId === u.id || f.addresseeId === u.id) ?? null })) });
  }

  if (action === "friends") {
    if (req.method === "GET") {
      const links = await db.select().from(friendships).where(or(eq(friendships.requesterId, account.id), eq(friendships.addresseeId, account.id)));
      return json({ friendships: links });
    }
    if (req.method === "POST") {
      const { userId, accept } = await req.json().catch(() => ({}));
      if (typeof userId !== "string" || userId === account.id) return json({ error: "Choose a valid friend." }, 400);
      const [profile] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, userId));
      if (!profile) return json({ error: "That user does not exist." }, 404);
      const existing = await db.select().from(friendships).where(or(and(eq(friendships.requesterId, account.id), eq(friendships.addresseeId, userId)), and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, account.id))));
      if (existing[0]?.status === "pending" && (accept || existing[0].addresseeId === account.id) && existing[0].addresseeId === account.id) {
        const [row] = await db.update(friendships).set({ status: "accepted" }).where(eq(friendships.id, existing[0].id)).returning();
        return json({ friendship: row });
      }
      if (existing.length) return json({ friendship: existing[0] });
      const [row] = await db.insert(friendships).values({ requesterId: account.id, addresseeId: userId }).returning();
      return json({ friendship: row }, 201);
    }
  }

  if (action === "calls") {
    if (req.method === "GET") {
      const rows = await db
        .select()
        .from(calls)
        .where(or(eq(calls.callerId, account.id), eq(calls.calleeId, account.id)))
        .orderBy(desc(calls.id))
        .limit(20);
      const allProfiles = await db.select({ id: profiles.userId, name: profiles.name }).from(profiles);
      const nameById = new Map(allProfiles.map((p) => [p.id, p.name]));
      return json({
        calls: rows.map((c) => ({
          ...c,
          callerName: nameById.get(c.callerId) ?? "Friend",
          calleeName: nameById.get(c.calleeId) ?? "Friend",
        })),
      });
    }
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const target = body.userId;
      if (typeof target !== "string" || !(await areFriends(account.id, target))) {
        return json({ error: "Calls are available to trusted friends only." }, 403);
      }
      if (!["voice", "video"].includes(body.kind)) return json({ error: "Choose voice or video." }, 400);
      await db
        .update(calls)
        .set({ status: "ended" })
        .where(
          and(
            eq(calls.status, "ringing"),
            or(
              and(eq(calls.callerId, account.id), eq(calls.calleeId, target)),
              and(eq(calls.callerId, target), eq(calls.calleeId, account.id)),
            ),
          ),
        );
      const values = {
        callerId: account.id,
        calleeId: target,
        kind: body.kind,
        status: body.status || "ringing",
        offer: body.offer || null,
        answer: body.answer || null,
      };
      const [row] = await db.insert(calls).values(values).returning();
      return json({ call: row }, 201);
    }
    if (req.method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      const id = Number(body.id);
      if (!Number.isInteger(id)) return json({ error: "Choose a valid call." }, 400);
      const [existing] = await db.select().from(calls).where(eq(calls.id, id));
      if (!existing || (existing.callerId !== account.id && existing.calleeId !== account.id)) return json({ error: "Call not found." }, 404);
      const changes: Record<string, string | null> = {};
      if (typeof body.answer === "string") changes.answer = body.answer;
      if (typeof body.status === "string" && ["ringing", "connected", "declined", "ended"].includes(body.status)) changes.status = body.status;
      if (!Object.keys(changes).length) return json({ error: "No call update supplied." }, 400);
      const [row] = await db.update(calls).set(changes).where(eq(calls.id, id)).returning();
      return json({ call: row });
    }
  }

  if (action === "messages") {
    if (req.method === "GET") {
      const room = url.searchParams.get("room") ?? "";
      if (!canAccess(room, account.id)) return json({ error: "Room not found." }, 404);
      if (room.startsWith("dm:")) {
        const otherId = room.slice(3).split(":").find((id) => id !== account.id);
        if (!otherId) return json({ error: "Room not found." }, 404);
      }

      const after = Number(url.searchParams.get("after") ?? 0);
      if (after > 0) {
        const rows = await db
          .select()
          .from(messages)
          .where(and(eq(messages.room, room), gt(messages.id, after)))
          .orderBy(asc(messages.id))
          .limit(200);
        return json({ messages: rows });
      }

      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.room, room))
        .orderBy(desc(messages.id))
        .limit(100);
      return json({ messages: rows.reverse() });
    }

    if (req.method === "POST") {
      const { room, body } = (await req.json().catch(() => ({}))) as { room?: string; body?: string };
      const text = typeof body === "string" ? body.trim() : "";
      if (!room || !canAccess(room, account.id)) return json({ error: "Room not found." }, 404);
      if (!text) return json({ error: "Message cannot be empty." }, 400);
      if (text.length > MAX_BODY) return json({ error: `Messages are limited to ${MAX_BODY} characters.` }, 400);

      if (room.startsWith("dm:")) {
        const otherId = room.slice(3).split(":").find((id) => id !== account.id) ?? account.id;
        const [other] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, otherId));
        if (!other) return json({ error: "That user does not exist." }, 404);
      }

      const [message] = await db
        .insert(messages)
        .values({ room, userId: account.id, userName: account.name, body: text })
        .returning();
      return json({ message }, 201);
    }
  }

  return json({ error: "Not found" }, 404);
};

export const config: Config = {
  path: [
    "/api/messenger/check-username",
    "/api/messenger/me",
    "/api/messenger/users",
    "/api/messenger/messages",
    "/api/messenger/friends",
    "/api/messenger/calls",
  ],
};
