import { describe, expect, it } from "vitest";
import { CaseSchema, patientView, AREAS } from "@/lib/cases/schema";
import { CASES, RAW_CASES } from "@/lib/cases";
import { normalizeJa } from "@/lib/text/ja";

function stringValues(x: unknown): string[] {
  if (typeof x === "string") return [x];
  if (x && typeof x === "object") return Object.values(x).flatMap(stringValues);
  return [];
}

describe("case schema", () => {
  it("seeds exactly 10 valid cases with unique ids", () => {
    expect(RAW_CASES).toHaveLength(10);
    for (const raw of RAW_CASES) {
      const r = CaseSchema.safeParse(raw);
      if (!r.success) throw new Error(JSON.stringify(r.error.issues, null, 2));
    }
    expect(new Set(CASES.map((c) => c.id)).size).toBe(10);
  });

  it("includes the four required cases", () => {
    const ids = CASES.map((c) => c.id);
    for (const id of ["appendicitis", "inferior-stemi", "cap-adrop", "nsaid-ulcer-bleeding"]) {
      expect(ids).toContain(id);
    }
  });

  it("keeps the required appendicitis findings", () => {
    const c = CASES.find((x) => x.id === "appendicitis")!;
    expect(c.history.location).toContain("みぞおち");
    expect(c.examFindings.some((f) => f.ja.includes("反跳痛"))).toBe(true);
    expect(c.labs.find((l) => l.name === "WBC")?.value).toBe("14,000");
    expect(c.labs.find((l) => l.name === "CRP")?.value).toBe("5.2");
  });

  it("only uses known areas", () => {
    for (const c of CASES) expect(AREAS).toContain(c.area);
  });

  it("never leaks the diagnosis into what the patient role sees", () => {
    for (const c of CASES) {
      const visible = stringValues(patientView(c)).map(normalizeJa).join("|");
      for (const term of [c.hiddenDiagnosis.ja, ...c.hiddenDiagnosis.accepted]) {
        const t = normalizeJa(term);
        if (t.length < 3) continue; // skip very short abbreviations
        expect(visible.includes(t), `${c.id} leaks "${term}"`).toBe(false);
      }
    }
  });

  it("patient view excludes findings, labs, imaging and teaching points", () => {
    const v = patientView(CASES[0]) as Record<string, unknown>;
    for (const k of ["hiddenDiagnosis", "examFindings", "labs", "imaging", "teachingPoints", "exerciseSeeds"]) {
      expect(v).not.toHaveProperty(k);
    }
  });

  it("rejects a case with an out-of-range spot-clue answer", () => {
    const bad = structuredClone(RAW_CASES[0]) as { exerciseSeeds: { spotClue: { answerIndex: number }[] } };
    bad.exerciseSeeds.spotClue[0].answerIndex = 9;
    expect(CaseSchema.safeParse(bad).success).toBe(false);
  });

  it("requires a gynecologic history for women of reproductive age", () => {
    const c = structuredClone(RAW_CASES.find((r) => (r as { id: string }).id === "ectopic-pregnancy")) as {
      history: Record<string, string>;
    };
    delete c.history.gynecologic;
    expect(CaseSchema.safeParse(c).success).toBe(false);
  });

  it("fill-gap sentences contain the gap marker and every case seeds all five kinds", () => {
    for (const c of CASES) {
      const s = c.exerciseSeeds;
      expect(s.fixPhrase.length && s.quickReply.length && s.fillGap.length && s.explain.length && s.spotClue.length).toBeTruthy();
      for (const g of s.fillGap) expect(g.sentence).toContain("＿＿");
    }
  });
});
