import type { EvidenceStatus, MistakeDraft, MistakeRecord } from "@/lib/chat-types";

export type MistakeFilters = {
  search: string;
  topic: string;
  errorType: string;
  reviewStatus: string;
};

export function isMistakeDraft(value: unknown): value is MistakeDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  const stringFields = [
    "question",
    "userAnswer",
    "correctAnswer",
    "topic",
    "knowledgeConcept",
    "errorType",
    "mistakeExplanation",
    "formulaOrTakeaway",
    "uncertaintyNote",
  ];
  const status = draft.evidenceStatus as EvidenceStatus;
  return (
    stringFields.every((field) => typeof draft[field] === "string") &&
    Array.isArray(draft.answerChoices) &&
    draft.answerChoices.every((item) => typeof item === "string") &&
    Array.isArray(draft.curriculumReferences) &&
    draft.curriculumReferences.every((item) => typeof item === "string") &&
    ["sufficient", "partial", "insufficient"].includes(status)
  );
}

export function matchesMistakeFilters(mistake: MistakeRecord, filters: MistakeFilters) {
  const query = filters.search.trim().toLowerCase();
  const searchable = [
    mistake.question,
    mistake.knowledgeConcept,
    mistake.mistakeExplanation,
    mistake.formulaOrTakeaway,
    mistake.correctAnswer,
    ...mistake.answerChoices,
  ].join(" ").toLowerCase();
  return (
    (!query || searchable.includes(query)) &&
    (!filters.topic || mistake.topic === filters.topic) &&
    (!filters.errorType || mistake.errorType === filters.errorType) &&
    (!filters.reviewStatus ||
      (filters.reviewStatus === "reviewed" ? mistake.reviewed : !mistake.reviewed))
  );
}
