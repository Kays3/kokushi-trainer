import { z } from "zod";
import { getCase } from "@/lib/cases";
import { claudeEnabled, describeError, structuredCall } from "@/lib/claude/server";
import {
  COACH_SYSTEM,
  CorrectionSchema,
  PatientTurnSchema,
  coachUserMessage,
  patientSystemPrompt,
} from "@/lib/claude/prompts";
import { offlineCorrection, offlinePatientReply } from "@/lib/interview/logic";

const Body = z.object({
  caseId: z.string(),
  utterance: z.string().min(1).max(500),
  transcript: z
    .array(z.object({ role: z.enum(["doctor", "patient"]), text: z.string().max(2000) }))
    .max(200),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { caseId, utterance, transcript } = parsed.data;
  const c = getCase(caseId);
  if (!c) return Response.json({ error: "unknown case" }, { status: 404 });

  if (!claudeEnabled()) {
    const p = offlinePatientReply(c, utterance);
    return Response.json({ ...p, correction: offlineCorrection(utterance), mode: "offline" });
  }

  // Rebuild the conversation: doctor = user, patient = assistant. The
  // opening line is the patient's, so the history starts with a user stub.
  const messages: { role: "user" | "assistant"; content: string }[] = [
    { role: "user", content: "（患者が診察室に入ってきた）" },
  ];
  for (const t of transcript) messages.push({ role: t.role === "doctor" ? "user" : "assistant", content: t.text });
  messages.push({ role: "user", content: utterance });
  // Merge accidental same-role neighbours so roles strictly alternate.
  const merged = messages.reduce<typeof messages>((acc, m) => {
    const last = acc[acc.length - 1];
    if (last && last.role === m.role) last.content += `\n${m.content}`;
    else acc.push({ ...m });
    return acc;
  }, []);
  const lastPatient = [...transcript].reverse().find((t) => t.role === "patient")?.text;

  try {
    const [patient, coach] = await Promise.all([
      structuredCall({ system: patientSystemPrompt(c), messages: merged, schema: PatientTurnSchema, effort: "low", maxTokens: 4000 }),
      structuredCall({
        system: COACH_SYSTEM,
        messages: [{ role: "user", content: coachUserMessage(utterance, lastPatient) }],
        schema: CorrectionSchema,
        effort: "low",
        maxTokens: 2000,
      }).catch(() => null), // a failed correction should never block the conversation
    ]);
    const correction =
      coach && coach.needsCorrection && coach.natural
        ? { original: coach.original, natural: coach.natural, noteEn: coach.noteEn }
        : null;
    return Response.json({ reply: patient.reply, topics: patient.topics, correction, mode: "claude" });
  } catch (err) {
    const { status, message } = describeError(err);
    return Response.json({ error: message }, { status });
  }
}
