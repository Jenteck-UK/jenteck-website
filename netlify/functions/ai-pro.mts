import type { Config } from "@netlify/functions";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { aiUsage } from "../../db/schema.js";
import { requireAccount } from "../../lib/account.js";

const MODEL = "gemini-2.5-flash-lite";
const DAILY_LIMIT = 100;
const PRICE_LABEL = "£5/month";

// Pro is free for every signed-in account during the launch offer. Once Stripe is set up,
// flip this to false and give paying accounts the "pro" Identity role.
const PRO_IS_FREE = true;

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const json = (data: unknown, status = 200) => Response.json(data, { status });
const today = () => new Date().toISOString().slice(0, 10);

async function usedToday(userId: string) {
  const [row] = await db
    .select({ count: aiUsage.count })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, today())));
  return row?.count ?? 0;
}

export default async (req: Request) => {
  const account = await requireAccount();
  if (!account) return json({ error: "Sign in with your Jenteck account to use Jenteck AI Pro." }, 401);

  const hasPro = PRO_IS_FREE || account.roles.includes("pro");
  const status = { model: MODEL, dailyLimit: DAILY_LIMIT, price: PRICE_LABEL, freePromo: PRO_IS_FREE, hasPro };

  if (req.method === "GET") {
    return json({ ...status, used: await usedToday(account.id) });
  }

  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);
  if (!hasPro) return json({ ...status, error: `Jenteck AI Pro is ${PRICE_LABEL}. Upgrade to continue.` }, 402);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json({ error: "Jenteck AI Pro is not configured yet (missing GEMINI_API_KEY)." }, 503);

  const { messages } = (await req.json().catch(() => ({}))) as { messages?: ChatMessage[] };
  const valid = (Array.isArray(messages) ? messages : []).filter(
    (m) => m && ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string" && m.content.trim(),
  );
  const contents = valid
    .filter((m) => m.role !== "system")
    .slice(-30)
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content.trim().slice(0, 8000) }] }));
  if (!contents.length) return json({ error: "At least one message is required." }, 400);

  // Count the request up front so parallel requests can't exceed the daily cap
  const [usage] = await db
    .insert(aiUsage)
    .values({ userId: account.id, day: today(), count: 1 })
    .onConflictDoUpdate({ target: [aiUsage.userId, aiUsage.day], set: { count: sql`${aiUsage.count} + 1` } })
    .returning({ count: aiUsage.count });
  if (usage.count > DAILY_LIMIT) {
    return json({ ...status, used: DAILY_LIMIT, error: `You've used all ${DAILY_LIMIT} Pro messages for today. Try again tomorrow.` }, 429);
  }

  const systemText = valid.filter((m) => m.role === "system").map((m) => m.content.trim()).join("\n")
    || "You are Jenteck AI Pro, a helpful, brilliant, and concise assistant built by Jenteck.";

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: { maxOutputTokens: 2048 },
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      console.error("Gemini error", response.status, (await response.text()).slice(0, 500));
      return json({ error: `Gemini is unavailable right now (${response.status}). Please try again.` }, 502);
    }

    const result = await response.json();
    const reply = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!reply) return json({ error: "Gemini returned an empty response." }, 502);

    return json({ reply, used: usage.count, dailyLimit: DAILY_LIMIT });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return json({ error: timedOut ? "Gemini took too long to respond. Please try again." : "Unable to reach Gemini." }, 500);
  }
};

export const config: Config = {
  path: "/api/ai-pro",
};
