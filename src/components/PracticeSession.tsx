"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Case } from "@/lib/cases/schema";
import type { DrillQuestion } from "@/lib/drills/schema";
import type { ExerciseItem } from "@/lib/exercises/types";
import { itemsFromCase } from "@/lib/exercises/build";
import { addToPool, dueDrillIds, dueItems, stats } from "@/lib/storage/db";
import { ExerciseCard } from "./ExerciseCard";

/**
 * 今日の練習: a short mixed session. Due items from the user's own
 * mistakes come first; if the pool is thin, it tops up with seeds from
 * cases, and due drill questions are offered at the end.
 */
export function PracticeSession({ cases, drills }: { cases: Case[]; drills: DrillQuestion[] }) {
  const [items, setItems] = useState<ExerciseItem[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [dueDrills, setDueDrills] = useState<DrillQuestion[]>([]);
  const [summary, setSummary] = useState<{ attemptsToday: number; correctToday: number } | null>(null);

  useEffect(() => {
    (async () => {
      let due = await dueItems(6);
      if (due.length < 4) {
        // Top up with a few seeds from random cases, mixed across kinds.
        const seeds = cases.flatMap(itemsFromCase);
        const fresh = seeds.filter((s) => !due.some((d) => d.id === s.id));
        const pick: ExerciseItem[] = [];
        for (let i = 0; i < fresh.length && pick.length < 6 - due.length; i++) {
          const s = fresh[Math.floor(Math.random() * fresh.length)];
          if (!pick.some((p) => p.id === s.id || p.kind === s.kind)) pick.push(s);
        }
        await addToPool(pick);
        due = [...due, ...pick];
      }
      setItems(due);
      const ids = await dueDrillIds(3);
      setDueDrills(drills.filter((d) => ids.includes(d.id)));
    })().catch(() => setItems([]));
  }, [cases, drills]);

  useEffect(() => {
    if (items && idx >= items.length) stats().then(setSummary).catch(() => {});
  }, [items, idx]);

  if (!items) return <p className="text-slate-500">準備中…</p>;
  const current = items[idx];

  if (!current) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-lg font-semibold">今日の練習はここまでです。</p>
        {summary && (
          <p className="mt-1 text-slate-600">
            今日の解答 {summary.attemptsToday} 問、うち正解 {summary.correctToday} 問
          </p>
        )}
        {dueDrills.length > 0 && <p className="mt-3">見直したい国試問題が {dueDrills.length} 問あります。</p>}
        <div className="mt-4 flex gap-3">
          <Link href="/interview" className="rounded-xl bg-sky-700 px-4 py-2 text-white">
            問診をする
          </Link>
          <Link href="/drills" className="rounded-xl border border-sky-700 px-4 py-2 text-sky-800">
            国試ドリル
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">
        {idx + 1} / {items.length}
      </p>
      <ExerciseCard key={current.id} item={current} onDone={() => setIdx((i) => i + 1)} />
    </div>
  );
}
