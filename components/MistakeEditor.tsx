"use client";

import { FormEvent, useState } from "react";
import type { MistakeDraft, MistakeRecord } from "@/lib/chat-types";
import { saveMistake } from "@/lib/mistake-storage";

const ERROR_TYPES = [
  "",
  "Concept Gap",
  "Formula / Calculation",
  "Misread Question",
  "Answer Choice Trap",
  "Application / Reasoning",
  "Memory / Recall",
];

type Props = {
  initial: MistakeDraft | MistakeRecord;
  sourceConversationId?: string;
  sourceMessageId?: string;
  onCancel: () => void;
  onSaved: (record: MistakeRecord) => void;
};

export function MistakeEditor({
  initial,
  sourceConversationId,
  sourceMessageId,
  onCancel,
  onSaved,
}: Props) {
  const existing = "id" in initial ? initial : undefined;
  const [draft, setDraft] = useState<MistakeDraft>({
    question: initial.question,
    answerChoices: initial.answerChoices,
    userAnswer: initial.userAnswer,
    correctAnswer: initial.correctAnswer,
    topic: initial.topic,
    knowledgeConcept: initial.knowledgeConcept,
    errorType: initial.errorType,
    mistakeExplanation: initial.mistakeExplanation,
    formulaOrTakeaway: initial.formulaOrTakeaway,
    curriculumReferences: initial.curriculumReferences,
    evidenceStatus: initial.evidenceStatus,
    uncertaintyNote: initial.uncertaintyNote,
  });
  const [reviewed, setReviewed] = useState(existing?.reviewed ?? false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const update = <Key extends keyof MistakeDraft>(key: Key, value: MistakeDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.question.trim() && !draft.knowledgeConcept.trim()) {
      setError("Add the question or a knowledge concept before saving.");
      return;
    }
    const now = Date.now();
    const record: MistakeRecord = {
      ...draft,
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      reviewed,
      sourceConversationId: existing?.sourceConversationId ?? sourceConversationId,
      sourceMessageId: existing?.sourceMessageId ?? sourceMessageId,
    };
    setIsSaving(true);
    setError("");
    try {
      await saveMistake(record);
      onSaved(record);
    } catch {
      setError("This record could not be saved. Browser storage may be unavailable or full.");
      setIsSaving(false);
    }
  };

  return (
    <div className="editor-backdrop" role="presentation">
      <section className="mistake-editor" role="dialog" aria-modal="true" aria-labelledby="mistake-editor-title">
        <header className="editor-header">
          <div>
            <span className="eyebrow">Mistake Notebook</span>
            <h2 id="mistake-editor-title">{existing ? "Edit mistake" : "Review AI extraction"}</h2>
            <p>Confirm every field before saving. Blank means the evidence was not available.</p>
          </div>
          <button className="icon-button" onClick={onCancel} aria-label="Close editor">×</button>
        </header>

        <form onSubmit={submit} className="editor-form">
          <div className={`evidence-banner evidence-${draft.evidenceStatus}`}>
            <label>
              Evidence quality
              <select value={draft.evidenceStatus} onChange={(event) => update("evidenceStatus", event.target.value as MistakeDraft["evidenceStatus"])}>
                <option value="sufficient">Sufficient</option>
                <option value="partial">Partial</option>
                <option value="insufficient">Insufficient</option>
              </select>
            </label>
            <label>
              Missing or uncertain information
              <input value={draft.uncertaintyNote} onChange={(event) => update("uncertaintyNote", event.target.value)} placeholder="None identified" />
            </label>
          </div>

          <label className="field-wide">
            Question
            <textarea rows={4} value={draft.question} onChange={(event) => update("question", event.target.value)} placeholder="Question text, without invented details" />
          </label>

          <label className="field-wide">
            Answer choices <small>One choice per line</small>
            <textarea rows={4} value={draft.answerChoices.join("\n")} onChange={(event) => update("answerChoices", event.target.value.split("\n").map((item) => item.trim()).filter(Boolean))} placeholder={"A. ...\nB. ...\nC. ..."} />
          </label>

          <div className="field-grid">
            <label>User&apos;s selected answer<input value={draft.userAnswer} onChange={(event) => update("userAnswer", event.target.value)} placeholder="Unknown" /></label>
            <label>Correct answer<input value={draft.correctAnswer} onChange={(event) => update("correctAnswer", event.target.value)} placeholder="Unknown" /></label>
            <label>CFA topic<input value={draft.topic} onChange={(event) => update("topic", event.target.value)} placeholder="e.g. Financial Statement Analysis" /></label>
            <label>Knowledge concept<input value={draft.knowledgeConcept} onChange={(event) => update("knowledgeConcept", event.target.value)} placeholder="Specific concept" /></label>
            <label>
              Error type
              <select value={draft.errorType} onChange={(event) => update("errorType", event.target.value)}>
                {ERROR_TYPES.map((type) => <option key={type || "unknown"} value={type}>{type || "Unknown / not established"}</option>)}
              </select>
            </label>
            <label className="reviewed-control"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> Mark as reviewed</label>
          </div>

          <label className="field-wide">Explanation of the mistake<textarea rows={4} value={draft.mistakeExplanation} onChange={(event) => update("mistakeExplanation", event.target.value)} placeholder="Why the reasoning failed, if known" /></label>
          <label className="field-wide">Key formula or takeaway<textarea rows={3} value={draft.formulaOrTakeaway} onChange={(event) => update("formulaOrTakeaway", event.target.value)} placeholder="Concise exam takeaway" /></label>
          <label className="field-wide">Curriculum references <small>One verified reference per line</small><textarea rows={3} value={draft.curriculumReferences.join("\n")} onChange={(event) => update("curriculumReferences", event.target.value.split("\n").map((item) => item.trim()).filter(Boolean))} placeholder="No verified references available" /></label>

          {error && <p className="form-error" role="alert">{error}</p>}
          <footer className="editor-actions">
            <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
            <button type="submit" className="primary-button" disabled={isSaving}>{isSaving ? "Saving…" : "Save mistake"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
