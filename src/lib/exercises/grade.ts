import { detectTopics, normalizeJa, similarity } from "@/lib/text/ja";
import { TOPIC_LABELS } from "@/lib/cases/schema";
import type { ExerciseItem, GradeResult } from "./types";

/**
 * Rule-based grading. Exact for fill-gap and spot-clue; heuristic for the
 * free-speech kinds, where the Claude grader is preferred when a key is set.
 */
export function gradeLocal(item: ExerciseItem, answer: string | number): GradeResult {
  switch (item.kind) {
    case "spotClue": {
      const ok = Number(answer) === item.answerIndex;
      return {
        verdict: ok ? "correct" : "wrong",
        feedbackJa: item.explanationJa,
        feedbackEn: item.explanationEn,
        modelAnswer: item.options[item.answerIndex],
        grader: "local",
      };
    }
    case "fillGap": {
      const a = normalizeJa(String(answer));
      const accepted = [item.answer, ...item.alternatives].map(normalizeJa);
      const exact = a.length > 0 && accepted.includes(a);
      const near = !exact && a.length > 0 && accepted.some((x) => similarity(a, x) >= 0.6);
      return {
        verdict: exact ? "correct" : near ? "close" : "wrong",
        feedbackJa: exact ? "正解です。" : near ? `惜しい。正しくは「${item.answer}」です。` : `正解は「${item.answer}」です。`,
        feedbackEn: item.hintEn,
        modelAnswer: item.answer,
        grader: "local",
      };
    }
    case "fixPhrase": {
      const text = String(answer);
      const sim = similarity(text, item.natural);
      const sameAsBad = similarity(text, item.unnatural) >= 0.9;
      const verdict = sameAsBad ? "wrong" : sim >= 0.65 ? "correct" : sim >= 0.4 ? "close" : "wrong";
      return {
        verdict,
        feedbackJa:
          verdict === "correct" ? "自然な言い方です。" : verdict === "close" ? "意味は通じますが、もう少し自然にできます。" : "元の言い方が残っています。",
        feedbackEn: item.noteEn,
        modelAnswer: item.natural,
        grader: "local",
      };
    }
    case "quickReply": {
      const text = String(answer);
      const topics = detectTopics(text);
      const hitTopic = topics.includes(item.targetTopic);
      const sim = Math.max(...item.examples.map((e) => similarity(text, e)));
      const verdict = hitTopic || sim >= 0.6 ? "correct" : topics.length > 0 || sim >= 0.35 ? "close" : "wrong";
      const label = TOPIC_LABELS[item.targetTopic];
      return {
        verdict,
        feedbackJa:
          verdict === "correct"
            ? "流れに合った質問です。"
            : `次は「${label.ja}」を聞くと流れが自然です。`,
        feedbackEn: `Target: ${label.en}`,
        modelAnswer: item.examples[0],
        grader: "local",
      };
    }
    case "explain": {
      const text = normalizeJa(String(answer));
      const usesTerm = text.includes(normalizeJa(item.term));
      const hits = item.keywords.filter((k) => text.includes(normalizeJa(k))).length;
      const need = Math.min(2, item.keywords.length);
      const verdict = hits >= need && !usesTerm ? "correct" : hits >= 1 ? "close" : "wrong";
      return {
        verdict,
        feedbackJa: usesTerm
          ? "専門用語をそのまま使わずに説明してみましょう。"
          : verdict === "correct"
            ? "わかりやすい説明です。"
            : "患者さんがイメージしやすい言葉をもう少し入れましょう。",
        modelAnswer: item.plain,
        grader: "local",
      };
    }
  }
}

/** Kinds whose answers are free speech and benefit from model grading. */
export function needsModelGrading(item: ExerciseItem): boolean {
  return item.kind === "fixPhrase" || item.kind === "quickReply" || item.kind === "explain";
}
