import { z } from "zod";
import { getCase } from "@/lib/cases";
import { HISTORY_TOPICS, TOPIC_LABELS } from "@/lib/cases/schema";
import { claudeEnabled, describeError, structuredCall } from "@/lib/claude/server";
import { DebriefNarrativeSchema, debriefSystemPrompt, debriefUserMessage } from "@/lib/claude/prompts";
import { buildDebrief, itemsFromMissedTopics } from "@/lib/interview/logic";
import { followUpSet, itemFromCorrection } from "@/lib/exercises/build";

const Turn = z.object({ role: z.enum(["doctor", "patient"]), text: z.string().max(2000) });
const Fix = z.object({ original: z.string(), natural: z.string(), noteEn: z.string() });
const Body = z.object({
  caseId: z.string(),
  transcript: z.array(Turn).max(200),
  corrections: z.array(Fix).max(100),
  diagnosisGiven: z.string().max(200),
  modelTopics: z.array(z.array(z.enum(HISTORY_TOPICS))).max(200).default([]),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { caseId, transcript, corrections, diagnosisGiven, modelTopics } = parsed.data;
  const c = getCase(caseId);
  if (!c) return Response.json({ error: "unknown case" }, { status: 404 });

  const structured = buildDebrief(c, transcript, diagnosisGiven, modelTopics);

  let narrative = null;
  let narrativeError: string | null = null;
  if (claudeEnabled() && transcript.some((t) => t.role === "doctor")) {
    try {
      narrative = await structuredCall({
        system: debriefSystemPrompt(c),
        messages: [
          {
            role: "user",
            content: debriefUserMessage({
              transcript,
              corrections,
              diagnosisGiven,
              missedTopics: structured.missed.map((t) => TOPIC_LABELS[t].ja),
            }),
          },
        ],
        schema: DebriefNarrativeSchema,
        effort: "medium",
      });
    } catch (err) {
      narrativeError = describeError(err).message;
    }
  }

  const allMistakes = [...corrections, ...(narrative?.extraMistakes ?? [])];
  const mistakeItems = allMistakes.map((m) => itemFromCorrection(m, c.id));
  const missedItems = itemsFromMissedTopics(c, structured.missed);
  const exercises = followUpSet(c, [...mistakeItems, ...missedItems], 4);

  return Response.json({
    structured,
    narrative,
    narrativeError,
    mistakes: allMistakes,
    // Everything the user got wrong goes into the review pool; the short set is shown now.
    reviewPool: [...mistakeItems, ...missedItems],
    exercises,
  });
}
