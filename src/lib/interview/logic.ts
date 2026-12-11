import type { Case, HistoryTopic } from "@/lib/cases/schema";
import { detectTopics, normalizeJa } from "@/lib/text/ja";
import type { ExerciseItem } from "@/lib/exercises/types";
import { hashId } from "@/lib/exercises/build";

export interface TranscriptTurn {
  role: "doctor" | "patient";
  text: string;
}

export interface Correction {
  original: string;
  natural: string;
  noteEn: string;
}

/* ------------------------------------------------------------------ */
/* Offline patient: keyword router over the scripted answers.          */
/* Used when no API key is configured, and in tests.                   */
/* ------------------------------------------------------------------ */

const GREETING = /こんにちは|はじめまして|お名前|よろしく|担当/;
const EXAM_REQUEST = /診察|お腹を(見|み|触)|胸の音|聴診|触らせ|検査|採血|レントゲン|心電図/;

export function offlinePatientReply(c: Case, utterance: string): { reply: string; topics: HistoryTopic[] } {
  const topics = detectTopics(utterance);
  if (topics.length === 0) {
    if (EXAM_REQUEST.test(utterance)) return { reply: "はい、お願いします。", topics };
    if (GREETING.test(utterance)) return { reply: `よろしくお願いします。${c.persona.openingLine}`, topics };
    return { reply: "すみません、もう一度言っていただけますか。", topics };
  }
  const answers = topics
    .slice(0, 2)
    .map((t) => c.history[t])
    .filter((x): x is string => Boolean(x));
  if (answers.length === 0) return { reply: "それは特にないと思います。", topics };
  return { reply: [...new Set(answers)].join(" "), topics };
}

/* ------------------------------------------------------------------ */
/* Offline phrase coach: a small list of high-frequency learner errors. */
/* ------------------------------------------------------------------ */

export const KNOWN_ERRORS: { pattern: RegExp; original: string; natural: string; noteEn: string }[] = [
  { pattern: /献血/, original: "献血", natural: "採血させていただいてもよろしいですか。", noteEn: "献血 is blood donation; a diagnostic blood draw is 採血." },
  {
    pattern: /どの(ぐらい|くらい)に(して|し)ますか/,
    original: "どのぐらいにしてますか",
    natural: "どのくらい続いていますか。",
    noteEn: "Ask about duration with 続いていますか.",
  },
  { pattern: /あなた/, original: "あなた", natural: "（名前で呼ぶか、主語を省略する）", noteEn: "Avoid あなた with patients; use the name or drop the subject." },
  { pattern: /タバコを(食べ|飲み)/, original: "タバコを食べ/飲み", natural: "タバコは吸われますか。", noteEn: "Smoking takes 吸う." },
  { pattern: /うんち/, original: "うんち", natural: "便（お通じ）", noteEn: "うんち is childish; use 便 or お通じ with adults." },
  { pattern: /痛いは/, original: "痛いは", natural: "痛みは", noteEn: "Use the noun 痛み as a topic, not the adjective 痛い." },
  { pattern: /薬を食べ/, original: "薬を食べ", natural: "薬を飲んでいますか。", noteEn: "Medicine is 飲む, not 食べる." },
  { pattern: /病気がありますか/, original: "病気がありますか", natural: "これまでに大きな病気をされたことはありますか。", noteEn: "Past history: ask about illnesses you've had (されたこと)." },
];

export function offlineCorrection(utterance: string): Correction | null {
  for (const e of KNOWN_ERRORS) {
    if (e.pattern.test(utterance)) return { original: e.original, natural: e.natural, noteEn: e.noteEn };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Debrief (structured part; deterministic)                            */
/* ------------------------------------------------------------------ */

/** True when the free-text diagnosis names the hidden diagnosis or an accepted synonym. */
export function checkDiagnosis(c: Case, given: string): boolean {
  const g = normalizeJa(given);
  if (!g) return false;
  return [c.hiddenDiagnosis.ja, ...c.hiddenDiagnosis.accepted].some((term) => {
    const t = normalizeJa(term);
    return t.length >= 2 && g.includes(t);
  });
}

export function coveredTopics(transcript: TranscriptTurn[], modelTopics: HistoryTopic[][] = []): Set<HistoryTopic> {
  const set = new Set<HistoryTopic>();
  for (const t of transcript) if (t.role === "doctor") detectTopics(t.text).forEach((x) => set.add(x));
  for (const ts of modelTopics) ts.forEach((x) => set.add(x));
  return set;
}

export function missedTopics(c: Case, covered: Set<HistoryTopic>): HistoryTopic[] {
  return c.essentialTopics.filter((t) => !covered.has(t));
}

export interface StructuredDebrief {
  diagnosisCorrect: boolean;
  diagnosis: { ja: string; en: string };
  keyFindings: { ja: string; en: string; source: string }[];
  missed: HistoryTopic[];
  teachingPoints: { ja: string; en: string }[];
}

export function buildDebrief(c: Case, transcript: TranscriptTurn[], diagnosisGiven: string, modelTopics: HistoryTopic[][]): StructuredDebrief {
  const covered = coveredTopics(transcript, modelTopics);
  const keyFindings = [
    ...c.examFindings.filter((f) => f.key).map((f) => ({ ja: f.ja, en: f.en, source: `${f.maneuver}${f.site ? `・${f.site}` : ""}` })),
    ...c.labs.filter((l) => l.key).map((l) => ({ ja: `${l.name} ${l.value}${l.unit}`, en: `${l.name} ${l.value} ${l.unit}`.trim(), source: "検査" })),
    ...c.imaging.filter((i) => i.key).map((i) => ({ ja: i.ja, en: i.en, source: i.modality })),
  ];
  return {
    diagnosisCorrect: checkDiagnosis(c, diagnosisGiven),
    diagnosis: { ja: c.hiddenDiagnosis.ja, en: c.hiddenDiagnosis.en },
    keyFindings,
    missed: missedTopics(c, covered),
    teachingPoints: c.teachingPoints,
  };
}

/**
 * Each missed essential topic becomes a quick-reply drill: the patient
 * repeats their opening line and the user must ask about that topic.
 */
export function itemsFromMissedTopics(c: Case, missed: HistoryTopic[]): ExerciseItem[] {
  return missed.flatMap((topic) => {
    const examples = c.keyPhrases.filter((k) => k.topic === topic).map((k) => k.ja);
    if (examples.length === 0) return [];
    return [
      {
        id: `missed:${c.id}:${topic}:${hashId(examples[0])}`,
        caseId: c.id,
        origin: "mistake" as const,
        kind: "quickReply" as const,
        patientLine: c.persona.openingLine,
        targetTopic: topic,
        examples,
      },
    ];
  });
}
