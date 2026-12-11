import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CorrectionSchema, DebriefNarrativeSchema, ExerciseGradeSchema, PatientTurnSchema } from "@/lib/claude/prompts";

// The OpenAI back-end sends each response schema as JSON Schema. A schema
// that zod cannot convert would only fail at request time, so check here.
describe("model response schemas convert to JSON Schema", () => {
  const schemas = { PatientTurnSchema, CorrectionSchema, DebriefNarrativeSchema, ExerciseGradeSchema };
  for (const [name, s] of Object.entries(schemas)) {
    it(name, () => {
      const js = z.toJSONSchema(s) as { type?: string; properties?: object };
      expect(js.type).toBe("object");
      expect(Object.keys(js.properties ?? {}).length).toBeGreaterThan(0);
    });
  }
});
