#!/usr/bin/env python3
"""
Adds a step to a project without anyone reading the whole project JSON.

    python3 add_step.py <project> step.json

step.json holds one step: {"name", "summary", "prompt" (verbatim), "result", "notes": {"builder"},
optional "bugs", "files", "phase" (defaults to the phase that is "now"), "id" (defaults to the next
number in that phase), "next" ({"what", "why", "needsMe", "blocked"}: replaces meta.next, which is the
map's Latest ask and Open questions; the step's id is kept as next.setAt), "day" (one line for today's
entry in projects/days.json; a new day takes the step's name and summary as its title and summary)}.
The script fills in the id, status "done", meta.updated (today), meta.version and meta.currentStep,
recounts "steps recorded" and "bugs documented", then rebuilds the maps. Run python3 sync.py
afterwards as usual. Never put notes.reviewer in step.json.

Phase guard: with no "phase", if the latest step (meta.currentStep) is in a different phase than the
"now" one, nothing is written and both "phase" lines are printed to choose from.
"""
import datetime
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def default_phase(phases):
    """The phase a step goes to when step.json has no "phase": the one marked now, else the last one not done."""
    return next((p for p in phases if p.get("status") in ("now", "active")), None) or next((p for p in reversed(phases) if p.get("status") != "done"), None)


def phase_of(phases, step_id):
    return next((p for p in phases if any(s.get("id") == step_id for s in p.get("steps", []))), None)


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    pid, step = sys.argv[1], json.loads(Path(sys.argv[2]).read_text())
    path = HERE / "projects" / f"{pid}.json"
    data = json.loads(path.read_text())
    if data.get("locked"):
        print("locked project: edit locked/<id>.json and rerun lock.mjs")
        return 1
    if "reviewer" in (step.get("notes") or {}):
        print("notes.reviewer is not allowed")
        return 1
    if not step.get("prompt") or not (step.get("notes") or {}).get("builder"):
        print("step needs a verbatim prompt and notes.builder")
        return 1
    phases = data["phases"]
    want = step.pop("phase", None)
    new_next = step.pop("next", None)
    day = step.pop("day", None)
    m = data["meta"]
    home, latest = default_phase(phases), phase_of(phases, m.get("currentStep"))
    if not want and home and latest and latest is not home:
        print(f"Stopped, nothing written. The latest step {m['currentStep']} is in phase {latest['id']} {latest.get('name')},")
        print(f"but with no \"phase\" the step goes to phase {home['id']} {home.get('name')} (the one marked now).")
        print("Add one of these lines to step.json and run again:")
        for p in (latest, home):
            print(f'  "phase": "{p["id"]}",    for {p["id"]} {p.get("name")}')
        return 1
    ph = next((p for p in phases if p["id"] == str(want)), None) if want else home
    if not ph:
        print("no such phase (and no phase is 'now'); pass \"phase\" in step.json")
        return 1
    ph.setdefault("steps", [])
    if not step.get("id"):
        nums = [int(s["id"].split(".")[1]) for s in ph["steps"] if s["id"].count(".") == 1 and s["id"].split(".")[1].isdigit()]
        step["id"] = f"{ph['id']}.{max(nums, default=0) + 1}"
    for i, b in enumerate(step.get("bugs", []), 1):
        b.setdefault("id", f"{step['id']}.{i}")
    step.setdefault("status", "done")
    ph["steps"].append(step)
    today = datetime.date.today().isoformat()
    m["updated"] = today
    if ph is home or ph is latest:  # a step added to an older phase (history) is not the latest step
        m["version"] = m["currentStep"] = step["id"]
    if new_next:
        m["next"] = {k: new_next.get(k, "") for k in ("what", "why", "needsMe", "blocked")}
        m["next"]["setAt"] = step["id"]  # the map shows it, so a stale Latest ask is visible
    steps = [s for p in phases for s in p.get("steps", [])]
    real = {"steps recorded": sum(s.get("status") != "planned" for s in steps),
            "bugs documented": sum(len(s.get("bugs", [])) for s in steps)}
    for c in m.get("counters", []):
        if c.get("label") in real:
            c["value"] = str(real[c["label"]])
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"added {pid} {step['id']}")
    if day:
        dpath = HERE / "projects" / "days.json"
        text = dpath.read_text()
        days = json.loads(text)
        entry = next((d for d in days["days"] if d.get("date") == today), None)
        if not entry:
            entry = {"date": today, "title": step.get("name", ""), "summary": step.get("summary", ""), "items": []}
            days["days"].insert(0, entry)  # newest first
        entry.setdefault("items", []).append({"project": pid, "text": day})
        # same layout as the file, so the diff is only the new lines
        dpath.write_text(json.dumps(days, indent=2, ensure_ascii=False) + ("\n" if text.endswith("\n") else ""))
        print(f"added to days.json {today}")
    import maps
    maps.main()
    return 0


if __name__ == "__main__":
    sys.exit(main())
