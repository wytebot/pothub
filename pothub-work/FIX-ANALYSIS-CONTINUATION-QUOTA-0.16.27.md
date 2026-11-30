# MonyGist 0.16.27 — analysis continuation and repository context recovery

- Added bounded continuation calls for repository/build analysis when provider output ends at its generation limit. Continuations preserve the accumulated answer and request the remaining sections and machine-readable affected-file JSON.
- Added tolerant affected-file parsing for complete file objects inside a cut-off JSON fence.
- Added a **Recover affected files for Fix** action when the analysis is ready but the affected-file list was not parsed. It asks for a JSON-only file list based on the saved analysis; Fix appears after safe file paths are recovered.
- Reduced tagged-repository context chunks from 24,000 to 12,000 characters and per-file pieces from 18,000 to 10,000 characters to reduce context/token pressure and make provider fallback more likely to succeed.
- Tagged repository context is not charged against the user's file-analysis quota (the quota is only consumed for user-selected attachments in the current send path).
- Provider billing/rate quotas remain external constraints. Existing provider/key fallback is used; when all enabled providers have exhausted quota, MonyGist cannot bypass those provider limits.

## Checks
- Native-dialog guard: PASS
- TypeScript syntax transpilation for changed TS/TSX files: PASS
- Partial JSON affected-file recovery runtime check: PASS
- Full type-check/build/test suite: not run (dependencies are not installed in this workspace).
