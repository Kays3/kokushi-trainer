import { z } from "zod";
import { ExerciseItemSchema, type GradeResult } from "@/lib/exercises/types";
import { gradeLocal, needsModelGrading } from "@/lib/exercises/grade";
import { claudeEnabled, structuredCall } from "@/lib/claude/server";
import { ExerciseGradeSchema, GRADER_SYSTEM, graderUserMessage } from "@/lib/claude/prompts";

const Body = z.object({ item: ExerciseItemSchema, answer: z.union([z.string().max(500), z.number()]) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { item, answer } = parsed.data;
  const local = gradeLocal(item, answer);

  if (!needsModelGrading(item) || !claudeEnabled() || String(answer).trim() === "") {
    return Response.json(local);
  }
  try {
    const g = await structuredCall({
      system: GRADER_SYSTEM,
      messages: [{ role: "user", content: graderUserMessage(item, String(answer)) }],
      schema: ExerciseGradeSchema,
      effort: "low",
      maxTokens: 2000,
    });
    const result: GradeResult = { ...g, grader: "claude" };
    return Response.json(result);
  } catch {
    return Response.json(local); // fall back silently; the local grade is still useful
  }
}
