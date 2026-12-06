import type { Config } from "@netlify/functions";
import { requireAccount } from "../../lib/account.js";
const json = (data: unknown, status = 200) => Response.json(data, { status });
export default async (req: Request) => {
  if (!await requireAccount()) return json({ error: "Please sign in to search GIFs." }, 401);
  const query = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80) || "trending";
  const key = process.env.GIPHY_API_KEY;
  if (!key) return json({ error: "GIF search is not configured. Upload a .gif instead." }, 503);
  const response = await fetch(`https://api.giphy.com/v1/gifs/search?q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(key)}&limit=12&rating=pg-13`);
  if (!response.ok) return json({ error: "GIF search is unavailable." }, 502);
  const data = await response.json();
  return json({ gifs: (data.data ?? []).map((gif: any) => ({ id: gif.id, title: gif.title || "GIF", url: gif.images?.fixed_width?.url ?? gif.images?.original?.url })).filter((gif: any) => gif.url) });
};
export const config: Config = { path: "/api/media/gifs" };
