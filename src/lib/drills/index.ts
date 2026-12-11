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

/** Seconds allowed per item in timed mode. The real exam gives roughly 1.5–2 min per item. */
export const SECONDS_PER_ITEM = { 一般: 60, 臨床: 120 } as const;
