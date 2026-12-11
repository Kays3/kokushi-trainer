"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Case, HistoryTopic } from "@/lib/cases/schema";
import { MANEUVERS, REGIONS, TOPIC_LABELS } from "@/lib/cases/schema";
import type { ExerciseItem } from "@/lib/exercises/types";
import type { StructuredDebrief } from "@/lib/interview/logic";
import type { DebriefNarrative } from "@/lib/claude/prompts";
import { addToPool, saveInterview } from "@/lib/storage/db";
import { useSettings, useSpeak, useSpeechInput } from "@/lib/speech/hooks";
import { ExerciseCard } from "./ExerciseCard";
import { EnNote, Gloss } from "./Gloss";
import { MicButton } from "./MicButton";

type Turn = { role: "doctor" | "patient"; text: string; correction?: { original: string; natural: string; noteEn: string } | null };

const REGION_LABEL: Record<(typeof REGIONS)[number], string> = {
  general: "全身",
  vitals: "バイタル",
  head_neck: "頭頸部",
  chest: "胸部",
  abdomen: "腹部",
  extremities: "四肢",
  neuro: "神経",
  pelvic: "骨盤・内診",
};

interface DebriefResponse {
  structured: StructuredDebrief;
  narrative: DebriefNarrative | null;
  narrativeError: string | null;
  mistakes: { original: string; natural: string; noteEn: string }[];
  reviewPool: ExerciseItem[];
  exercises: ExerciseItem[];
}

export function InterviewTrainer({ cases }: { cases: Case[] }) {
  const [active, setActive] = useState<Case | null>(null);
  if (!active) return <CasePicker cases={cases} onPick={setActive} />;
  return <InterviewSession key={active.id} c={active} onExit={() => setActive(null)} />;
}

function CasePicker({ cases, onPick }: { cases: Case[]; onPick: (c: Case) => void }) {
  return (
    <div>
      <p className="mb-4 text-slate-600">
        患者さんを選んでください。診断名は最後の振り返りまで表示されません。
      </p>
      <button
        type="button"
        onClick={() => onPick(cases[Math.floor(Math.random() * cases.length)])}
        className="mb-4 rounded-xl bg-sky-700 px-4 py-2 font-medium text-white"
      >
        ランダムに選ぶ
      </button>
      <div className="grid gap-3 sm:grid-cols-2">
        {cases.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c)}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-sky-400"
          >
            <p className="text-lg font-semibold">{c.chiefComplaint.ja}</p>
            <p className="text-sm text-slate-600">
              {c.persona.age}歳 {c.persona.sex}・{c.persona.occupation}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function InterviewSession({ c, onExit }: { c: Case; onExit: () => void }) {
  const settings = useSettings();
  const { speak, speaking } = useSpeak(settings);
  const [turns, setTurns] = useState<Turn[]>([{ role: "patient", text: c.persona.openingLine }]);
  const [modelTopics, setModelTopics] = useState<HistoryTopic[][]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"claude" | "offline" | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [showVitals, setShowVitals] = useState(false);
  const [diagnosis, setDiagnosis] = useState("");
  const [debrief, setDebrief] = useState<DebriefResponse | null>(null);
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const spokeOpening = useRef(false);

  useEffect(() => {
    if (settings && !spokeOpening.current) {
      spokeOpening.current = true;
      void speak(c.persona.openingLine, c.persona.sex);
    }
  }, [settings, speak, c]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function send(text: string) {
    const utterance = text.trim();
    if (!utterance || busy) return;
    setBusy(true);
    setError(null);
    setDraft("");
    const history = turns.map(({ role, text }) => ({ role, text }));
    setTurns((t) => [...t, { role: "doctor", text: utterance }]);
    try {
      const res = await fetch("/api/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: c.id, utterance, transcript: history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "error");
      setMode(data.mode);
      setModelTopics((m) => [...m, data.topics ?? []]);
      setTurns((t) => {
        const copy = [...t];
        copy[copy.length - 1] = { ...copy[copy.length - 1], correction: data.correction };
        return [...copy, { role: "patient", text: data.reply }];
      });
      void speak(data.reply, c.persona.sex);
    } catch (err) {
      setError(err instanceof Error ? err.message : "通信エラー");
    } finally {
      setBusy(false);
    }
  }

  const stt = useSpeechInput(settings?.stt ?? "browser", (t) => void send(t));

  async function finish() {
    setBusy(true);
    setError(null);
    const transcript = turns.map(({ role, text }) => ({ role, text }));
    const corrections = turns.flatMap((t) => (t.correction ? [t.correction] : []));
    try {
      const res = await fetch("/api/debrief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: c.id, transcript, corrections, diagnosisGiven: diagnosis, modelTopics }),
      });
      const data: DebriefResponse = await res.json();
      if (!res.ok) throw new Error((data as unknown as { error: string }).error);
      setDebrief(data);
      await saveInterview({
        caseId: c.id,
        at: Date.now(),
        transcript,
        corrections: data.mistakes,
        diagnosisGiven: diagnosis,
        diagnosisCorrect: data.structured.diagnosisCorrect,
      });
      await addToPool(data.reviewPool);
    } catch (err) {
      setError(err instanceof Error ? err.message : "振り返りの作成に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  if (debrief) {
    return (
      <Debrief
        c={c}
        d={debrief}
        diagnosisGiven={diagnosis}
        exerciseIdx={exerciseIdx}
        onNextExercise={() => setExerciseIdx((i) => i + 1)}
        onExit={onExit}
      />
    );
  }

  const findingsByRegion = REGIONS.filter((r) => c.examFindings.some((f) => f.region === r));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="flex min-h-[60vh] flex-col rounded-2xl border border-slate-200 bg-white">
        <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <p className="font-semibold">
              {c.persona.age}歳 {c.persona.sex}　<Gloss ja="主訴" />：{c.chiefComplaint.ja}
            </p>
            <p className="text-xs text-slate-500">{c.persona.demeanor}</p>
          </div>
          {mode === "offline" && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">オフライン（台本モード）</span>}
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {turns.map((t, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={t.role === "doctor" ? "text-right" : ""}>
              <div
                className={`inline-block max-w-[85%] rounded-2xl px-4 py-2 text-left ${
                  t.role === "doctor" ? "bg-sky-700 text-white" : "bg-slate-100"
                }`}
              >
                {t.role === "patient" && (
                  <button type="button" aria-label="もう一度聞く" className="float-right ml-2 text-xs text-sky-700" onClick={() => speak(t.text, c.persona.sex)}>
                    ▶︎
                  </button>
                )}
                {t.text}
              </div>
              {t.correction && (
                <div className="mt-1 inline-block max-w-[85%] rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-left text-sm text-amber-900">
                  <span className="line-through decoration-amber-500">{t.correction.original}</span> → <span className="font-medium">{t.correction.natural}</span>
                  <EnNote>{t.correction.noteEn}</EnNote>
                </div>
              )}
            </motion.div>
          ))}
          {busy && <p className="text-sm text-slate-400">…</p>}
          <div ref={bottomRef} />
        </div>

        <form
          className="flex items-center gap-3 border-t border-slate-100 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <MicButton listening={stt.listening} disabled={busy || speaking || !stt.supported} onStart={stt.start} onStop={stt.stop} />
          <input
            value={stt.listening ? stt.interim : draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={stt.supported ? "マイクを押して話すか、ここに入力" : "ここに入力（音声認識は非対応）"}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2"
            lang="ja"
            disabled={busy}
          />
          <button type="submit" disabled={busy || !draft.trim()} className="rounded-xl bg-sky-700 px-4 py-2 text-white disabled:opacity-40">
            送信
          </button>
        </form>
        {(error || stt.error) && <p className="px-4 pb-3 text-sm text-rose-700">{error ?? stt.error}</p>}
      </section>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 font-semibold">
            <Gloss ja="診察" />・<Gloss ja="検査" />
          </h2>
          <p className="mb-3 text-xs text-slate-500">問診が済んだら、必要な所見を開いてください。</p>
          <button type="button" className="mb-2 w-full rounded-lg border px-3 py-1.5 text-left text-sm" onClick={() => setShowVitals(true)}>
            バイタルサイン
          </button>
          {showVitals && (
            <p className="mb-3 rounded-lg bg-slate-50 p-2 text-sm">
              体温 {c.vitals.temperature}℃、脈拍 {c.vitals.heartRate}/分、血圧 {c.vitals.systolic}/{c.vitals.diastolic}mmHg、呼吸数 {c.vitals.respiratoryRate}/分、SpO2 {c.vitals.spo2}%、意識 {c.vitals.consciousness}
            </p>
          )}
          {findingsByRegion.map((r) => (
            <div key={r} className="mb-2">
              <p className="text-xs font-medium text-slate-500">{REGION_LABEL[r]}</p>
              <div className="flex flex-wrap gap-1">
                {MANEUVERS.filter((m) => c.examFindings.some((f) => f.region === r && f.maneuver === m)).map((m) => {
                  const key = `${r}:${m}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRevealed((s) => new Set(s).add(key))}
                      className={`rounded-full border px-2.5 py-0.5 text-xs ${revealed.has(key) ? "border-sky-600 bg-sky-50" : "border-slate-300"}`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
              <AnimatePresence>
                {c.examFindings
                  .filter((f) => revealed.has(`${f.region}:${f.maneuver}`) && f.region === r)
                  .map((f) => (
                    <motion.p key={f.ja} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-1 text-sm">
                      {f.site && <span className="text-slate-500">［{f.site}］</span>}
                      {f.ja}
                      <EnNote>{f.en}</EnNote>
                    </motion.p>
                  ))}
              </AnimatePresence>
            </div>
          ))}
          <div className="mt-3 flex gap-2">
            <button type="button" className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => setRevealed((s) => new Set(s).add("labs"))}>
              血液・尿検査
            </button>
            <button type="button" className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => setRevealed((s) => new Set(s).add("imaging"))}>
              画像・心電図
            </button>
          </div>
          {revealed.has("labs") && (
            <table className="mt-2 w-full text-sm">
              <tbody>
                {c.labs.map((l) => (
                  <tr key={l.name} className="border-b border-slate-100">
                    <td className="py-0.5">{l.name}</td>
                    <td className={`py-0.5 text-right ${l.flag === "H" ? "text-rose-700" : l.flag === "L" ? "text-sky-700" : ""}`}>
                      {l.value} {l.unit} {l.flag !== "N" && l.flag}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {revealed.has("imaging") &&
            c.imaging.map((im) => (
              <p key={im.modality} className="mt-2 text-sm">
                <span className="font-medium">{im.modality}：</span>
                {im.ja}
                <EnNote>{im.en}</EnNote>
              </p>
            ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 font-semibold">
            <Gloss ja="診断" />
          </h2>
          <input
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="最も考えられる診断"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
            lang="ja"
          />
          <button
            type="button"
            disabled={busy}
            onClick={finish}
            className="mt-3 w-full rounded-xl bg-slate-800 px-4 py-2 font-medium text-white disabled:opacity-40"
          >
            終了して<Gloss ja="振り返り" plain />
          </button>
          <button type="button" onClick={onExit} className="mt-2 w-full text-sm text-slate-500 hover:underline">
            患者を選び直す
          </button>
        </div>
      </aside>
    </div>
  );
}

function Debrief({
  c,
  d,
  diagnosisGiven,
  exerciseIdx,
  onNextExercise,
  onExit,
}: {
  c: Case;
  d: DebriefResponse;
  diagnosisGiven: string;
  exerciseIdx: number;
  onNextExercise: () => void;
  onExit: () => void;
}) {
  const s = d.structured;
  const current = d.exercises[exerciseIdx];
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-semibold">
          <Gloss ja="振り返り" />
        </h2>
        <p className="mt-3 text-lg">
          診断：<span className="font-semibold">{s.diagnosis.ja}</span>
          <span className={`ml-3 rounded-full px-2 py-0.5 text-sm ${s.diagnosisCorrect ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
            {s.diagnosisCorrect ? "正解" : diagnosisGiven ? `あなたの答え：${diagnosisGiven}` : "未回答"}
          </span>
        </p>
        <EnNote>{s.diagnosis.en}</EnNote>
        {d.narrative && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3">
            <p>{d.narrative.assessmentJa}</p>
            <EnNote>{d.narrative.assessmentEn}</EnNote>
          </div>
        )}
        {d.narrativeError && <p className="mt-2 text-sm text-slate-500">（講評は取得できませんでした：{d.narrativeError}）</p>}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold">重要な所見</h3>
          <ul className="space-y-2 text-sm">
            {s.keyFindings.map((f) => (
              <li key={f.ja}>
                <span className="text-slate-500">［{f.source}］</span>
                {f.ja}
                <EnNote>{f.en}</EnNote>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold">聞き漏れた項目</h3>
          {s.missed.length === 0 ? (
            <p className="text-sm text-emerald-700">必須項目はすべて聞けました。</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {s.missed.map((t) => (
                <li key={t}>
                  <Gloss ja={TOPIC_LABELS[t].ja} en={TOPIC_LABELS[t].en} />
                  {c.keyPhrases.find((k) => k.topic === t) && (
                    <span className="ml-2 text-slate-600">例：{c.keyPhrases.find((k) => k.topic === t)!.ja}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold">使い続けたい表現</h3>
          <ul className="space-y-2 text-sm">
            {(d.narrative?.phrasesToKeep.length ? d.narrative.phrasesToKeep : c.keyPhrases.slice(0, 4)).map((p) => (
              <li key={p.ja}>
                {p.ja}
                <EnNote>{p.en}</EnNote>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold">言い方の間違い</h3>
          {d.mistakes.length === 0 ? (
            <p className="text-sm text-slate-600">指摘はありませんでした。</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {d.mistakes.map((m) => (
                <li key={m.original}>
                  <span className="line-through decoration-rose-400">{m.original}</span> → <span className="font-medium">{m.natural}</span>
                  <EnNote>{m.noteEn}</EnNote>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-2 font-semibold">ポイント</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {s.teachingPoints.map((t) => (
            <li key={t.ja}>
              {t.ja}
              <EnNote>{t.en}</EnNote>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-3 font-semibold">続けて2〜3分の練習</h3>
        {current ? (
          <ExerciseCard key={current.id} item={current} onDone={onNextExercise} />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p>今回の練習は終わりです。間違えた項目は、あとの練習に自然に混ざって出てきます。</p>
            <button type="button" onClick={onExit} className="mt-3 rounded-xl bg-sky-700 px-4 py-2 text-white">
              次の患者へ
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
