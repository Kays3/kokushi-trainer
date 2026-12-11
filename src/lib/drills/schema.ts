import { z } from "zod";
import { AreaSchema } from "@/lib/cases/schema";

/** An original 5-choice vignette in 国試 style. Never a copy of a real exam item. */
export const DrillQuestionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    area: AreaSchema,
    /** "一般" (single-fact) or "臨床" (clinical vignette), mirroring the exam's two item types. */
    kind: z.enum(["一般", "臨床"]),
    stem: z.string().min(10),
    /** Exactly five options, a–e. */
    options: z.array(z.string().min(1)).length(5),
    /** Indices of correct options. Most items have one; 「2つ選べ」 items have two. */
    answer: z.array(z.number().int().min(0).max(4)).min(1).max(2),
    explanationJa: z.string().min(10),
    /** Short English notes for a USMLE-trained reader. */
    notesEn: z.string().min(10),
    /**
     * One note per option, in the same order as `options`: the clue that
     * supports or rules it out, and for a tempting distractor, when it would
     * become the right choice. Feedback shows each note next to its option,
     * so the pairing survives option shuffling.
     */
    optionNotesJa: z.array(z.string().min(5)).length(5).optional(),
    /** The single finding that decides the answer (判断の分かれ目). */
    pivotJa: z.string().min(5).optional(),
    /** Id of the item this one varies by changing one finding. */
    variantOf: z.string().optional(),
    /** Where the Japan-specific content was checked. */
    sources: z
      .array(z.object({ title: z.string().min(3), url: z.url({ protocol: /^https$/ }) }))
      .optional(),
    /** Optional pointer to a case this question reinforces. */
    relatedCaseId: z.string().optional(),
    source: z.enum(["seed", "generated"]).default("seed"),
  })
  .superRefine((q, ctx) => {
    if (new Set(q.answer).size !== q.answer.length) {
      ctx.addIssue({ code: "custom", path: ["answer"], message: "duplicate answer index" });
    }
    if (q.answer.length === 2 && !q.stem.includes("2つ選べ")) {
      ctx.addIssue({ code: "custom", path: ["stem"], message: "two-answer items must say 2つ選べ" });
    }
    if (q.answer.length === 1 && q.stem.includes("2つ選べ")) {
      ctx.addIssue({ code: "custom", path: ["answer"], message: "stem says 2つ選べ but has one answer" });
    }
  });

export type DrillQuestion = z.infer<typeof DrillQuestionSchema>;
export const OPTION_LABELS = ["a", "b", "c", "d", "e"] as const;
