import assert from "node:assert/strict";
import test from "node:test";
import type { MistakeRecord } from "../lib/chat-types.ts";
import { isMistakeDraft, matchesMistakeFilters } from "../lib/mistake-utils.ts";
import { createSampleMistakes } from "../lib/sample-mistakes.ts";

const record: MistakeRecord = {
  id: "mistake-1",
  createdAt: 1,
  updatedAt: 1,
  reviewed: false,
  question: "Which inventory method produces the highest ending inventory during inflation?",
  answerChoices: ["A. LIFO", "B. FIFO", "C. Weighted average"],
  userAnswer: "A",
  correctAnswer: "B",
  topic: "Financial Statement Analysis",
  knowledgeConcept: "Inventory valuation under inflation",
  errorType: "Concept Gap",
  mistakeExplanation: "FIFO retains newer, higher costs in ending inventory.",
  formulaOrTakeaway: "Inflation: FIFO ending inventory > LIFO ending inventory.",
  curriculumReferences: ["CFA Level I 2026 · Volume 3"],
  evidenceStatus: "sufficient",
  uncertaintyNote: "",
};

test("accepts a complete structured mistake draft and rejects missing evidence metadata", () => {
  const draft = Object.fromEntries(
    Object.entries(record).filter(([key]) => !["id", "createdAt", "updatedAt", "reviewed"].includes(key)),
  );
  assert.equal(isMistakeDraft(draft), true);
  assert.equal(isMistakeDraft({ ...draft, evidenceStatus: undefined }), false);
});

test("searches notebook content case-insensitively", () => {
  assert.equal(matchesMistakeFilters(record, { search: "FIFO", topic: "", errorType: "", reviewStatus: "" }), true);
  assert.equal(matchesMistakeFilters(record, { search: "duration", topic: "", errorType: "", reviewStatus: "" }), false);
});

test("filters by topic, error type, and review status", () => {
  assert.equal(matchesMistakeFilters(record, { search: "", topic: record.topic, errorType: record.errorType, reviewStatus: "unreviewed" }), true);
  assert.equal(matchesMistakeFilters(record, { search: "", topic: "Ethics", errorType: "", reviewStatus: "" }), false);
  assert.equal(matchesMistakeFilters(record, { search: "", topic: "", errorType: "", reviewStatus: "reviewed" }), false);
});

test("creates ten clearly labeled CFA demo records without screenshot data", () => {
  const samples = createSampleMistakes(123);
  assert.equal(samples.length, 10);
  assert.equal(new Set(samples.map((item) => item.topic)).size, 10);
  assert.ok(samples.every((item) => item.uncertaintyNote.includes("Demo record")));
  assert.ok(samples.every((item) => !JSON.stringify(item).includes("data:image")));
});
