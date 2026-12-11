/**
 * Optional Whisper path. Forwards recorded audio to a self-hosted,
 * OpenAI-compatible transcription server (e.g. speaches / faster-whisper-server
 * or whisper.cpp with its OpenAI-compatible endpoint) at WHISPER_URL.
 * Pointing WHISPER_URL at a paid hosted API is possible but is the user's call.
 */
export async function POST(req: Request) {
  const base = process.env.WHISPER_URL;
  if (!base) return Response.json({ error: "WHISPER_URL is not set" }, { status: 501 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) return Response.json({ error: "missing audio" }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return Response.json({ error: "audio too large" }, { status: 413 });

  const out = new FormData();
  out.append("file", file, "speech.webm");
  out.append("model", process.env.WHISPER_MODEL || "Systran/faster-whisper-small");
  out.append("language", "ja");
  const headers: Record<string, string> = {};
  if (process.env.WHISPER_API_KEY) headers.Authorization = `Bearer ${process.env.WHISPER_API_KEY}`;
  try {
    const res = await fetch(new URL("/v1/audio/transcriptions", base), { method: "POST", body: out, headers });
    if (!res.ok) return Response.json({ error: `whisper server ${res.status}` }, { status: 502 });
    const data = (await res.json()) as { text?: string };
    return Response.json({ text: (data.text ?? "").trim() });
  } catch {
    return Response.json({ error: "could not reach whisper server" }, { status: 503 });
  }
}
