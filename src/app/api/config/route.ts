import { connection } from "next/server";
import { activeModel, claudeEnabled, provider } from "@/lib/claude/server";

/** Which optional back-ends are configured. Never returns secrets. Read per request, not at build. */
export async function GET() {
  await connection();
  return Response.json({
    claude: claudeEnabled(),
    provider: claudeEnabled() ? provider() : null,
    model: claudeEnabled() ? activeModel() : null,
    whisper: Boolean(process.env.WHISPER_URL),
    voicevox: Boolean(process.env.VOICEVOX_URL),
  });
}
