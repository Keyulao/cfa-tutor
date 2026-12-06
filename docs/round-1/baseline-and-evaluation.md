# Round 1 Baseline and Evaluation Evidence

Date: 2026-12-05  
Baseline commit: `737b818` (`Switch CFA Tutor responses to English`)  
Development branch: `round1-core-improvements`

This document records observed results. It does not treat unexecuted checks as passes.

## Before changes

### Automated checks

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run lint` | Pass | ESLint exited 0 with no findings. |
| `npm run build` | Pass | Next.js 16.2.6 compiled, type-checked, generated four static pages, and emitted `/api/chat`. The first sandboxed attempt could not bind Turbopack's local helper port; rerunning with the required local-process permission passed. |
| Automated regression tests | Not present | `package.json` had no test script or test files. |
| Secret scan of tracked files | Pass with one expected configuration-name match | No API key, token, password, or private key pattern was found. `scripts/ingest-cfa-curriculum.mjs` contains the environment variable name `CFA_VECTOR_STORE_ID`, not a configured value. |
| Ignore rules | Pass | `.env*`, `node_modules`, `.next`, build output, `.DS_Store`, and PDFs were ignored; `.env.example` remained intentionally tracked. |

### Baseline limitations and observable risks

- The freshly cloned workspace did not contain `.env.local`, so a real OpenAI/File Search response could not be executed locally. This is recorded as **not tested**, not as a pass or failure.
- Chat messages existed only in React memory and disappeared after reload.
- The browser sent the entire visible conversation until the server rejected more than 40 messages or excessive cumulative image context.
- Image checks trusted the browser-provided MIME type and did not verify file signatures.
- A paste event containing an image always prevented the default text paste, so mixed clipboard text could be discarded.
- Single-dollar LaTeX parsing could treat a value such as `$1,000` as math.
- Verified curriculum filenames were appended to the assistant Markdown body instead of being rendered as structured application data.
- Client and server errors mixed Chinese and English after the product switched to English answers.
- The API lacked an explicit request-body size precheck and same-origin request check.

## After changes

### Automated regression tests

`npm test` executes native Node tests without adding a test framework.

| Case | Result |
| --- | --- |
| Keep recent messages within the 40-message API limit and begin retained context with a user message | Pass |
| Keep the newest screenshot context within the 12-image conversation limit | Pass |
| Validate PNG, JPEG, and WebP magic bytes and reject a MIME-spoofed image | Pass |
| Remove provider-internal citation markers while preserving answer text | Pass |

Result at implementation checkpoint: **4 passed, 0 failed**.

### Browser workflow checks

The updated application was run locally at `http://localhost:3001` in Chrome.

| Workflow | Result | Observation |
| --- | --- | --- |
| Empty-state startup | Pass | Composer became usable while local history initialized. |
| Missing API configuration | Pass | The user message remained visible; a clear English error and `Try again` control appeared. |
| IndexedDB persistence | Pass | A conversation titled from `What is DTA? It is worth $1,000.` remained after browser reload. |
| New Chat | Pass | The visible conversation cleared and the empty state returned while the prior conversation stayed in history. |
| Reopen history | Pass | Selecting the real history item restored the saved user and assistant/error messages. |
| Desktop layout | Pass | Visual inspection at the default desktop viewport showed readable spacing, a usable composer, and the real history sidebar. |
| Mobile layout | Pass | Visual inspection at 390 × 844 showed the mobile header, centered empty state, and bottom composer without horizontal overflow. |
| Browser file chooser | Blocked by test environment | The Chrome automation extension did not have file-URL access. Image signature and context behavior were still covered by automated tests; a manual upload/paste check remains required in a normal browser before release. |
| Real AI response and File Search citations | Not tested | Local `OPENAI_API_KEY` and `CFA_VECTOR_STORE_ID` were intentionally absent. |

### Final verification

| Check | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm test` | Pass — 4 passed, 0 failed |
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass — production bundle compiled and type-checked; `/`, `/_not-found`, and `/api/chat` emitted |
| Final tracked/commit-ready secret scan | Pass — no configured API key, token, password, or private key found |
| Cross-origin API request | Pass — a request with `Origin: https://example.com` returned `403 Forbidden` before configuration checks |
| Security response headers | Pass — `nosniff`, frame denial, strict origin referrer policy, and camera/microphone/geolocation restrictions were present |
| Production deployment | Not performed, per user instruction |

The working tree intentionally contains the Round 1 implementation on the local development branch. No commit was pushed and Vercel was not triggered.
