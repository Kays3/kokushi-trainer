import { z } from "zod";
import { HistoryTopicSchema } from "@/lib/cases/schema";

const base = {
  id: z.string().min(1),
  caseId: z.string().optional(),
  /** "seed" = from case data; "mistake" = generated from the user's own error. */
  origin: z.enum(["seed", "mistake", "generated"]),
};

export const ExerciseItemSchema = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("fixPhrase"),
    unnatural: z.string().min(1),
    natural: z.string().min(1),
    noteEn: z.string().min(1),
  }),
  z.object({
    ...base,
    kind: z.literal("quickReply"),
    patientLine: z.string().min(1),
    targetTopic: HistoryTopicSchema,
    examples: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    ...base,
    kind: z.literal("fillGap"),
    sentence: z.string().includes("＿＿"),
    answer: z.string().min(1),
    alternatives: z.array(z.string()),
    hintEn: z.string().min(1),
  }),
  z.object({
    ...base,
    kind: z.literal("explain"),
    term: z.string().min(1),
    plain: z.string().min(1),
    keywords: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    ...base,
    kind: z.literal("spotClue"),
    vignette: z.string().min(1),
    options: z.array(z.string().min(1)).min(3).max(5),
    answerIndex: z.number().int().min(0),
    explanationJa: z.string().min(1),
    explanationEn: z.string().min(1),
  }),
]);

export type ExerciseItem = z.infer<typeof ExerciseItemSchema>;
export type ExerciseKind = ExerciseItem["kind"];

export const KIND_LABELS: Record<ExerciseKind, { ja: string; en: string; seconds: number }> = {
  fixPhrase: { ja: "言い直し", en: "Fix the phrase", seconds: 60 },
  quickReply: { ja: "即答", en: "Quick reply", seconds: 8 },
  fillGap: { ja: "穴埋め", en: "Fill the gap", seconds: 45 },
  explain: { ja: "患者さんに説明", en: "Explain to the patient", seconds: 90 },
  spotClue: { ja: "手がかり探し", en: "Spot the clue", seconds: 45 },
};

export type Verdict = "correct" | "close" | "wrong";

export interface GradeResult {
  verdict: Verdict;
  /** Short feedback in Japanese. */
  feedbackJa: string;
  /** Optional English gloss of the feedback. */
  feedbackEn?: string;
  /** The model answer to show after grading. */
  modelAnswer?: string;
  /** "local" = rule-based; "claude" = graded by the model. */
  grader: "local" | "claude";
}
