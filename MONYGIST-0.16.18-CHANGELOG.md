# MonyGist 0.16.18

- GitHub deployment: removed the "GitHub Actions environment" variables/secrets cards (managed in the GitHub Environments page). The Cloud Agent setup stays.
- Analyze popup now fits phone screens: no horizontal overflow; timeline, logs and code wrap inside the viewport.
- Faster code reading: files are read by Git blob id with a session cache (repeat reads are instant), 12-16 reads in parallel (was 4-8), and large repos are read 4 parts at a time (was 2).
