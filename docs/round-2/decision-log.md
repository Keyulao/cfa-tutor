# Round 2 Decision Log

Date: 2026-12-07

| Decision | Reason | Trade-off / limitation |
| --- | --- | --- |
| Develop on `round2-mistake-notebook` | Keeps the approved production `main` unchanged until review. | GitHub receives a review branch rather than a production update. |
| Upgrade the existing IndexedDB database to version 2 | Reuses local-only architecture and preserves Round 1 conversations while adding a `mistakes` store. | Records remain browser/device specific. |
| Require an editable review step after AI extraction | AI classifications and screenshot reading can be incomplete; the user remains the final authority. | Saving takes one additional step. |
| Store evidence quality and uncertainty notes | Prevents blank or ambiguous fields from appearing confidently established. | Adds two fields to the editor and record model. |
| Use empty values for unknown information | Meets the requirement not to invent selected answers, choices, or missing question text. | Some saved records may intentionally remain incomplete. |
| Send screenshots to extraction but omit them from saved records | Screenshots can improve extraction while local notebook storage remains lightweight and privacy-conscious. | Re-editing a saved record cannot re-read the original image unless it remains in chat history. |
| Use OpenAI Structured Outputs for extraction | Produces a predictable record shape with no additional parsing package. | Real extraction still depends on a valid local API key. |
| Keep search and filters entirely client-side | The project is single-user and local; this avoids unnecessary query infrastructure. | Very large notebooks would eventually need pagination or indexing. |
| Include an explicit ten-sample loader | Supports the course demonstration without silently presenting generated examples as personal mistakes. | Samples are illustrative and have no curriculum citations. |
| Do not add practice generation or insights | Those belong to Round 3 and are intentionally out of scope. | Notebook analytics are not included yet. |
