"use client";

import { useEffect, useMemo, useState } from "react";
import { MistakeEditor } from "@/components/MistakeEditor";
import type { MistakeDraft, MistakeRecord } from "@/lib/chat-types";
import { deleteMistake, listMistakes, saveMistake } from "@/lib/mistake-storage";
import { matchesMistakeFilters } from "@/lib/mistake-utils";
import { createSampleMistakes } from "@/lib/sample-mistakes";

export function MistakeNotebook() {
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("");
  const [errorType, setErrorType] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [editing, setEditing] = useState<MistakeRecord | null>(null);
  const [manualDraft, setManualDraft] = useState<MistakeDraft | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listMistakes()
      .then((records) => {
        if (cancelled) return;
        setMistakes(records);
        setStorageError("");
      })
      .catch(() => {
        if (!cancelled) setStorageError("The local notebook could not be opened in this browser.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const topics = useMemo(() => [...new Set(mistakes.map((item) => item.topic).filter(Boolean))].sort(), [mistakes]);
  const errorTypes = useMemo(() => [...new Set(mistakes.map((item) => item.errorType).filter(Boolean))].sort(), [mistakes]);
  const filtered = useMemo(() => {
    return mistakes.filter((item) => matchesMistakeFilters(item, { search, topic, errorType, reviewStatus }));
  }, [mistakes, search, topic, errorType, reviewStatus]);

  const toggleReviewed = async (mistake: MistakeRecord, updatedAt: number) => {
    const updated = { ...mistake, reviewed: !mistake.reviewed, updatedAt };
    try {
      await saveMistake(updated);
      setMistakes((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setStorageError("The review status could not be saved.");
    }
  };

  const remove = async (mistake: MistakeRecord) => {
    if (!window.confirm("Delete this mistake from this browser?")) return;
    try {
      await deleteMistake(mistake.id);
      setMistakes((current) => current.filter((item) => item.id !== mistake.id));
    } catch {
      setStorageError("The mistake could not be deleted.");
    }
  };

  const loadSamples = async () => {
    setIsLoadingSamples(true);
    try {
      const sampleRecords = createSampleMistakes(Date.now());
      await Promise.all(sampleRecords.map(saveMistake));
      setMistakes((current) => {
        const sampleIds = new Set(sampleRecords.map((item) => item.id));
        return [...sampleRecords, ...current.filter((item) => !sampleIds.has(item.id))];
      });
      setStorageError("");
    } catch {
      setStorageError("The sample questions could not be saved locally.");
    } finally {
      setIsLoadingSamples(false);
    }
  };

  return (
    <div className="notebook-page">
      <header className="notebook-header">
        <div><span className="eyebrow">Local study records</span><h1>Mistake Notebook</h1><p>Review the questions, concepts, and reasoning patterns that need another look.</p></div>
        <div className="notebook-header-actions"><button className="secondary-button" disabled={isLoadingSamples} onClick={() => void loadSamples()}>{isLoadingSamples ? "Loading…" : "Load 10 samples"}</button><button className="secondary-button" onClick={() => setManualDraft({ question: "", answerChoices: [], userAnswer: "", correctAnswer: "", topic: "", knowledgeConcept: "", errorType: "", mistakeExplanation: "", formulaOrTakeaway: "", curriculumReferences: [], evidenceStatus: "partial", uncertaintyNote: "Entered manually" })}>Add manually</button><div className="notebook-summary"><strong>{mistakes.length}</strong><span>saved</span><strong>{mistakes.filter((item) => !item.reviewed).length}</strong><span>to review</span></div></div>
      </header>

      <div className="notebook-filters">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions or concepts…" aria-label="Search mistakes" />
        <select value={topic} onChange={(event) => setTopic(event.target.value)} aria-label="Filter by CFA topic"><option value="">All topics</option>{topics.map((item) => <option key={item}>{item}</option>)}</select>
        <select value={errorType} onChange={(event) => setErrorType(event.target.value)} aria-label="Filter by error type"><option value="">All error types</option>{errorTypes.map((item) => <option key={item}>{item}</option>)}</select>
        <select value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value)} aria-label="Filter by review status"><option value="">Any status</option><option value="unreviewed">To review</option><option value="reviewed">Reviewed</option></select>
      </div>

      {storageError && <p className="notebook-error" role="alert">{storageError}</p>}
      {isLoading ? <div className="notebook-empty"><h2>Loading notebook…</h2></div> : filtered.length === 0 ? (
        <div className="notebook-empty"><div className="empty-icon">N</div><h2>{mistakes.length ? "No matching mistakes" : "Your notebook is empty"}</h2><p>{mistakes.length ? "Adjust the search or filters." : "Save a useful AI Tutor response to create your first record."}</p></div>
      ) : (
        <div className="mistake-grid">
          {filtered.map((mistake) => (
            <article className={`mistake-card ${mistake.reviewed ? "mistake-reviewed" : ""}`} key={mistake.id}>
              <div className="mistake-card-top"><div className="tag-row">{mistake.topic && <span>{mistake.topic}</span>}{mistake.errorType && <span>{mistake.errorType}</span>}<span className={`evidence-tag evidence-${mistake.evidenceStatus}`}>{mistake.evidenceStatus}</span></div><button className="review-toggle" onClick={() => void toggleReviewed(mistake, Date.now())}>{mistake.reviewed ? "✓ Reviewed" : "Mark reviewed"}</button></div>
              <h2>{mistake.question || mistake.knowledgeConcept || "Untitled CFA record"}</h2>
              {mistake.knowledgeConcept && <p className="concept-line"><strong>Concept:</strong> {mistake.knowledgeConcept}</p>}
              {(mistake.userAnswer || mistake.correctAnswer) && <div className="answer-comparison"><span><small>Your answer</small>{mistake.userAnswer || "Unknown"}</span><span><small>Correct answer</small>{mistake.correctAnswer || "Unknown"}</span></div>}
              {mistake.formulaOrTakeaway && <p className="takeaway-line">{mistake.formulaOrTakeaway}</p>}
              {mistake.uncertaintyNote && <p className="uncertainty-line">Missing: {mistake.uncertaintyNote}</p>}
              <footer><span>{new Date(mistake.updatedAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</span><div><button onClick={() => setEditing(mistake)}>Edit</button><button className="danger-text" onClick={() => void remove(mistake)}>Delete</button></div></footer>
            </article>
          ))}
        </div>
      )}

      {editing && <MistakeEditor initial={editing} onCancel={() => setEditing(null)} onSaved={(record) => { setEditing(null); setMistakes((current) => current.map((item) => item.id === record.id ? record : item).sort((a, b) => b.updatedAt - a.updatedAt)); }} />}
      {manualDraft && <MistakeEditor initial={manualDraft} onCancel={() => setManualDraft(null)} onSaved={(record) => { setManualDraft(null); setMistakes((current) => [record, ...current]); }} />}
    </div>
  );
}
