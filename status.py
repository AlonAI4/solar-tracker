#!/usr/bin/env python3
"""
Pause, resume or finish a project by hand:   python3 status.py <project> paused|ongoing|done
Writes "status" in projects/index.json. Then run python3 sync.py as usual.
The hub also pauses an ongoing project by itself when its last step is 14 or more days old (shown as
"paused, no step for N days"); a new step brings it back. Only this script (or a hand edit) marks a project done.
"""
import json, sys
from pathlib import Path

if len(sys.argv) != 3 or sys.argv[2] not in ("paused", "ongoing", "done"):
    sys.exit(__doc__.strip().splitlines()[0])
path = Path(__file__).parent / "projects" / "index.json"
index = json.loads(path.read_text())
entry = next((p for p in index["projects"] if p.get("id") == sys.argv[1]), None)
if not entry:
    sys.exit("no project " + sys.argv[1] + " in projects/index.json")
entry["status"] = sys.argv[2]
if sys.argv[2] == "ongoing":
    import datetime
    entry["resumed"] = datetime.date.today().isoformat()   # a resume by hand counts as activity for the 14-day rule
path.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n")
print(sys.argv[1], "is now", sys.argv[2])
