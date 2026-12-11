import type { Verdict } from "@/lib/exercises/types";

/**
 * A light Leitner schedule kept out of sight. The user never sees boxes or
 * due dates; the session builder just pulls items that are due, weighting
 * the ones they keep getting wrong.
 */
export interface ReviewState {
  itemId: string;
  box: number;
  due: number;
  reps: number;
  lapses: number;
  lastVerdict: Verdict;
  updatedAt: number;
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** Box → wait before the next appearance. Box 0 comes back within the same session. */
export const INTERVALS = [10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY] as const;
export const MAX_BOX = INTERVALS.length - 1;

export function review(prev: ReviewState | undefined, itemId: string, verdict: Verdict, now: number): ReviewState {
  const box0 = prev?.box ?? 0;
  let box: number;
  if (verdict === "correct") box = Math.min(MAX_BOX, prev ? box0 + 1 : 1);
  else if (verdict === "close") box = Math.max(0, Math.min(box0, 1));
  else box = 0;
  return {
    itemId,
    box,
    due: now + INTERVALS[box],
    reps: (prev?.reps ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (verdict === "wrong" ? 1 : 0),
    lastVerdict: verdict,
    updatedAt: now,
  };
}

export function isDue(s: ReviewState, now: number): boolean {
  return s.due <= now;
}

/** Higher = show sooner. Overdue time counts, and each lapse adds weight. */
export function priority(s: ReviewState, now: number): number {
  const overdueDays = Math.max(0, (now - s.due) / DAY);
  return overdueDays + s.lapses * 0.75 + (s.box === 0 ? 2 : 0);
}

export function pickDue(states: ReviewState[], now: number, limit: number): ReviewState[] {
  return states
    .filter((s) => isDue(s, now))
    .sort((a, b) => priority(b, now) - priority(a, now))
    .slice(0, limit);
}

/**
 * Interleave micro-exercises into a main sequence: one exercise after
 * every `every` main items. Exercises left over go at the end.
 */
export function interleave<A, B>(main: A[], extras: B[], every: number): Array<A | B> {
  const out: Array<A | B> = [];
  let j = 0;
  main.forEach((m, i) => {
    out.push(m);
    if ((i + 1) % every === 0 && j < extras.length) out.push(extras[j++]);
  });
  while (j < extras.length) out.push(extras[j++]);
  return out;
}
