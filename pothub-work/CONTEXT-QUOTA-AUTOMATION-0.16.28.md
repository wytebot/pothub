# MonyGist 0.16.28 — quota explanation and large-file automation

- Provider 429 messages now distinguish likely context/input size problems, rate limits (RPM/TPM), and account quota/credit exhaustion using provider error details. Tagged-repository context is explicitly named as a possible cause, with advice to continue chunked reading or narrow the task.
- Provider HTTP 413 now explains oversized payloads and recommends context reduction/chunking.
- GitHub cloud repair automation no longer silently skips tracked text/source files merely because they exceed the old 48 KB whole-file limit. Large files are read as labelled segments up to 48 KB each.
- Automation still enforces a bounded 180 KB context and maximum 65 sections. When content cannot fit, it reports which paths/segments were omitted in the prompt so the agent can avoid pretending it read them.
- Version bumped to 0.16.28.

Verification: script syntax, raw-import/dialog checks, and cloud-agent static tests. Full build/typecheck requires installed dependencies.
