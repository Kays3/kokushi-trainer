import { z } from "zod";
import { AreaSchema } from "@/lib/cases/schema";
import { DrillQuestionSchema } from "@/lib/drills/schema";
import { claudeEnabled, describeError, structuredCall } from "@/lib/claude/server";

const Body = z.object({ area: AreaSchema, avoidStems: z.array(z.string().max(400)).max(30).default([]) });

// Output schema without refinements; the full DrillQuestionSchema validates afterwards.
const Generated = z.object({
  kind: z.enum(["一般", "臨床"]),
  stem: z.string(),
  options: z.array(z.string()),
  answer: z.array(z.number().int()),
  explanationJa: z.string(),
  notesEn: z.string(),
  optionNotesJa: z.array(z.string()),
  pivotJa: z.string(),
});

const SYSTEM = `You write ORIGINAL practice questions in the style of the Japanese National Medical Licensing Examination (医師国家試験) for a US-trained physician.

Rules:
- Write a new item from scratch. Never reproduce, paraphrase or reconstruct a real past exam question.
- Five options (a–e) as plain strings without labels. One correct answer, unless the stem ends with 「2つ選べ。」 and exactly two answers are correct.
- 臨床 items: a realistic vignette (age, sex, chief complaint, key history, vitals, findings, labs) ending with a question such as 「最も考えられるのはどれか。」 or 「まず行うべき対応はどれか。」. 一般 items: a single-fact question.
- Content must match current Japanese guidelines and practice. Avoid contested or region-specific trivia.
- explanationJa: why the answer is right and why the main distractors are wrong, 2–4 sentences.
- notesEn: 1–3 short English notes linking to US terminology where it helps.
- optionNotesJa: exactly five Japanese notes, one per option in the same order. For each option name the specific clue in the stem that supports or rules it out. For the most tempting distractor, say under what changed finding it would become the right answer.
- pivotJa: one Japanese sentence naming the single finding that decides the answer (判断の分かれ目).
- answer: zero-based indices of the correct options.`;

export async function POST(req: Request) {
  if (!claudeEnabled()) return Response.json({ error: "No model API key configured (OPENAI_API_KEY or ANTHROPIC_API_KEY)" }, { status: 501 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { area, avoidStems } = parsed.data;
  try {
    const g = await structuredCall({
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `分野: ${area}\n${avoidStems.length ? `次の既存問題とは異なるテーマにしてください:\n${avoidStems.map((s) => `- ${s.slice(0, 80)}`).join("\n")}` : ""}`,
        },
      ],
      schema: Generated,
      effort: "high",
    });
    const id = `gen-${Date.now().toString(36)}`;
    const q = DrillQuestionSchema.safeParse({ ...g, id, area, source: "generated" });
    if (!q.success) return Response.json({ error: "generated item failed validation" }, { status: 502 });
    return Response.json(q.data);
  } catch (err) {
    const { status, message } = describeError(err);
    return Response.json({ error: message }, { status });
  }
}
