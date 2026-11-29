#!/usr/bin/env python3
"""
Put a planned step on a project's schedule:   python3 schedule.py <project> <YYYY-MM-DD> "what"
Remove one:                                   python3 schedule.py <project> --remove <YYYY-MM-DD> "what"
Writes meta.schedule ([{"date", "what"}], sorted by date) in projects/<project>.json and rebuilds the maps.
The hub shows the next 14 days under "Coming up"; a date that has passed shows as late until it is removed.
"""
import json, sys, datetime, subprocess
from pathlib import Path

args = sys.argv[1:]
remove = "--remove" in args
args = [a for a in args if a != "--remove"]
if len(args) != 3:
    sys.exit(__doc__.strip().splitlines()[0])
pid, date, what = args
try:
    datetime.date.fromisoformat(date)
except ValueError:
    sys.exit("the date must be YYYY-MM-DD, for example 2026-11-20")
here = Path(__file__).parent
path = here / "projects" / f"{pid}.json"
if not path.exists():
    sys.exit("no project file " + str(path))
data = json.loads(path.read_text())
if data.get("locked"):
    sys.exit("locked project: edit locked/<id>.json and rerun lock.mjs")
sched = data["meta"].setdefault("schedule", [])
item = {"date": date, "what": what.strip()}
if remove:
    if item not in sched:
        sys.exit("not on the schedule: " + date + " " + what)
    sched.remove(item)
elif item not in sched:
    sched.append(item)
sched.sort(key=lambda s: s["date"])
path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
subprocess.run([sys.executable, str(here / "maps.py")], check=True)
print(pid, "schedule:", "; ".join(f"{s['date']} {s['what']}" for s in sched) or "(empty)")
