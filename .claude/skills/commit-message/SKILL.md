---
name: commit-message
description: Draft a git commit message for the current uncommitted changes, for the user to commit themselves. Use at the end of every task in this repo that changed files, and whenever the user asks for a commit message. Never commits, stages or pushes.
---

# Commit message

The user stages, commits, pushes and pulls themselves. Your job is only to hand them a ready-to-paste message.

## Rules

- Never run `git add`, `git commit`, `git push`, `git pull`, `git stash` or anything else that changes git state. Read-only git commands only.
- Describe what is actually in the working tree, not what you remember doing: other changes may be there too.

## Steps

1. Look at the changes:
   ```sh
   git status --short -uall
   git diff --stat HEAD
   git diff HEAD
   git log --format=%s -10
   ```
   For a large diff, read `--stat` plus the files that matter most rather than every line.
2. Flag anything that should not be committed: secrets (`.env`, keys, credentials), build output (`dist/`, `.output/`, `.venv/`, `.terraform/`), large binaries or scratch files. Name them and suggest a `.gitignore` line; do not change files unless asked.
3. Write the message:
   - Subject: imperative mood, at most 72 characters, no trailing period (e.g. `Add free spin retrigger cap`). Follow the style of `git log` if it has a clear convention.
   - Blank line, then a short body: what changed and why, as `-` bullets grouped by area (engine, math, web, infra, CI). Wrap at 72 characters.
   - Note anything left unverified (e.g. "deploy not run against GCP").
   - If the changes are unrelated to each other, propose one message per commit and list which paths go in each.
4. Reply with the message in a ```text block so it can be copied as is, followed by the one command to use it, e.g.:
   ```powershell
   git commit -F commit-msg.txt
   ```
   Only write `commit-msg.txt` if the user asks for a file; otherwise they paste the message themselves.
