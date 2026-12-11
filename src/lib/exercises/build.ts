import type { Case } from "@/lib/cases/schema";
import type { ExerciseItem } from "./types";

/** Stable short hash so the same mistake always maps to the same item id. */
export function hashId(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Every seed exercise in a case, with deterministic ids. */
export function itemsFromCase(c: Case): ExerciseItem[] {
  const s = c.exerciseSeeds;
  const out: ExerciseItem[] = [];
  s.fixPhrase.forEach((x, i) =>
    out.push({ id: `${c.id}:fixPhrase:${i}`, caseId: c.id, origin: "seed", kind: "fixPhrase", ...x }),
  );
  s.quickReply.forEach((x, i) =>
    out.push({ id: `${c.id}:quickReply:${i}`, caseId: c.id, origin: "seed", kind: "quickReply", ...x }),
  );
  s.fillGap.forEach((x, i) =>
    out.push({
      id: `${c.id}:fillGap:${i}`,
      caseId: c.id,
      origin: "seed",
      kind: "fillGap",
      ...x,
      alternatives: x.alternatives ?? [],
    }),
  );
  s.explain.forEach((x, i) =>
    out.push({ id: `${c.id}:explain:${i}`, caseId: c.id, origin: "seed", kind: "explain", ...x }),
  );
  s.spotClue.forEach((x, i) =>
    out.push({ id: `${c.id}:spotClue:${i}`, caseId: c.id, origin: "seed", kind: "spotClue", ...x }),
  );
  return out;
}

/** A correction from the interview becomes a fix-the-phrase item. */
export function itemFromCorrection(
  correction: { original: string; natural: string; noteEn: string },
  caseId?: string,
): ExerciseItem {
  return {
    id: `mistake:${hashId(correction.original)}`,
    caseId,
    origin: "mistake",
    kind: "fixPhrase",
    unnatural: correction.original,
    natural: correction.natural,
    noteEn: correction.noteEn,
  };
}

/**
 * Pick a short follow-up set right after a case: the user's own
 * corrections first, then one or two seeds of different kinds.
 */
export function followUpSet(c: Case, mistakes: ExerciseItem[], size = 3): ExerciseItem[] {
  const picked: ExerciseItem[] = mistakes.slice(0, Math.min(2, size));
  const seeds = itemsFromCase(c);
  const kindsUsed = new Set(picked.map((p) => p.kind));
  for (const kind of ["quickReply", "fillGap", "explain", "spotClue", "fixPhrase"] as const) {
    if (picked.length >= size) break;
    if (kindsUsed.has(kind)) continue;
    const seed = seeds.find((x) => x.kind === kind);
    if (seed) {
      picked.push(seed);
      kindsUsed.add(kind);
    }
  }
  return picked;
}
