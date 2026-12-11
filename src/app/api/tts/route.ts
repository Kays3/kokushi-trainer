import { z } from "zod";

/**
 * Optional natural Japanese voice through a local VOICEVOX engine (free,
 * runs on your machine). Each VOICEVOX character has its own terms of use
 * and a credit line ("VOICEVOX:<name>") is required when audio is shared.
 */
const Body = z.object({ text: z.string().min(1).max(400), sex: z.enum(["男性", "女性"]) });

export async function POST(req: Request) {
  const base = process.env.VOICEVOX_URL;
  if (!base) return Response.json({ error: "VOICEVOX_URL is not set" }, { status: 501 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { text, sex } = parsed.data;
  const speaker =
    sex === "男性" ? process.env.VOICEVOX_SPEAKER_MALE || "13" : process.env.VOICEVOX_SPEAKER_FEMALE || "2";
  try {
    const q = await fetch(new URL(`/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`, base), { method: "POST" });
    if (!q.ok) return Response.json({ error: `voicevox audio_query ${q.status}` }, { status: 502 });
    const query = await q.json();
    const s = await fetch(new URL(`/synthesis?speaker=${speaker}`, base), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(query),
    });
    if (!s.ok) return Response.json({ error: `voicevox synthesis ${s.status}` }, { status: 502 });
    return new Response(await s.arrayBuffer(), { headers: { "Content-Type": "audio/wav" } });
  } catch {
    return Response.json({ error: "could not reach VOICEVOX" }, { status: 503 });
  }
}
