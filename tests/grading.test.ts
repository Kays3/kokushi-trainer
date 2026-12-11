import { describe, expect, it } from "vitest";
import { gradeLocal, needsModelGrading } from "@/lib/exercises/grade";
import { itemsFromCase, itemFromCorrection, followUpSet } from "@/lib/exercises/build";
import { ExerciseItemSchema, type ExerciseItem } from "@/lib/exercises/types";
import { CASES, getCase } from "@/lib/cases";
import { DRILLS, gradeDrill } from "@/lib/drills";
import { normalizeJa, similarity, detectTopics } from "@/lib/text/ja";

const fill: ExerciseItem = {
  id: "t:fill",
  origin: "seed",
  kind: "fillGap",
  sentence: "痛みは＿＿から右下腹部へ移動した。",
  answer: "心窩部",
  alternatives: ["みぞおち"],
  hintEn: "epigastrium",
};

describe("Japanese normalization", () => {
  it("treats katakana, full-width and punctuation as equal", () => {
    expect(normalizeJa("ミゾオチ。")).toBe(normalizeJa("みぞおち"));
    expect(normalizeJa("ＣＲＰ　５．２")).toBe(normalizeJa("crp5.2"));
  });
  it("similarity is 1 for identical and low for unrelated text", () => {
    expect(similarity("採血させてください", "採血させてください")).toBe(1);
    expect(similarity("採血させてください", "タバコは吸われますか")).toBeLessThan(0.2);
  });
  it("detects history topics in typical questions", () => {
    expect(detectTopics("痛みはいつから始まりましたか")).toContain("onset");
    expect(detectTopics("どのくらい続いていますか")).toContain("duration");
    expect(detectTopics("痛いはどのぐらいにしてますか")).toContain("duration");
    expect(detectTopics("タバコは吸われますか")).toContain("social");
    expect(detectTopics("最後の生理はいつでしたか")).toContain("gynecologic");
  });
});

describe("local grading", () => {
  it("fill-gap: exact, alternative and kana variants are correct", () => {
    expect(gradeLocal(fill, "心窩部").verdict).toBe("correct");
    expect(gradeLocal(fill, "ミゾオチ").verdict).toBe("correct");
    expect(gradeLocal(fill, "右下腹部").verdict).toBe("wrong");
    expect(gradeLocal(fill, "").verdict).toBe("wrong");
  });

  it("fix-phrase: the natural form passes, repeating the error fails", () => {
    const item = itemFromCorrection({ original: "献血してもいいですか。", natural: "採血してもよろしいですか。", noteEn: "x" });
    expect(gradeLocal(item, "採血してもよろしいですか").verdict).toBe("correct");
    expect(gradeLocal(item, "献血してもいいですか").verdict).toBe("wrong");
  });

  it("quick-reply: a question on the target topic is correct", () => {
    const c = getCase("appendicitis")!;
    const item = itemsFromCase(c).find((x) => x.kind === "quickReply" && x.targetTopic === "location")!;
    expect(gradeLocal(item, "今はどこが痛みますか").verdict).toBe("correct");
    expect(gradeLocal(item, "ありがとうございます").verdict).toBe("wrong");
  });

  it("explain: plain words pass, repeating the jargon does not", () => {
    const c = getCase("appendicitis")!;
    const item = itemsFromCase(c).find((x) => x.kind === "explain" && x.term === "急性虫垂炎")!;
    expect(gradeLocal(item, "いわゆる盲腸で、腸の一部に炎症が起きています").verdict).toBe("correct");
    expect(gradeLocal(item, "急性虫垂炎です").verdict).not.toBe("correct");
  });

  it("spot-clue: grades by option index", () => {
    const item = itemsFromCase(CASES[0]).find((x) => x.kind === "spotClue")!;
    if (item.kind !== "spotClue") throw new Error();
    expect(gradeLocal(item, item.answerIndex).verdict).toBe("correct");
    expect(gradeLocal(item, (item.answerIndex + 1) % item.options.length).verdict).toBe("wrong");
  });

  it("only free-speech kinds go to the model grader", () => {
    expect(needsModelGrading(fill)).toBe(false);
    const fp = itemFromCorrection({ original: "a", natural: "b", noteEn: "c" });
    expect(needsModelGrading(fp)).toBe(true);
  });
});

describe("exercise items", () => {
  it("every seeded item validates and ids are unique", () => {
    const all = CASES.flatMap(itemsFromCase);
    for (const it of all) expect(ExerciseItemSchema.safeParse(it).success).toBe(true);
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
  });
  it("the same mistake always maps to the same item id", () => {
    const a = itemFromCorrection({ original: "献血", natural: "採血", noteEn: "" });
    const b = itemFromCorrection({ original: "献血", natural: "採血させてください", noteEn: "" });
    expect(a.id).toBe(b.id);
  });
  it("follow-up set puts the user's own mistakes first and mixes kinds", () => {
    const c = getCase("cap-adrop")!;
    const m = itemFromCorrection({ original: "息は苦しいになりますか", natural: "息苦しさはありますか", noteEn: "" }, c.id);
    const set = followUpSet(c, [m], 3);
    expect(set[0].id).toBe(m.id);
    expect(set).toHaveLength(3);
    expect(new Set(set.map((x) => x.kind)).size).toBe(3);
  });
});

describe("drills", () => {
  it("covers all 16 areas and grades exact sets only", () => {
    expect(new Set(DRILLS.map((d) => d.area)).size).toBe(16);
    const two = DRILLS.find((d) => d.answer.length === 2)!;
    expect(gradeDrill(two, two.answer)).toBe(true);
    expect(gradeDrill(two, [...two.answer].reverse())).toBe(true);
    expect(gradeDrill(two, [two.answer[0]])).toBe(false);
    const one = DRILLS.find((d) => d.answer.length === 1)!;
    expect(gradeDrill(one, [(one.answer[0] + 1) % 5])).toBe(false);
  });
});
