import type { Config } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { blockedEmails } from "../../db/schema.js";

export default async (req: Request) => {
  const email = new URL(req.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
  if (!email || email.length > 320) return Response.json({ blocked: false });
  const [blocked] = await db.select({ email: blockedEmails.email }).from(blockedEmails).where(eq(blockedEmails.email, email)).limit(1);
  return Response.json({ blocked: !!blocked });
};

export const config: Config = { path: "/api/account/check-email", method: "GET" };
