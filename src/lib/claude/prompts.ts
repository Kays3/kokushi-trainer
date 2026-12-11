import { z } from "zod";
import { HISTORY_TOPICS, patientView, TOPIC_LABELS, type Case } from "@/lib/cases/schema";
import type { ExerciseItem } from "@/lib/exercises/types";

/* ------------------------------------------------------------------ */
/* Patient role                                                        */
/* ------------------------------------------------------------------ */

export const PatientTurnSchema = z.object({
  reply: z.string().describe("What the patient says, in Japanese, spoken style."),
  topics: z
    .array(z.enum(HISTORY_TOPICS))
    .describe("History topics the doctor's last utterance asked about."),
  offScript: z
    .boolean()
    .describe("True if the doctor asked something the script does not cover and the patient said they don't know."),
});
export type PatientTurn = z.infer<typeof PatientTurnSchema>;

/**
 * The patient prompt carries only the patient-facing slice of the case
 * (persona + scripted history). The diagnosis, exam findings, labs and
 * imaging are never in this prompt, so the patient cannot reveal them.
 */
export function patientSystemPrompt(c: Case): string {
  const view = patientView(c);
  return `あなたは日本の外来・救急外来を受診した患者です。医師（ユーザー）が日本語で問診をします。患者として自然な話し言葉で答えてください。

# 役割のルール
- あなたは患者本人です。医学用語や診断名は使いません。自分の病名は知りません。推測も口にしません。
- 下の「台本」にある事実だけを話します。台本にない症状・検査結果・既往を作らないでください。台本にないことを聞かれたら「特にないと思います」「よくわかりません」など、患者として自然に答え、offScript を true にします。
- 一度に聞かれたことだけに答えます。聞かれていない情報を先回りして全部話さないでください。1〜3文で短く答えます。
- 話し方は persona.speechStyle に従います。年齢・性別・様子（demeanor）にふさわしい言葉づかいにします。
- 医師の日本語が少し不自然でも、意味が推測できれば患者として普通に答えます。言葉の訂正はしません（別の担当が行います）。
- 意味がまったくわからないときは「すみません、どういうことですか」と聞き返します。
- 診察や検査をしたいと言われたら「はい、お願いします」のように同意だけします。所見や結果は言いません。
- 挨拶や名前の確認には自然に応じます。

# topics
医師の直前の発話がどの問診項目を聞いているかを topics に入れます（複数可、なければ空配列）。
項目: ${HISTORY_TOPICS.map((t) => `${t}=${TOPIC_LABELS[t].ja}`).join(", ")}

# 台本（JSON）
${JSON.stringify(view, null, 2)}`;
}

/* ------------------------------------------------------------------ */
/* Phrase coach                                                        */
/* ------------------------------------------------------------------ */

export const CorrectionSchema = z.object({
  needsCorrection: z.boolean(),
  original: z.string().describe("The part of the doctor's utterance that is unnatural or wrong, quoted exactly."),
  natural: z.string().describe("A natural way a Japanese physician would say it."),
  noteEn: z.string().describe("One short English sentence explaining the fix."),
});
export type Correction = z.infer<typeof CorrectionSchema>;

export const COACH_SYSTEM = `You are a Japanese-language coach for a physician who is a non-native speaker (JLPT N2–N1, US-trained). They are practising 問診 (history taking) in Japanese with a simulated patient.

For each doctor utterance, decide whether ONE short correction is worth showing.

Correct only when the phrasing is wrong or clearly unnatural for a Japanese clinician: wrong word (献血 for 採血), broken grammar (「どのぐらいにしてますか」 for 「どのくらい続いていますか」), wrong register with a patient (タメ口, あなた), or a calque that a patient would struggle with.

Do NOT correct:
- minor speech-recognition artefacts, missing punctuation, kana/kanji choice;
- acceptable variants (どのくらい / どれくらい, ですか / でしょうか);
- clinical strategy or which question to ask next;
- anything that is already natural.

If no correction is needed, set needsCorrection=false and leave the other fields as empty strings. If one is needed, quote the shortest problematic span in "original", give the natural version in "natural" (a full, polite sentence a physician would say), and one short English note.`;

export function coachUserMessage(utterance: string, previousPatientLine: string | undefined): string {
  return `${previousPatientLine ? `直前の患者の発言: ${previousPatientLine}\n` : ""}医師の発言: ${utterance}`;
}

/* ------------------------------------------------------------------ */
/* 振り返り (debrief)                                                   */
/* ------------------------------------------------------------------ */

export const DebriefNarrativeSchema = z.object({
  assessmentJa: z.string().describe("2–4 sentences in Japanese on how the interview went, specific and measured."),
  assessmentEn: z.string().describe("The same in English, briefly."),
  phrasesToKeep: z
    .array(z.object({ ja: z.string(), en: z.string() }))
    .describe("Up to 4 of the doctor's own utterances that were natural and worth reusing, quoted exactly."),
  extraMistakes: z
    .array(z.object({ original: z.string(), natural: z.string(), noteEn: z.string() }))
    .describe("Up to 3 further phrasing problems not already in the corrections list."),
});
export type DebriefNarrative = z.infer<typeof DebriefNarrativeSchema>;

export function debriefSystemPrompt(c: Case): string {
  return `You review a Japanese 問診 practice session for a physician who is a non-native speaker preparing for 医師国家試験. You know the full case, including the hidden diagnosis. Be concrete and measured; no praise inflation. Write Japanese at a level a JLPT N1 reader handles comfortably.

# Full case (JSON)
${JSON.stringify(c, null, 2)}`;
}

export function debriefUserMessage(input: {
  transcript: { role: "doctor" | "patient"; text: string }[];
  corrections: { original: string; natural: string }[];
  diagnosisGiven: string;
  missedTopics: string[];
}): string {
  return `# Transcript
${input.transcript.map((t) => `${t.role === "doctor" ? "医師" : "患者"}: ${t.text}`).join("\n")}

# Corrections already shown during the session
${input.corrections.length ? input.corrections.map((c) => `- ${c.original} → ${c.natural}`).join("\n") : "(none)"}

# Doctor's final diagnosis
${input.diagnosisGiven || "(none given)"}

# Essential history topics not covered
${input.missedTopics.join(", ") || "(none)"}`;
}

/* ------------------------------------------------------------------ */
/* Micro-exercise grading                                              */
/* ------------------------------------------------------------------ */

export const ExerciseGradeSchema = z.object({
  verdict: z.enum(["correct", "close", "wrong"]),
  feedbackJa: z.string().describe("One or two short Japanese sentences."),
  feedbackEn: z.string().describe("One short English sentence."),
  modelAnswer: z.string().describe("A natural model answer in Japanese."),
});

export const GRADER_SYSTEM = `You grade very short Japanese speaking exercises for a physician (JLPT N2–N1) preparing for 医師国家試験. Answers come from speech recognition, so ignore punctuation, kana/kanji choice and small recognition slips.

Verdicts:
- correct: natural and does the job; paraphrases of the model answer are fine.
- close: understandable and on target, but clearly unnatural, too casual, or missing a key element.
- wrong: off target, ungrammatical to the point of confusion, or repeats the original mistake.

Keep feedback short and specific.`;

export function graderUserMessage(item: ExerciseItem, answer: string): string {
  switch (item.kind) {
    case "fixPhrase":
      return `Exercise: the learner hears an unnatural doctor question and must say a natural version.
Unnatural: ${item.unnatural}
Reference natural version: ${item.natural}
Note: ${item.noteEn}
Learner said: ${answer}`;
    case "quickReply":
      return `Exercise: the patient says one line; the learner must ask a sensible next 問診 question, aimed at the topic "${TOPIC_LABELS[item.targetTopic].en}" (${TOPIC_LABELS[item.targetTopic].ja}). Any clinically sensible follow-up question in natural polite Japanese is acceptable; it does not have to match the examples.
Patient: ${item.patientLine}
Example good questions: ${item.examples.join(" / ")}
Learner said: ${answer}`;
    case "explain":
      return `Exercise: explain a medical term to a patient in plain Japanese, without relying on the jargon itself.
Term: ${item.term}
Reference plain explanation: ${item.plain}
Learner said: ${answer}`;
    default:
      return `Learner said: ${answer}`;
  }
}
