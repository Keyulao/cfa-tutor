# Round 1 Decision Log

Date: 2026-12-05

| Decision | Reason | Trade-off / limitation |
| --- | --- | --- |
| Work on `round1-core-improvements` and do not push `main` | The user requires review before deployment, and `main` is connected to Vercel. | The updated product remains local until approval. |
| Use native IndexedDB for chat history | It provides durable browser-local storage without accounts, a database service, or a new package. | History is device/browser specific. Clearing site data removes it. Large screenshots consume browser quota. |
| Store full visible conversations locally but send only recent bounded context to the AI | Users retain their notes while API requests stay within message and image limits. | Very old details may be excluded from AI context; the UI discloses when this happens. |
| Keep screenshot data as local data URLs | It preserves existing image behavior and allows screenshot context to survive reload without server storage. | Browser storage quota can be reached; the UI reports save failure and continues in session mode. |
| Verify image magic bytes on both client and server | MIME labels and filename extensions alone are not sufficient validation. | This validates supported formats but is not malware scanning. |
| Disable single-dollar inline math and reserve `$$...$$` for formulas | It prevents currency such as `$1,000` from being interpreted as LaTeX. | Inline formulas should use plain text/code; the system prompt now states this explicitly. |
| Return curriculum sources as structured API data | It separates model prose from application-verified retrieval metadata and makes the source claim clearer. | The current API provides verified filenames/volumes, not page-level citations. |
| Strip provider-internal citation tokens | Internal markers are not meaningful to users and previously could leak into study notes. | Only known marker formats are removed; the structured source list remains. |
| Add same-origin, request-size, file-signature, and security-header controls | These reduce accidental cross-site use, oversized payloads, spoofed images, framing, and MIME-sniffing risks without adding infrastructure. | A public single-user deployment still has no identity gate. Production exposure should be reconsidered before deployment; authentication is outside Round 1. |
| Allow IndexedDB initialization to degrade gracefully | Storage can be unavailable, blocked, or full. The tutor should remain usable. | In fallback mode, the UI explicitly warns that history will not persist. |
| Add native Node regression tests instead of a test framework | Four high-risk pure behaviors can be tested with no dependency overhead. | Browser interactions still require manual/browser-level verification. |
