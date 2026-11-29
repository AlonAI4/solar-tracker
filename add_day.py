#!/usr/bin/env python3
"""Adds a line to any day in projects/days.json, for days that were missed (add_step.py only does today).

  python3 add_day.py <YYYY-MM-DD> <project> "what was done" ["title for a new day"]

A new day gets the title (or the line) as its title and summary and goes in date order, newest first.
"""
import datetime, json, pathlib, sys

date, pid, text = sys.argv[1], sys.argv[2], sys.argv[3]
datetime.date.fromisoformat(date)  # refuse a bad date
path = pathlib.Path(__file__).parent / "projects" / "days.json"
raw = path.read_text()
data = json.loads(raw)
entry = next((d for d in data["days"] if d["date"] == date), None)
if not entry:
    title = sys.argv[4] if len(sys.argv) > 4 else text
    entry = {"date": date, "title": title, "summary": title, "items": []}
    data["days"].append(entry)
    data["days"].sort(key=lambda d: d["date"], reverse=True)
if any(i["project"] == pid and i["text"] == text for i in entry.setdefault("items", [])):
    sys.exit(f"already there: {date} {pid}")
entry["items"].append({"project": pid, "text": text})
path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + ("\n" if raw.endswith("\n") else ""))
print(f"added to days.json {date} ({pid})")
