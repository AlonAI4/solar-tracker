#!/usr/bin/env python3
"""
Checks every project and refuses to publish a wrong number.

    python3 sync.py          check every project, then rebuild the maps
    python3 sync.py --check  check only

The counters that CAN be measured from the data (phases done, steps recorded, bugs documented)
must match it: a typed number that disagrees with the data does not get published.

Private words: put one word or name per line in private-words.txt (it is in .gitignore, so it never
goes online). If any of them appears in a project, the daily summaries, the ideas or the group chat,
this check fails, so you can't publish them by mistake.

This script never edits a project file.
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECTS = HERE / "projects"
PRIVATE = HERE / "private-words.txt"   # one word per line; never uploaded (.gitignore)



def measured(data):
    phases = data.get("phases", [])
    steps = [s for p in phases for s in p.get("steps", [])]
    return {
        "phases done": sum(p.get("status") == "done" for p in phases),
        # planned steps are the plan, not a record, so they don't count
        "steps recorded": sum(s.get("status") != "planned" for s in steps),
        "bugs documented": sum(len(s.get("bugs", [])) for s in steps),
    }


def check_project(pid, data):
    problems = []
    meta = data.get("meta", {})
    for key in ("title", "subtitle", "updated"):
        if not meta.get(key):
            problems.append(f"meta.{key} is empty")
    if not meta.get("next", {}).get("what"):
        problems.append("meta.next.what is empty")
    real = measured(data)
    for c in meta.get("counters", []):
        label = c.get("label")
        if label in real and str(c.get("value")) != str(real[label]):
            problems.append(f'counter "{label}" says {c.get("value")}, the data says {real[label]}')
    for p in data.get("phases", []):
        for s in p.get("steps", []):
            if "notes" not in s:
                problems.append(f"step {s.get('id')} has no notes object")
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="check only, copy nothing")
    args = ap.parse_args()

    index = json.loads((PROJECTS / "index.json").read_text())
    failed = False


    for entry in index["projects"]:
        pid = entry["id"]
        if "file" not in entry:
            if not entry.get("url"):
                print(f"[{pid}] finished project with no url")
                failed = True
            continue
        path = PROJECTS / entry["file"]
        if entry.get("locked"):
            # projects/<id>.json is encrypted, so check the plain copy in locked/ instead,
            # and refuse an encrypted copy that is older than it (rerun lock.mjs).
            plain = HERE / "locked" / entry["file"]
            if entry.get("setup"):
                print(f"[{pid}] no password yet: run python3 serve.py, open it, and the first password you type becomes its password")
                continue
            if not path.exists() or "data" not in json.loads(path.read_text()):
                print(f"[{pid}] {path.name} is not encrypted. Run: TRACKER_PASSCODE=... node lock.mjs {pid}")
                failed = True
                continue
            if plain.stat().st_mtime > path.stat().st_mtime:
                print(f"[{pid}] locked/{plain.name} changed after it was encrypted. Run: TRACKER_PASSCODE=... node lock.mjs {pid}")
                failed = True
                continue
            path = plain
        if not path.exists():
            print(f"[{pid}] {path.name} is missing")
            failed = True
            continue
        try:
            data = json.loads(path.read_text())
        except json.JSONDecodeError as e:
            print(f"[{pid}] {path.name} is not valid JSON: {e}")
            failed = True
            continue
        problems = check_project(pid, data)
        real = measured(data)
        print(f"[{pid}] " + ", ".join(f"{k} {v}" for k, v in real.items()))
        for p in problems:
            print(f"  WRONG: {p}")
        failed |= bool(problems)

    # private words never go online, in any project file, whatever the capitals
    words = [w.strip() for w in PRIVATE.read_text().splitlines() if w.strip() and not w.startswith("#")] if PRIVATE.exists() else []
    family_re = re.compile(r"\b(" + "|".join(map(re.escape, words)) + r")\b", re.I) if words else re.compile(r"(?!)")
    for entry in index["projects"]:
        path = PROJECTS / entry.get("file", "")
        if entry.get("file") and not entry.get("locked") and path.exists() and family_re.search(path.read_text()):
            print(f"[{entry['id']}] WRONG: a private word is in {path.name}")
            failed = True
    board = PROJECTS.parent / "chat-maps" / "GROUP-CHAT.md"  # published as the hub's group chat window
    if board.exists() and family_re.search(board.read_text()):
        print(f"[group chat] WRONG: a private word is in {board.name}")
        failed = True

    # daily summaries: newest first, one per date, each with a title and summary, no private names
    days_path = PROJECTS / "days.json"
    if days_path.exists():
        try:
            days = json.loads(days_path.read_text()).get("days", [])
        except json.JSONDecodeError as e:
            print(f"[days] not valid JSON: {e}")
            failed = True
            days = []
        dates = [d.get("date", "") for d in days]
        problems = []
        if dates != sorted(dates, reverse=True) or len(set(dates)) != len(dates):
            problems.append("days must be newest first, one entry per date")
        problems += [f"day {d.get('date')} has no title or summary" for d in days if not d.get("title") or not d.get("summary")]
        if family_re.search(days_path.read_text()):
            problems.append("a private name is in days.json")
        print(f"[days] {len(days)} days")
        for p in problems:
            print(f"  WRONG: {p}")
        failed |= bool(problems)

    # ideas (added on the tracker through serve.py): public, so no private names
    ideas_path = PROJECTS / "ideas.json"
    if ideas_path.exists():
        try:
            n = len(json.loads(ideas_path.read_text()).get("ideas", []))
            print(f"[ideas] {n} ideas")
            if family_re.search(ideas_path.read_text()):
                print("  WRONG: a private name is in ideas.json")
                failed = True
        except json.JSONDecodeError as e:
            print(f"[ideas] not valid JSON: {e}")
            failed = True

    print("FAILED: fix the lines marked WRONG." if failed else "OK: every number matches the data.")
    if not failed and not args.check:
        import maps
        maps.main()  # the short maps a Claude chat reads instead of the big JSON
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
