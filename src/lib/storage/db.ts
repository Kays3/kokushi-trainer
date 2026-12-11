"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { ExerciseItem, Verdict } from "@/lib/exercises/types";
import { review, pickDue, type ReviewState } from "@/lib/srs/schedule";
import type { DrillQuestion } from "@/lib/drills/schema";

/** Everything stays in the browser (IndexedDB). Nothing is sent to a server except API calls. */
interface KokushiDB extends DBSchema {
  items: { key: string; value: ExerciseItem };
  reviews: { key: string; value: ReviewState; indexes: { due: number } };
  attempts: {
    key: number;
    value: { itemId: string; kind: string; verdict: Verdict; answer: string; at: number };
    indexes: { at: number };
  };
  interviews: {
    key: number;
    value: {
      caseId: string;
      at: number;
      transcript: { role: "doctor" | "patient"; text: string }[];
      corrections: { original: string; natural: string; noteEn: string }[];
      diagnosisGiven: string;
      diagnosisCorrect: boolean;
    };
    indexes: { at: number };
  };
  generatedDrills: { key: string; value: DrillQuestion };
}

let dbPromise: Promise<IDBPDatabase<KokushiDB>> | null = null;

export function db() {
  dbPromise ??= openDB<KokushiDB>("kokushi-trainer", 1, {
    upgrade(d) {
      d.createObjectStore("items", { keyPath: "id" });
      d.createObjectStore("reviews", { keyPath: "itemId" }).createIndex("due", "due");
      d.createObjectStore("attempts", { autoIncrement: true }).createIndex("at", "at");
      d.createObjectStore("interviews", { autoIncrement: true }).createIndex("at", "at");
      d.createObjectStore("generatedDrills", { keyPath: "id" });
    },
  });
  return dbPromise;
}

/** Put items into the review pool. New items are due immediately. */
export async function addToPool(items: ExerciseItem[], now = Date.now()) {
  const d = await db();
  const tx = d.transaction(["items", "reviews"], "readwrite");
  for (const item of items) {
    await tx.objectStore("items").put(item);
    const existing = await tx.objectStore("reviews").get(item.id);
    if (!existing) {
      await tx.objectStore("reviews").put({
        itemId: item.id,
        box: 0,
        due: now,
        reps: 0,
        lapses: 0,
        lastVerdict: "wrong",
        updatedAt: now,
      });
    }
  }
  await tx.done;
}

/** Record an answer and move the item on the hidden schedule. */
export async function recordAttempt(itemId: string, kind: string, verdict: Verdict, answer: string, now = Date.now()) {
  const d = await db();
  const prev = await d.get("reviews", itemId);
  await d.put("reviews", review(prev, itemId, verdict, now));
  await d.add("attempts", { itemId, kind, verdict, answer, at: now });
}

export async function dueItems(limit: number, now = Date.now()): Promise<ExerciseItem[]> {
  const d = await db();
  const states = await d.getAll("reviews");
  const due = pickDue(states, now, limit);
  const items = await Promise.all(due.map((s) => d.get("items", s.itemId)));
  return items.filter((x): x is ExerciseItem => Boolean(x));
}

export async function dueDrillIds(limit: number, now = Date.now()): Promise<string[]> {
  const d = await db();
  const states = (await d.getAll("reviews")).filter((s) => s.itemId.startsWith("drill:"));
  return pickDue(states, now, limit).map((s) => s.itemId.slice("drill:".length));
}

/**
 * Drill ids whose most recent attempt was wrong, most recent first. Read
 * from stored review state, so the list survives a reload and does not wait
 * for the item to fall due.
 */
export async function missedDrillIds(): Promise<string[]> {
  const states = await (await db()).getAll("reviews");
  return states
    .filter((s) => s.itemId.startsWith("drill:") && s.lastVerdict === "wrong")
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((s) => s.itemId.slice("drill:".length));
}

export async function saveInterview(v: KokushiDB["interviews"]["value"]) {
  return (await db()).add("interviews", v);
}

export async function recentInterviews(n = 10) {
  const all = await (await db()).getAllFromIndex("interviews", "at");
  return all.slice(-n).reverse();
}

export async function stats(now = Date.now()) {
  const d = await db();
  const [attempts, reviews] = await Promise.all([d.getAll("attempts"), d.getAll("reviews")]);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todays = attempts.filter((a) => a.at >= today.getTime());
  return {
    attemptsToday: todays.length,
    correctToday: todays.filter((a) => a.verdict === "correct").length,
    dueNow: reviews.filter((r) => r.due <= now).length,
    totalItems: reviews.length,
  };
}

export async function saveGeneratedDrill(q: DrillQuestion) {
  await (await db()).put("generatedDrills", q);
}

export async function generatedDrills(): Promise<DrillQuestion[]> {
  return (await db()).getAll("generatedDrills");
}
