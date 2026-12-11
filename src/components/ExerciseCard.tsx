"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { KIND_LABELS, type ExerciseItem, type GradeResult, type Verdict } from "@/lib/exercises/types";
import { recordAttempt } from "@/lib/storage/db";
import { useSettings, useSpeak, useSpeechInput } from "@/lib/speech/hooks";
import { Gloss, EnNote } from "./Gloss";
import { MicButton } from "./MicButton";

const VERDICT_STYLE: Record<Verdict, { label: string; cls: string }> = {
  correct: { label: "◯ 正解", cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  close: { label: "△ 惜しい", cls: "border-amber-300 bg-amber-50 text-amber-900" },
  wrong: { label: "✕ もう一度", cls: "border-rose-300 bg-rose-50 text-rose-900" },
};

/**
 * One 1–3 minute micro-exercise, shown inline inside a session.
 * Grading goes through /api/grade (Claude when configured, rules otherwise)
 * and the result moves the item on the hidden review schedule.
 */
export function ExerciseCard({ item, onDone }: { item: ExerciseItem; onDone: (v: Verdict) => void }) {
  const settings = useSettings();
  const { speak } = useSpeak(settings);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<GradeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const label = KIND_LABELS[item.kind];

  const submit = useCallback(
    async (value: string | number) => {
      if (busy || result) return;
      setBusy(true);
      try {
        const res = await fetch("/api/grade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item, answer: value }),
        });
        let g: GradeResult = await res.json();
        // A quick reply that came after the time limit counts as "close" at best.
        if (item.kind === "quickReply" && secondsLeft === 0 && g.verdict === "correct") {
          g = { ...g, verdict: "close", feedbackJa: `${g.feedbackJa}（時間切れ）` };
        }
        setResult(g);
        await recordAttempt(item.id, item.kind, g.verdict, String(value));
      } finally {
        setBusy(false);
      }
    },
    [busy, result, item, secondsLeft],
  );

  const stt = useSpeechInput(settings?.stt ?? "browser", (text) => {
    setAnswer(text);
    if (item.kind !== "fillGap") void submit(text);
  });

  // Quick reply: the patient speaks, then a short countdown starts.
  useEffect(() => {
    if (item.kind !== "quickReply" || !settings) return;
    void speak(item.patientLine);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSecondsLeft(label.seconds);
  }, [item, settings, speak, label.seconds]);

  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0 || result) return;
    const t = setTimeout(() => setSecondsLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft, result]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5"
    >
      <header className="mb-3 flex items-center justify-between">
        <span className="rounded-full bg-violet-600 px-3 py-0.5 text-xs font-semibold text-white">
          <Gloss ja={label.ja} en={label.en} />
        </span>
        {item.origin === "mistake" && <span className="text-xs text-violet-700">さっきの問診から</span>}
        {secondsLeft !== null && !result && (
          <span className={`font-mono text-sm ${secondsLeft <= 3 ? "text-rose-600" : "text-slate-600"}`}>{secondsLeft}s</span>
        )}
      </header>

      {item.kind === "fixPhrase" && (
        <div>
          <p className="text-sm text-slate-600">この質問を自然な言い方で言い直してください。</p>
          <p className="mt-2 text-lg">
            <span className="line-through decoration-rose-400">{item.unnatural}</span>
            <button type="button" className="ml-2 text-sm text-sky-700" onClick={() => speak(item.unnatural)}>
              ▶︎ 聞く
            </button>
          </p>
        </div>
      )}

      {item.kind === "quickReply" && (
        <div>
          <p className="text-sm text-slate-600">患者さんの発言を聞いて、次の問診の質問をすぐに言ってください。</p>
          <p className="mt-2 rounded-xl bg-white p-3 text-lg">
            患者：「{item.patientLine}」
            <button type="button" className="ml-2 text-sm text-sky-700" onClick={() => speak(item.patientLine)}>
              ▶︎
            </button>
          </p>
        </div>
      )}

      {item.kind === "fillGap" && (
        <div>
          <p className="text-sm text-slate-600">空欄に入る語を答えてください。</p>
          <p className="mt-2 text-lg">{item.sentence}</p>
          <EnNote>Hint: {item.hintEn}</EnNote>
        </div>
      )}

      {item.kind === "explain" && (
        <div>
          <p className="text-sm text-slate-600">この言葉を患者さんにわかる言葉で説明してください。専門用語はなるべく使わずに。</p>
          <p className="mt-2 text-2xl font-semibold">{item.term}</p>
        </div>
      )}

      {item.kind === "spotClue" && (
        <div>
          <p className="text-sm text-slate-600">診断の決め手になる所見はどれですか。</p>
          <p className="mt-2 rounded-xl bg-white p-3">{item.vignette}</p>
          <div className="mt-3 grid gap-2">
            {item.options.map((o, i) => (
              <button
                key={o}
                type="button"
                disabled={Boolean(result) || busy}
                onClick={() => submit(i)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  result && i === item.answerIndex ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white hover:border-violet-400"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      )}

      {item.kind !== "spotClue" && !result && (
        <form
          className="mt-4 flex items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (answer.trim()) void submit(answer.trim());
          }}
        >
          <MicButton size="sm" listening={stt.listening} disabled={busy || !stt.supported} onStart={stt.start} onStop={stt.stop} />
          <input
            value={stt.listening ? stt.interim : answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={stt.supported ? "話すか、入力してください" : "入力してください"}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2"
            lang="ja"
          />
          <button type="submit" disabled={busy || !answer.trim()} className="rounded-xl bg-violet-600 px-4 py-2 text-white disabled:opacity-40">
            {busy ? "…" : "答える"}
          </button>
        </form>
      )}
      {stt.error && <p className="mt-2 text-sm text-rose-700">{stt.error}</p>}

      {result && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`mt-4 rounded-xl border p-3 ${VERDICT_STYLE[result.verdict].cls}`}>
          <p className="font-semibold">{VERDICT_STYLE[result.verdict].label}</p>
          <p className="mt-1">{result.feedbackJa}</p>
          {result.modelAnswer && <p className="mt-2">例：<span className="font-medium">{result.modelAnswer}</span></p>}
          {result.feedbackEn && <EnNote>{result.feedbackEn}</EnNote>}
          {item.kind === "fixPhrase" && <EnNote>{item.noteEn}</EnNote>}
          <div className="mt-3 flex gap-2">
            {result.modelAnswer && (
              <button type="button" className="rounded-lg border border-current px-3 py-1 text-sm" onClick={() => speak(result.modelAnswer!)}>
                ▶︎ お手本を聞く
              </button>
            )}
            <button type="button" className="rounded-lg bg-slate-800 px-3 py-1 text-sm text-white" onClick={() => onDone(result.verdict)}>
              次へ
            </button>
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}
