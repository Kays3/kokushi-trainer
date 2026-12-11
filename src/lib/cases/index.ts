import { CaseSchema, type Case } from "./schema";
import appendicitis from "@/data/cases/appendicitis.json";
import inferiorStemi from "@/data/cases/inferior-stemi.json";
import capAdrop from "@/data/cases/cap-adrop.json";
import nsaidUlcer from "@/data/cases/nsaid-ulcer-bleeding.json";
import cholecystitis from "@/data/cases/acute-cholecystitis.json";
import ureteralStone from "@/data/cases/ureteral-stone.json";
import sah from "@/data/cases/subarachnoid-hemorrhage.json";
import graves from "@/data/cases/graves-disease.json";
import ida from "@/data/cases/iron-deficiency-anemia.json";
import ectopic from "@/data/cases/ectopic-pregnancy.json";

export const RAW_CASES: unknown[] = [
  appendicitis,
  inferiorStemi,
  capAdrop,
  nsaidUlcer,
  cholecystitis,
  ureteralStone,
  sah,
  graves,
  ida,
  ectopic,
];

/** Parsed once at module load; a malformed case fails loudly in dev and in tests. */
export const CASES: Case[] = RAW_CASES.map((raw) => CaseSchema.parse(raw));

const byId = new Map(CASES.map((c) => [c.id, c]));

export function getCase(id: string): Case | undefined {
  return byId.get(id);
}
