# MonyGist 0.16.17

Chat
- Removed the "Tag a GitHub repo with @ …" note above the composer.
- Tagged repositories are now read completely: every readable text file is included in full (no 40-file, 80 KB-per-file or 150 KB caps), read from Git blobs so files over 1 MB work, with the full file list. Huge repos are split across several attachments; anything not read is named under NOT INCLUDED.
- Attachments accept any file or media (photos, video, audio, archives, binaries). Per-message limit raised to 40 files. Media is passed to models that read it natively.

Codelab
- Fits the phone viewport (nothing overflows sideways except the toolbar); uses the full width on desktop.
- Upload (any file type, or ZIP) just updates the file tree: rows get fresh "just now" timestamps, folders inherit the newest child time, and Commit becomes active. The per-file staged list is gone.
- Removed the "Update files with Codelab" commit bar; the commit message is generated from the changes. The bar now shows the change count, Unstage all and Commit.
- Success/failure popups for every Codelab action.
- New toolbar tools: Refresh, Expand all, Collapse all, Branches, Pull request, Audit, Sandbox, Copy files, GitHub, Vercel, Unstage all; in the editor: Unstage file, Go to line, Copy path, Save file.
