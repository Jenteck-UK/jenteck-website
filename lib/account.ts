import { getUser, type User } from "@netlify/identity";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { blockedEmails, profiles } from "../db/schema.js";

export function displayName(user: User): string {
  const metaName = user.userMetadata?.full_name;
  const name = user.name || (typeof metaName === "string" ? metaName : "") || user.email?.split("@")[0] || "Jenteck user";
  return name.trim().slice(0, 60);
}

async function resolveUniqueName(userId: string, desiredName: string): Promise<string> {
  const base = desiredName.trim().slice(0, 50) || "Jenteck user";
  const [conflict] = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(and(sql`lower(${profiles.name}) = lower(${base})`, ne(profiles.userId, userId)))
    .limit(1);

  if (!conflict) return base;

  const [existingSelf] = await db
    .select({ name: profiles.name })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (existingSelf?.name && existingSelf.name.toLowerCase() !== base.toLowerCase()) {
    return existingSelf.name;
  }

  const suffix = userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toLowerCase() || "user";
  return `${base.slice(0, 54)}#${suffix}`;
}

// Returns the signed-in Jenteck account and keeps its public profile fresh
export async function requireAccount() {
  const user = await getUser();
  if (!user) return null;

  const email = user.email?.trim().toLowerCase() ?? "";
  if (email) {
    const [blocked] = await db
      .select({ email: blockedEmails.email })
      .from(blockedEmails)
      .where(eq(blockedEmails.email, email))
      .limit(1);
    if (blocked) return null;
  }

  const name = await resolveUniqueName(user.id, displayName(user));
  await db
    .insert(profiles)
    .values({ userId: user.id, name, email: user.email ?? "" })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { name, email: user.email ?? "", lastSeen: sql`now()` },
    });

  return { id: user.id, name, email: user.email ?? "", roles: user.roles ?? [] };
}
