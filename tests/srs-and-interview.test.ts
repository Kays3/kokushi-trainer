import { describe, expect, it } from "vitest";
import { review, pickDue, interleave, INTERVALS, MAX_BOX } from "@/lib/srs/schedule";
import { getCase } from "@/lib/cases";
import {
  buildDebrief,
  checkDiagnosis,
  itemsFromMissedTopics,
  offlineCorrection,
  offlinePatientReply,
} from "@/lib/interview/logic";
import { patientSystemPrompt } from "@/lib/claude/prompts";

const T0 = 1_700_000_000_000;

describe("hidden spacing schedule", () => {
  it("moves up a box on correct and resets on wrong", () => {
    let s = review(undefined, "x", "correct", T0);
    expect(s.box).toBe(1);
    expect(s.due).toBe(T0 + INTERVALS[1]);
    s = review(s, "x", "correct", s.due);
    expect(s.box).toBe(2);
    s = review(s, "x", "wrong", s.due);
    expect(s.box).toBe(0);
    expect(s.lapses).toBe(1);
    expect(s.due - s.updatedAt).toBe(INTERVALS[0]); // back within the session
  });
  it("caps at the last box", () => {
    let s = review(undefined, "x", "correct", T0);
    for (let i = 0; i < 10; i++) s = review(s, "x", "correct", s.due);
    expect(s.box).toBe(MAX_BOX);
  });
  it("items the user keeps missing come first", () => {
    const often = { ...review(undefined, "a", "wrong", T0), lapses: 4 };
    const once = review(undefined, "b", "wrong", T0);
    const notDue = review(undefined, "c", "correct", T0);
    const picked = pickDue([once, notDue, often], T0 + INTERVALS[0], 5);
    expect(picked.map((p) => p.itemId)).toEqual(["a", "b"]);
  });
  it("interleaves one exercise after every N main items", () => {
    expect(interleave([1, 2, 3, 4, 5, 6], ["x", "y", "z"], 3)).toEqual([1, 2, 3, "x", 4, 5, 6, "y", "z"]);
  });
});

describe("interview logic", () => {
  const c = getCase("appendicitis")!;

  it("offline patient answers from the script only", () => {
    expect(offlinePatientReply(c, "いつから痛みますか").reply).toContain(c.history.onset);
    expect(offlinePatientReply(c, "お薬は飲んでいますか").reply).toContain(c.history.medications);
    expect(offlinePatientReply(c, "えーと").reply).toMatch(/もう一度/);
  });

  it("offline coach catches the classic errors", () => {
    expect(offlineCorrection("献血してもいいですか")?.natural).toContain("採血");
    expect(offlineCorrection("どのぐらいにしてますか")?.natural).toBe("どのくらい続いていますか。");
    expect(offlineCorrection("いつから痛みますか")).toBeNull();
  });

  it("accepts synonyms for the diagnosis", () => {
    expect(checkDiagnosis(c, "急性虫垂炎")).toBe(true);
    expect(checkDiagnosis(c, "アッペだと思います")).toBe(true);
    expect(checkDiagnosis(c, "胃腸炎")).toBe(false);
    expect(checkDiagnosis(c, "")).toBe(false);
  });

  it("debrief lists missed essential topics and turns them into quick replies", () => {
    const d = buildDebrief(c, [{ role: "doctor", text: "いつから痛みますか" }], "虫垂炎", []);
    expect(d.diagnosisCorrect).toBe(true);
    expect(d.missed).not.toContain("onset");
    expect(d.missed).toContain("location");
    expect(d.keyFindings.some((f) => f.ja.includes("WBC 14,000"))).toBe(true);
    const items = itemsFromMissedTopics(c, d.missed);
    expect(items.every((i) => i.kind === "quickReply" && d.missed.includes(i.targetTopic))).toBe(true);
  });

  it("topics reported by the model count as covered", () => {
    const d = buildDebrief(c, [], "", [["location", "associated"]]);
    expect(d.missed).not.toContain("location");
  });

  it("patient prompt contains the script but not the diagnosis or findings", () => {
    const p = patientSystemPrompt(c);
    expect(p).toContain(c.history.onset);
    expect(p).not.toContain(c.hiddenDiagnosis.ja);
    expect(p).not.toContain("反跳痛");
    expect(p).not.toContain("14,000");
  });
});
