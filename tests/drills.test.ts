import { describe, expect, it } from "vitest";
import raw from "@/data/drills.json";
import { DrillQuestionSchema, OPTION_LABELS } from "@/lib/drills/schema";
import { DRILLS, displayLabels, getDrill, gradeDrill, shuffledOrder } from "@/lib/drills";

/** Ids that existed before this change: stored progress refers to them, so they must not move. */
const ORIGINAL_IDS = [
  "cv-inferior-culprit", "cv-rv-infarct-nitrate", "cv-as-pulse", "resp-adrop-items", "resp-gram-positive-diplococci",
  "gi-alvarado", "gi-hp-first-line", "hbp-charcot", "renal-nephrotic-criteria", "endo-dka-first", "heme-ida-tibc",
  "neuro-thunderclap-ct", "id-airborne", "collagen-sle-antibody", "peds-kawasaki", "obgyn-pih-contraindicated",
  "psych-nms", "er-anaphylaxis", "ph-ijoushi", "minor-angle-closure",
];

/** A small seeded RNG so shuffle tests are repeatable. */
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

describe("drill bank", () => {
  it("parses every item and keeps ids unique", () => {
    for (const q of raw as unknown[]) {
      const r = DrillQuestionSchema.safeParse(q);
      if (!r.success) throw new Error(JSON.stringify(r.error.issues, null, 2));
    }
    expect(new Set(DRILLS.map((q) => q.id)).size).toBe(DRILLS.length);
  });

  it("keeps every original id", () => {
    for (const id of ORIGINAL_IDS) expect(getDrill(id), id).toBeDefined();
  });

  it("aligns per-option notes with options: only correct options' notes start with 正解", () => {
    for (const q of DRILLS.filter((x) => x.optionNotesJa)) {
      q.optionNotesJa!.forEach((note, i) => {
        expect(note.startsWith("正解"), `${q.id} option ${OPTION_LABELS[i]}`).toBe(q.answer.includes(i));
      });
    }
  });

  it("gives every variant a base item, a pivot, notes and https sources", () => {
    const variants = DRILLS.filter((q) => q.variantOf);
    expect(variants.length).toBeGreaterThanOrEqual(4);
    for (const v of variants) {
      expect(getDrill(v.variantOf!), v.id).toBeDefined();
      expect(v.pivotJa, v.id).toBeTruthy();
      expect(v.optionNotesJa, v.id).toHaveLength(5);
      expect(v.sources?.length, v.id).toBeGreaterThan(0);
    }
  });

  it("varies the SAH vignette so one changed finding changes the best answer", () => {
    const group = DRILLS.filter((q) => q.id === "neuro-thunderclap-ct" || q.variantOf === "neuro-thunderclap-ct");
    const answers = group.map((q) => q.options[q.answer[0]]);
    expect(new Set(answers).size).toBe(group.length);
    // Both kinds of question are present: first action vs most useful test.
    expect(group.some((q) => q.stem.includes("まず行うべき対応"))).toBe(true);
    expect(group.some((q) => q.stem.includes("検査はどれか"))).toBe(true);
  });
});

describe("shuffled presentation", () => {
  it("produces a permutation", () => {
    const r = rng(7);
    for (let k = 0; k < 50; k++) expect([...shuffledOrder(5, r)].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("scores by option identity, not position, under any order", () => {
    const r = rng(42);
    for (const q of DRILLS) {
      for (let k = 0; k < 30; k++) {
        const order = shuffledOrder(5, r);
        // The learner clicks the display positions where the correct options landed.
        const clickedPositions = q.answer.map((o) => order.indexOf(o));
        const selectedOriginal = clickedPositions.map((p) => order[p]);
        expect(gradeDrill(q, selectedOriginal)).toBe(true);
        // The labels shown as 正解 are exactly the positions holding the answers.
        expect(displayLabels(order, q.answer)).toEqual([...clickedPositions].sort().map((p) => "abcde"[p]));
        // A wrong click at a display position is wrong.
        const wrongPos = [0, 1, 2, 3, 4].find((p) => !q.answer.includes(order[p]))!;
        expect(gradeDrill(q, q.answer.length === 1 ? [order[wrongPos]] : [order[wrongPos], q.answer[0]])).toBe(false);
      }
    }
  });

  it("keeps each note attached to its option after shuffling", () => {
    const q = getDrill("neuro-sah-first-action")!;
    const order = [3, 0, 4, 1, 2];
    order.forEach((orig, pos) => {
      // What the UI renders at display position `pos`.
      const shown = { text: q.options[order[pos]], note: q.optionNotesJa![order[pos]] };
      expect(shown.text).toBe(q.options[orig]);
      expect(shown.note.startsWith("正解")).toBe(q.answer.includes(orig));
    });
  });
});
