# MonyGist 0.16.25 — resumable repository reading

- Tagged repositories are planned from GitHub's file tree without fetching every file body.
- The first request reads one bounded chunk (24k characters target; a file segment is capped at 18k) and prioritized issue-related/config/orientation files.
- Large repositories are explicitly identified in the assistant's response and user is asked to Continue.
- Continue loads the per-chat IndexedDB state, prior compact findings, repository revision/ref manifest, file cursors and unread path candidates, then reads the next chunk.
- The assistant's prior findings can prioritize unread files; repository reading notes persist compactly across long conversations.
- The final chunk instructs the model to produce a consolidated report with evidence, confirmed causes vs hypotheses, and solution.
- Failed requests restore the reading cursor to retry the same chunk.
- Imported build-log context uses this reader; the dedicated Analyze/Fix workflow also uses conservative sequential 14k chunks.

Validation: changed TypeScript/TSX files passed TypeScript transpile syntax diagnostics. Full typecheck/build/test are unavailable because dependencies are not installed (`vite/client` is missing).
- Long model outputs still use the existing automatic continuation driver so final reports are delivered in complete Markdown/code sections when providers stop at output-length limits.
- Validation also includes a mocked runtime exercise: large file splitting into six chunks and cursor rollback both passed.
