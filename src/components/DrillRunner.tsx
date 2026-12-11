"use client";

import { useEffect, useState } from "react";
import { animate, AnimatePresence, motion } from "motion/react";
import { AREAS, type Area } from "@/lib/cases/schema";
import { OPTION_LABELS, type DrillQuestion } from "@/lib/drills/schema";
import { displayLabels, gradeDrill, SECONDS_PER_ITEM, shuffledOrder } from "@/lib/drills/index";
import type { ExerciseItem } from "@/lib/exercises/types";
import { interleave } from "@/lib/srs/schedule";
import { dueDrillIds, dueItems, generatedDrills, missedDrillIds, recordAttempt, saveGeneratedDrill } from "@/lib/storage/db";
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
  /** Missed items stored in IndexedDB: shown on the start screen, survives reloads. */
  const [missedIds, setMissedIds] = useState<string[]>([]);
  /** Items missed in the current run, for the end-of-session retry. */
  const [sessionMisses, setSessionMisses] = useState<DrillQuestion[]>([]);
  const [reviewMode, setReviewMode] = useState(false);

  useEffect(() => {
    missedDrillIds().then(setMissedIds).catch(() => {});
  }, [steps]);

  useEffect(() => {
    generatedDrills().then(setExtra).catch(() => {});
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => setClaude(Boolean(c.claude)))
      .catch(() => {});
  }, []);

  const all = [...seedDrills, ...extra];
  const pool = all.filter((q) => area === "all" || q.area === area);
  const missedQs = missedIds.map((id) => all.find((q) => q.id === id)).filter((q): q is DrillQuestion => Boolean(q));

  /** Re-attempt specific items now, without waiting for them to fall due and without interleaved exercises. */
  function startReview(qs: DrillQuestion[]) {
    setSteps(qs.map((q) => ({ type: "q", q })));
    setIdx(0);
    setScore({ right: 0, total: 0 });
    setSessionMisses([]);
    setReviewMode(true);
  }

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
    setSessionMisses([]);
    setReviewMode(false);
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
        {missedQs.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <p className="font-medium">
              <Gloss ja="復習" />：前回間違えた問題 {missedQs.length}問
            </p>
            <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
              {missedQs.slice(0, 5).map((q) => (
                <li key={q.id}>
                  {q.area}・{q.stem.slice(0, 36)}…
                </li>
              ))}
              {missedQs.length > 5 && <li>ほか{missedQs.length - 5}問</li>}
            </ul>
            <button type="button" onClick={() => startReview(missedQs)} className="mt-3 rounded-xl bg-rose-700 px-4 py-2 font-medium text-white">
              間違えた問題を解き直す（{missedQs.length}問・選択肢は並べ替え）
            </button>
          </div>
        )}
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
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-slate-200 bg-white p-6"
      >
        <div className="flex items-center gap-5">
          <ScoreRing right={score.right} total={score.total} />
          <p className="text-xl font-semibold">
            {score.right} / {score.total} 問正解{reviewMode && "（解き直し）"}
          </p>
        </div>
        {sessionMisses.length > 0 ? (
          <>
            <p className="mt-3 font-medium">間違えた問題</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
              {sessionMisses.map((q) => (
                <li key={q.id}>
                  {q.area}・{q.stem.slice(0, 40)}…
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-slate-600">選択肢の順番を変えて、今すぐ解き直せます。次回以降のセッションでも優先して出題されます。</p>
          </>
        ) : (
          <p className="mt-2 text-slate-600">全問正解です。</p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          {sessionMisses.length > 0 && (
            <button type="button" onClick={() => startReview(sessionMisses)} className="rounded-xl bg-rose-700 px-4 py-2 font-medium text-white">
              間違えた{sessionMisses.length}問を解き直す
            </button>
          )}
          <button type="button" onClick={() => setSteps(null)} className="rounded-xl bg-sky-700 px-4 py-2 text-white">
            メニューへ
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">
        {idx + 1} / {steps.length}　正解 {score.right}
      </p>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-sky-600 to-emerald-500"
          initial={false}
          animate={{ width: `${(idx / steps.length) * 100}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 22 }}
        />
      </div>
      <AnimatePresence mode="wait" initial={false}>
      {step.type === "x" ? (
        <motion.div key={step.item.id + idx} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24, transition: { duration: 0.15 } }}>
          <ExerciseCard item={step.item} onDone={next} />
        </motion.div>
      ) : (
        <Question
          key={step.q.id + idx}
          q={step.q}
          timed={timed}
          onAnswered={(ok) => {
            setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
            if (!ok) setSessionMisses((m) => (m.some((x) => x.id === step.q.id) ? m : [...m, step.q]));
          }}
          onNext={next}
        />
      )}
      </AnimatePresence>
    </div>
  );
}

/** Score as a ring that fills, with the percentage counting up. */
function ScoreRing({ right, total }: { right: number; total: number }) {
  const pct = total ? right / total : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const c = animate(0, Math.round(pct * 100), { duration: 1, ease: "easeOut", onUpdate: (v) => setShown(Math.round(v)) });
    return () => c.stop();
  }, [pct]);
  const R = 26;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r={R} fill="none" stroke="#e2e8f0" strokeWidth="6" />
        <motion.circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          stroke={pct >= 0.8 ? "#059669" : pct >= 0.5 ? "#0284c7" : "#e11d48"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - pct) }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold">{shown}%</span>
    </div>
  );
}

function Question({ q, timed, onAnswered, onNext }: { q: DrillQuestion; timed: boolean; onAnswered: (ok: boolean) => void; onNext: () => void }) {
  const need = q.answer.length;
  // order[displayPos] = original option index. `selected` always holds original indices.
  const [order] = useState(() => shuffledOrder(q.options.length));
  const [selected, setSelected] = useState<number[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const [left, setLeft] = useState<number>(SECONDS_PER_ITEM[q.kind]);

  function submit(sel: number[]) {
    if (done !== null) return;
    const ok = gradeDrill(q, sel);
    setDone(ok);
    setSelected(sel);
    onAnswered(ok);
    // Stored with the original a–e labels, as before shuffling existed.
    void recordAttempt(`drill:${q.id}`, "drill", ok ? "correct" : "wrong", [...sel].sort().map((i) => OPTION_LABELS[i]).join(","));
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

  function toggle(orig: number) {
    if (done !== null) return;
    if (need === 1) return submit([orig]);
    setSelected((s) => (s.includes(orig) ? s.filter((x) => x !== orig) : s.length < need ? [...s, orig] : s));
  }

  const notes = q.optionNotesJa;

  return (
    <motion.section
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.15 } }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
        <span>
          {q.area}・<Gloss ja={q.kind} />
          {q.source === "generated" && "・AI作成"}
        </span>
        {timed && done === null && <span className={`font-mono text-sm ${left <= 10 ? "text-rose-600" : ""}`}>{left}s</span>}
      </div>
      <p className="leading-relaxed">{q.stem}</p>
      {done !== null && (
        <motion.p
          initial={{ opacity: 0, scale: 0.94 }}
          animate={done ? { opacity: 1, scale: 1 } : { opacity: 1, scale: 1, x: [0, -6, 6, -4, 4, 0] }}
          transition={{ type: "spring", stiffness: 420, damping: 24, x: { duration: 0.4 } }}
          className={`mt-4 rounded-xl px-4 py-2 font-semibold ${done ? "bg-emerald-50" : "bg-rose-50"}`}
          data-testid="verdict"
        >
          {done ? "◯ 正解" : "✕ 不正解"}　<Gloss ja="正解" />：{displayLabels(order, q.answer).join("、")}
          {!done && <span className="font-normal">　あなたの解答：{selected.length ? displayLabels(order, selected).join("、") : "なし（時間切れ）"}</span>}
        </motion.p>
      )}
      <ol className="mt-4 space-y-2">
        {order.map((orig, pos) => {
          const isAns = q.answer.includes(orig);
          const picked = selected.includes(orig);
          const cls =
            done === null
              ? picked
                ? "border-sky-600 bg-sky-50"
                : "border-slate-200 hover:border-sky-400"
              : isAns
                ? "border-emerald-400 bg-emerald-50"
                : picked
                  ? "border-rose-400 bg-rose-50"
                  : "border-slate-200";
          return (
            <li key={orig} data-orig={orig}>
              <motion.button
                type="button"
                onClick={() => toggle(orig)}
                disabled={done !== null}
                whileTap={done === null ? { scale: 0.985 } : undefined}
                animate={done !== null && isAns ? { scale: [1, 1.015, 1] } : undefined}
                transition={{ duration: 0.45 }}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-colors duration-300 ${cls}`}
              >
                <span className="mr-2 font-mono">{OPTION_LABELS[pos]}</span>
                {q.options[orig]}
                {done !== null && isAns && <span className="ml-2 text-xs font-semibold text-emerald-700">正解</span>}
                {done !== null && picked && !isAns && <span className="ml-2 text-xs font-semibold text-rose-700">あなたの選択</span>}
                {done !== null && notes && (
                  <motion.span
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.08 + pos * 0.06 }}
                    className={`mt-1 block text-sm leading-relaxed ${picked || isAns ? "text-slate-800" : "text-slate-600"}`}
                    data-testid="option-note"
                  >
                    {notes[orig]}
                  </motion.span>
                )}
              </motion.button>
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
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15 }}
          className="mt-4 rounded-xl bg-slate-50 p-4"
        >
          {q.pivotJa && (
            <p className="mb-2 text-sm leading-relaxed" data-testid="pivot">
              <span className="font-semibold">判断の分かれ目：</span>
              {q.pivotJa}
            </p>
          )}
          <p className="text-sm leading-relaxed">
            <Gloss ja="解説" />：{q.explanationJa}
          </p>
          <EnNote>{q.notesEn}</EnNote>
          {q.sources && q.sources.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
              {q.sources.map((s) => (
                <li key={s.url}>
                  出典：
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onNext} className="mt-3 rounded-lg bg-slate-800 px-4 py-1.5 text-sm text-white">
            次へ
          </button>
        </motion.div>
      )}
    </motion.section>
  );
}
