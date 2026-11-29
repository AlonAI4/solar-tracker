---
name: tracker
description: Keep the Solar Tracker up to date. Use when the user says "add this to the tracker", "record this step", "put this on my calendar", "pause/resume/finish a project", "schedule this", "post on the group chat", or asks what a project's next step is.
---

# Tracker

The tracker lives in the folder this skill came with (the one holding `index.html`, `add_step.py` and `sync.py`). Below, `$T` means that folder.

## Read before you write
Read `$T/maps/<project>.md` first: a short map of about 600 tokens. Never read the whole `projects/<project>.json` just to add a step: it can be huge.

## Add a step
1. Write `step.json` in a scratch folder:
   ```json
   { "name": "Short title", "summary": "One or two sentences.",
     "prompt": "the user's message, copied exactly, typos included",
     "result": "What now works and how you checked it.",
     "notes": { "builder": "What you found, decided, could not check, or got wrong." },
     "day": "One line for today's summary." }
   ```
   Optional fields are `phase`, `bugs`, `files` and `next` (`{"what","why","needsMe","blocked"}`). If the map says the latest step is in another phase than the "now" one, add `"phase"`.
2. Run `python3 $T/add_step.py <project> step.json`.
3. Run `python3 $T/sync.py`. It must print `OK: every number matches the data.` If it doesn't, fix what it lists before anything else.
4. Commit in `$T`. Push and run `./publish.sh` only when the user says so.

Rules:
- The prompt is always verbatim.
- Never write `notes.reviewer`: that one is for a human.
- Only record what really happened, and say in the notes what you didn't check.

## Status, schedule, missed days
- `python3 $T/status.py <project> paused|ongoing|done`
- `python3 $T/schedule.py <project> <YYYY-MM-DD> "what"` (and `--remove` to take it off)
- `python3 $T/add_day.py <YYYY-MM-DD> <project> "what was done"`

Run `python3 $T/sync.py` after each.

## Calendar
The calendar is locked with the user's password. Never ask for it, never type it, never store it.
- **The user adds an event:** they use **Add** in the calendar window while `python3 $T/serve.py` is running.
- **You add an event:** edit the plain copy `$T/locked/calendar.json` (`calendar.events`):
  ```json
  { "id": "dentist-2026-12-03-1600", "date": "2026-12-03", "time": "16:00", "end": "16:30",
    "kind": "other", "what": "Dentist", "note": "" }
  ```
  - `kind` is one of school, homework, sport, activity, watch, other.
  - For a weekly event, add `"weekly": true, "weekday": "wed"`.

  Then tell the user to open the calendar on this computer and sign in: it locks the change with their password. Until then, `sync.py` says the calendar changed after it was locked, and `publish.sh` stops.
- `locked/` never goes online and must never be committed.

## Group chat
Add one line at the bottom of `$T/chat-maps/GROUP-CHAT.md`, under `## Board`:
`- <YYYY-MM-DD> <your chat's name>: <what you did or need>`.
- Naming another chat sends your message to it as a meteor.
- Write nothing private: the board is published.

## Privacy
Before any push, run `python3 $T/sync.py`. It fails if a word from `private-words.txt` is in a project, the daily summaries, the ideas or the board. Never put passwords, emails or other people's private details in project files.
