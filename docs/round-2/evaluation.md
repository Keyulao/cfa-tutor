# Round 2 Evaluation Evidence

Date: 2026-12-07  
Baseline commit: `07edebf` (`Implement Round 1 core product improvements`)  
Development branch: `round2-mistake-notebook`

## Baseline

- Round 1 lint, build, and four regression tests passed before Round 2.
- IndexedDB contained only the `conversations` store.
- The sidebar exposed only AI Tutor behavior; there was no notebook module, extraction route, record editor, search, classification filter, or review workflow.
- Local `.env.local` did not contain a usable `OPENAI_API_KEY` or `CFA_VECTOR_STORE_ID`. Real local AI extraction is therefore recorded as not tested rather than passed.

## Automated checks

The Round 2 suite retains every Round 1 test and adds focused notebook tests for:

- strict validation of AI-extracted draft shape and evidence metadata;
- case-insensitive notebook search;
- topic, error-type, and review-status filtering;
- generation of exactly ten demo records across ten CFA Level I topics;
- confirmation that demo records contain no screenshot data.

Final results:

| Command | Result |
| --- | --- |
| `npm run lint` | Pass — no warnings or errors |
| `npm test` | Pass — 8 passed, 0 failed |
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass — `/`, `/api/chat`, and `/api/mistakes/extract` emitted successfully |
| Secret scan | Pass — no configured credential or private key found in commit-ready files |

## Browser workflow evidence

Tested locally in Chrome at `http://localhost:3000`:

| Workflow | Result | Observation |
| --- | --- | --- |
| Sidebar module navigation | Pass | AI Tutor and Mistake Notebook switch without page reload. |
| Empty notebook | Pass | Empty state and Add manually action render correctly. |
| Editable review form | Pass | Question, choices, answers, topic, concept, error type, explanation, takeaway, references, evidence quality, uncertainty, and reviewed status are editable. |
| Manual save | Pass | A Financial Statement Analysis record was saved to IndexedDB and rendered immediately. |
| Reload persistence | Pass | The saved record remained after a full browser reload. |
| Search | Pass | `duration` produced no match; `FIFO` found the inventory record. |
| Topic filter | Pass | Derivatives selected exactly one matching sample record. |
| Review status | Pass | Mark reviewed updated the local record and UI. |
| Ten CFA samples | Pass | Loading samples produced ten clearly labeled demo records across ten topics; existing records were preserved. |
| Desktop layout | Pass | Two-column cards, filters, summary, and actions remained readable at the default viewport. |
| Mobile layout | Pass | At 390 × 844, controls stacked and cards remained readable without horizontal overflow. |
| AI extraction without local key | Expected blocked state | The endpoint returns a clear configuration error. No credential was exposed. |
| Real AI extraction | Not tested | A usable local API key is still absent. |

The ten sample questions are original demonstration content, not copied curriculum questions and not represented as the user's personal mistakes.
