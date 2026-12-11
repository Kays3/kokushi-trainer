import { z } from "zod";

/**
 * One schema for every case. The patient role sees only the
 * patient-facing parts (persona + history); exam, labs and imaging are
 * revealed by the app itself, never invented by the model.
 */

export const AREAS = [
  "循環器",
  "呼吸器",
  "消化器",
  "肝胆膵",
  "腎・泌尿器",
  "内分泌・代謝",
  "血液",
  "神経",
  "感染症",
  "膠原病",
  "小児",
  "産婦人科",
  "精神",
  "救急",
  "公衆衛生・医事法規",
  "マイナー",
] as const;
export const AreaSchema = z.enum(AREAS);
export type Area = z.infer<typeof AreaSchema>;

/** History topics the interviewer is expected to cover (OPQRST-style + background). */
export const HISTORY_TOPICS = [
  "onset",
  "duration",
  "character",
  "location",
  "radiation",
  "severity",
  "timing",
  "aggravating",
  "relieving",
  "associated",
  "negatives",
  "medications",
  "allergies",
  "pastHistory",
  "familyHistory",
  "social",
  "gynecologic",
] as const;
export const HistoryTopicSchema = z.enum(HISTORY_TOPICS);
export type HistoryTopic = z.infer<typeof HistoryTopicSchema>;

export const TOPIC_LABELS: Record<HistoryTopic, { ja: string; en: string }> = {
  onset: { ja: "発症様式", en: "onset" },
  duration: { ja: "持続期間", en: "duration" },
  character: { ja: "性状", en: "character" },
  location: { ja: "部位", en: "location" },
  radiation: { ja: "放散", en: "radiation" },
  severity: { ja: "程度", en: "severity" },
  timing: { ja: "経過・時間帯", en: "timing / course" },
  aggravating: { ja: "増悪因子", en: "aggravating factors" },
  relieving: { ja: "寛解因子", en: "relieving factors" },
  associated: { ja: "随伴症状", en: "associated symptoms" },
  negatives: { ja: "陰性症状", en: "pertinent negatives" },
  medications: { ja: "内服薬", en: "medications" },
  allergies: { ja: "アレルギー", en: "allergies" },
  pastHistory: { ja: "既往歴", en: "past history" },
  familyHistory: { ja: "家族歴", en: "family history" },
  social: { ja: "生活歴", en: "social history" },
  gynecologic: { ja: "月経・妊娠歴", en: "menstrual / obstetric history" },
};

const JaEn = z.object({ ja: z.string().min(1), en: z.string().min(1) });

export const PersonaSchema = z.object({
  age: z.number().int().min(0).max(110),
  sex: z.enum(["男性", "女性"]),
  occupation: z.string().min(1),
  /** How the patient talks: dialect, politeness, verbosity. Used by the patient role. */
  speechStyle: z.string().min(1),
  /** First line the patient says when the interview starts. */
  openingLine: z.string().min(1),
  /** Who the patient is with, mood, etc. */
  demeanor: z.string().min(1),
});

/** Scripted, patient-voice answers. Each value is what the patient would say. */
export const HistorySchema = z
  .object({
    onset: z.string().min(1),
    duration: z.string().min(1),
    character: z.string().min(1),
    location: z.string().min(1),
    radiation: z.string().min(1),
    severity: z.string().min(1),
    timing: z.string().min(1),
    aggravating: z.string().min(1),
    relieving: z.string().min(1),
    associated: z.string().min(1),
    negatives: z.string().min(1),
    medications: z.string().min(1),
    allergies: z.string().min(1),
    pastHistory: z.string().min(1),
    familyHistory: z.string().min(1),
    social: z.string().min(1),
    gynecologic: z.string().optional(),
  })
  .strict();

export const REGIONS = ["general", "vitals", "head_neck", "chest", "abdomen", "extremities", "neuro", "pelvic"] as const;
export const MANEUVERS = ["視診", "聴診", "打診", "触診", "その他"] as const;

export const ExamFindingSchema = z.object({
  region: z.enum(REGIONS),
  maneuver: z.enum(MANEUVERS),
  /** Optional sub-location, e.g. 右下腹部, 右下肺野 */
  site: z.string().optional(),
  ja: z.string().min(1),
  en: z.string().min(1),
  /** True when the finding matters for the diagnosis. */
  key: z.boolean(),
});

export const VitalsSchema = z.object({
  temperature: z.number(),
  heartRate: z.number().int(),
  systolic: z.number().int(),
  diastolic: z.number().int(),
  respiratoryRate: z.number().int(),
  spo2: z.number().int().min(50).max(100),
  consciousness: z.string().min(1),
});

export const LabSchema = z.object({
  name: z.string().min(1),
  value: z.string().min(1),
  unit: z.string(),
  flag: z.enum(["H", "L", "N"]),
  key: z.boolean(),
});

/** Openly licensed image or a generated SVG schematic. Attribution is mandatory for external images. */
export const ImageRefSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("commons"),
    url: z.string().url(),
    sourcePage: z.string().url(),
    author: z.string().min(1),
    license: z.string().min(1),
  }),
  z.object({ kind: z.literal("schematic"), id: z.string().min(1) }),
]);

export const ImagingSchema = z.object({
  modality: z.string().min(1),
  ja: z.string().min(1),
  en: z.string().min(1),
  key: z.boolean(),
  image: ImageRefSchema.optional(),
});

export const KeyPhraseSchema = z.object({
  ja: z.string().min(1),
  en: z.string().min(1),
  topic: HistoryTopicSchema.optional(),
});

export const ExerciseSeedsSchema = z.object({
  fixPhrase: z
    .array(z.object({ unnatural: z.string().min(1), natural: z.string().min(1), noteEn: z.string().min(1) }))
    .min(1),
  quickReply: z
    .array(
      z.object({
        patientLine: z.string().min(1),
        /** Topic the next question should go after. */
        targetTopic: HistoryTopicSchema,
        /** Example good follow-up questions. Grading accepts paraphrases. */
        examples: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
  fillGap: z
    .array(
      z.object({
        /** Use ＿＿ for the gap. */
        sentence: z.string().includes("＿＿"),
        answer: z.string().min(1),
        alternatives: z.array(z.string()).default([]),
        hintEn: z.string().min(1),
      }),
    )
    .min(1),
  explain: z
    .array(
      z.object({
        term: z.string().min(1),
        /** Model plain-language explanation for a patient. */
        plain: z.string().min(1),
        /** Words that a good lay explanation would plausibly contain. */
        keywords: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
  spotClue: z
    .array(
      z.object({
        vignette: z.string().min(1),
        options: z.array(z.string().min(1)).min(3).max(5),
        answerIndex: z.number().int().min(0),
        explanationJa: z.string().min(1),
        explanationEn: z.string().min(1),
      }),
    )
    .min(1),
});

export const CaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    area: AreaSchema,
    chiefComplaint: JaEn,
    hiddenDiagnosis: JaEn.extend({
      /** Words the user may type that count as the correct diagnosis. */
      accepted: z.array(z.string().min(1)).min(1),
    }),
    persona: PersonaSchema,
    history: HistorySchema,
    vitals: VitalsSchema,
    examFindings: z.array(ExamFindingSchema).min(1),
    labs: z.array(LabSchema),
    imaging: z.array(ImagingSchema),
    keyPhrases: z.array(KeyPhraseSchema).min(3),
    /** Topics a competent interviewer should not miss in this case. */
    essentialTopics: z.array(HistoryTopicSchema).min(3),
    teachingPoints: z.array(JaEn).min(1),
    exerciseSeeds: ExerciseSeedsSchema,
  })
  .superRefine((c, ctx) => {
    c.exerciseSeeds.spotClue.forEach((s, i) => {
      if (s.answerIndex >= s.options.length) {
        ctx.addIssue({
          code: "custom",
          path: ["exerciseSeeds", "spotClue", i, "answerIndex"],
          message: "answerIndex out of range",
        });
      }
    });
    if (c.persona.sex === "女性" && c.persona.age >= 12 && c.persona.age <= 55 && !c.history.gynecologic) {
      ctx.addIssue({
        code: "custom",
        path: ["history", "gynecologic"],
        message: "women of reproductive age need a menstrual/pregnancy history answer",
      });
    }
  });

export type Case = z.infer<typeof CaseSchema>;
export type CaseInput = z.input<typeof CaseSchema>;
export type ExamFinding = z.infer<typeof ExamFindingSchema>;

/**
 * The only part of a case the patient role receives. The diagnosis,
 * findings, labs and teaching points are left out on purpose: the patient
 * cannot leak what it was never told.
 */
export function patientView(c: Case) {
  return {
    chiefComplaint: c.chiefComplaint.ja,
    persona: c.persona,
    history: c.history,
  };
}
