# 0.16.41 — GitHub rate-limit resilience and repository refresh

- Harden Codelab's GitHub request layer with spacing, short GET caching, and request deduplication.
- Detect secondary limits and HTTP 429, honor Retry-After in messages, and never automatically retry rate-limited calls.
- Remove redundant repo count request; use paginated repository endpoint and its Link metadata.
- Separate catalog refresh from the connection/authentication process and invalidate repository-list cache on manual refresh.
- Rate-limit-aware repository ZIP download errors.
- Add regression checks for these safeguards.
