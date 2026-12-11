"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { AREAS, type Area } from "@/lib/cases/schema";
import { OPTION_LABELS, type DrillQuestion } from "@/lib/drills/schema";
import { gradeDrill, SECONDS_PER_ITEM } from "@/lib/drills/index";
import type { ExerciseItem } from "@/lib/exercises/types";
import { interleave } from "@/lib/srs/schedule";
import { dueDrillIds, dueItems, generatedDrills, recordAttempt, saveGeneratedDrill } from "@/lib/storage/db";
import { ExerciseCard } from "./ExerciseCard";
import { EnNote, Gloss } from "./Gloss";

type Step = { type: "q"; q: DrillQuestion } | { type: "x"; item: ExerciseItem };

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function DrillRunner({ seedDrills }: { seedDrills: DrillQuestion[] }) {
  const [area, setArea] = useState<Area | "all">("all");
  const [timed, setTimed] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [extra, setExtra] = useState<DrillQuestion[]>([]);
  const [claude, setClaude] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    generatedDrills().then(setExtra).catch(() => {});
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => setClaude(Boolean(c.claude)))
      .catch(() => {});
  }, []);

  const pool = [...seedDrills, ...extra].filter((q) => area === "all" || q.area === area);

  async function start() {
    // Questions the user missed earlier and that are due again come first.
    const dueIds = await dueDrillIds(5).catch(() => [] as string[]);
    const dueQs = pool.filter((q) => dueIds.includes(q.id));
    const rest = shuffle(pool.filter((q) => !dueIds.includes(q.id)));
    const qs = shuffle([...dueQs, ...rest].slice(0, 10));
    const exercises = await dueItems(Math.ceil(qs.length / 3)).catch(() => []);
    setSteps(interleave<Step, Step>(qs.map((q) => ({ type: "q", q })), exercises.map((item) => ({ type: "x", item })), 3));
    setIdx(0);
    setScore({ right: 0, total: 0 });
  }

  async function generate() {
    if (area === "all") return;
    setGenBusy(true);
    setGenError(null);
    try {
      const res = await fetch("/api/drills/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area, avoidStems: pool.map((q) => q.stem).slice(0, 20) }),
      });
      const q = await res.json();
      if (!res.ok) throw new Error(q.error);
      await saveGeneratedDrill(q);
      setExtra((e) => [...e, q]);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "生成に失敗しました");
    } finally {
      setGenBusy(false);
    }
  }

  if (!steps) {
    return (
      <div className="space-y-5">
        <div>
          <p className="mb-2 font-medium">
            <Gloss ja="分野" />
          </p>
          <div className="flex flex-wrap gap-2">
            {(["all", ...AREAS] as const).map((a) => {
              const n = [...seedDrills, ...extra].filter((q) => a === "all" || q.area === a).length;
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => setArea(a)}
                  className={`rounded-full border px-3 py-1 text-sm ${area === a ? "border-sky-700 bg-sky-700 text-white" : "border-slate-300 bg-white"}`}
                >
                  {a === "all" ? "すべて" : a} <span className="opacity-60">{n}</span>
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
          <Gloss ja="時間制限" />（一般 {SECONDS_PER_ITEM.一般}秒・臨床 {SECONDS_PER_ITEM.臨床}秒）
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={pool.length === 0} onClick={start} className="rounded-xl bg-sky-700 px-5 py-2 font-medium text-white disabled:opacity-40">
            開始（{Math.min(10, pool.length)}問）
          </button>
          {claude && area !== "all" && (
            <button type="button" disabled={genBusy} onClick={generate} className="rounded-xl border border-sky-700 px-4 py-2 text-sky-800 disabled:opacity-40">
              {genBusy ? "作成中…" : `${area}のオリジナル問題を1問作る`}
            </button>
          )}
        </div>
        {genError && <p className="text-sm text-rose-700">{genError}</p>}
        <p className="text-xs text-slate-500">問題はすべてこのアプリのために作成したオリジナルです。実際の国試問題は使用していません。</p>
      </div>
    );
  }

  const step = steps[idx];
  const next = () => setIdx((i) => i + 1);

  if (!step) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-xl font-semibold">
          {score.right} / {score.total} 問正解
        </p>
        <p className="mt-2 text-slate-600">間違えた問題は、日をおいてまた出題されます。</p>
        <button type="button" onClick={() => setSteps(null)} className="mt-4 rounded-xl bg-sky-700 px-4 py-2 text-white">
          もう一度
        </button>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">
        {idx + 1} / {steps.length}　正解 {score.right}
      </p>
      {step.type === "x" ? (
        <ExerciseCard key={step.item.id + idx} item={step.item} onDone={next} />
      ) : (
        <Question
          key={step.q.id + idx}
          q={step.q}
          timed={timed}
          onAnswered={(ok) => setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }))}
          onNext={next}
        />
      )}
    </div>
  );
}

function Question({ q, timed, onAnswered, onNext }: { q: DrillQuestion; timed: boolean; onAnswered: (ok: boolean) => void; onNext: () => void }) {
  const need = q.answer.length;
  const [selected, setSelected] = useState<number[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const [left, setLeft] = useState<number>(SECONDS_PER_ITEM[q.kind]);

  function submit(sel: number[]) {
    if (done !== null) return;
    const ok = gradeDrill(q, sel);
    setDone(ok);
    onAnswered(ok);
    void recordAttempt(`drill:${q.id}`, "drill", ok ? "correct" : "wrong", sel.map((i) => OPTION_LABELS[i]).join(","));
  }

  useEffect(() => {
    if (!timed || done !== null) return;
    // Time out inside the timer callback, so the effect body never sets state.
    const t = setTimeout(() => {
      if (left <= 1) submit(selected);
      setLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, left, done]);

  function toggle(i: number) {
    if (done !== null) return;
    if (need === 1) return submit([i]);
    setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length < need ? [...s, i] : s));
  }

  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
        <span>
          {q.area}・<Gloss ja={q.kind} />
          {q.source === "generated" && "・AI作成"}
        </span>
        {timed && done === null && <span className={`font-mono text-sm ${left <= 10 ? "text-rose-600" : ""}`}>{left}s</span>}
      </div>
      <p className="leading-relaxed">{q.stem}</p>
      <ol className="mt-4 space-y-2">
        {q.options.map((o, i) => {
          const isAns = q.answer.includes(i);
          const picked = selected.includes(i);
          const cls =
            done === null
              ? picked
                ? "border-sky-600 bg-sky-50"
                : "border-slate-200 hover:border-sky-400"
              : isAns
                ? "border-emerald-400 bg-emerald-50"
                : picked
                  ? "border-rose-300 bg-rose-50"
                  : "border-slate-200 opacity-70";
          return (
            <li key={i}>
              <button type="button" onClick={() => toggle(i)} className={`w-full rounded-xl border px-3 py-2 text-left ${cls}`}>
                <span className="mr-2 font-mono">{OPTION_LABELS[i]}</span>
                {o}
              </button>
            </li>
          );
        })}
      </ol>
      {need === 2 && done === null && (
        <button type="button" disabled={selected.length !== 2} onClick={() => submit(selected)} className="mt-3 rounded-xl bg-sky-700 px-4 py-2 text-white disabled:opacity-40">
          解答する
        </button>
      )}
      {done !== null && (
        <div className={`mt-4 rounded-xl p-4 ${done ? "bg-emerald-50" : "bg-rose-50"}`}>
          <p className="font-semibold">
            {done ? "◯ 正解" : "✕ 不正解"}　<Gloss ja="正解" />：{q.answer.map((i) => OPTION_LABELS[i]).join("、")}
          </p>
          <p className="mt-2 text-sm leading-relaxed">
            <Gloss ja="解説" />：{q.explanationJa}
          </p>
          <EnNote>{q.notesEn}</EnNote>
          <button type="button" onClick={onNext} className="mt-3 rounded-lg bg-slate-800 px-4 py-1.5 text-sm text-white">
            次へ
          </button>
        </div>
      )}
    </motion.section>
  );
}
