import raw from "@/data/drills.json";
import { DrillQuestionSchema, type DrillQuestion } from "./schema";
import type { Area } from "@/lib/cases/schema";

export const DRILLS: DrillQuestion[] = (raw as unknown[]).map((q) => DrillQuestionSchema.parse(q));

export function drillsByArea(area: Area | "all"): DrillQuestion[] {
  return area === "all" ? DRILLS : DRILLS.filter((q) => q.area === area);
}

export function getDrill(id: string): DrillQuestion | undefined {
  return DRILLS.find((q) => q.id === id);
}

/** Grade a 5-choice item: exact set match, 国試-style (no partial credit). */
export function gradeDrill(q: DrillQuestion, selected: number[]): boolean {
  const a = [...new Set(selected)].sort();
  const b = [...q.answer].sort();
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * A presentation order: `order[displayPos]` is the original option index.
 * Options are reshuffled on every attempt, so a repeated item cannot be
 * answered from the remembered letter.
 */
export function shuffledOrder(n = 5, rand: () => number = Math.random): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Display labels (a–e by position) for a set of original option indices. */
export function displayLabels(order: number[], originalIdxs: number[]): string[] {
  return originalIdxs
    .map((o) => order.indexOf(o))
    .sort((x, y) => x - y)
    .map((pos) => "abcde"[pos]);
}

/** Seconds allowed per item in timed mode. The real exam gives roughly 1.5–2 min per item. */
export const SECONDS_PER_ITEM = { 一般: 60, 臨床: 120 } as const;
