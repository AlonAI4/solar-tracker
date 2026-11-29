#!/usr/bin/env python3
"""
Writes a short Forge Map of every project into maps/<id>.md, so a chat reads ~600 tokens
instead of the whole project JSON (a big project file can be ~90,000 tokens).

    python3 maps.py          rebuild every map (sync.py also runs this after an OK check)

Each map uses Forge Map's own layout (Goal / Decisions / Rules and limits / Done /
Open questions / Latest ask), so pasting it into /forge:forge-map draws it as a map.
"Where things live" comes from an optional meta.context list ({"path", "what"}, at most 8).
maps/ is uploaded and linked on each project page; a locked project's map goes to locked/maps/ (never uploaded).
To add a step without reading the big file: python3 add_step.py (see its help).
"""
import json
import re
from pathlib import Path

from add_step import default_phase, phase_of

HERE = Path(__file__).resolve().parent
OUT = HERE / "maps"
BUDGET = 3600  # characters, about 900 tokens: a map over it lists fewer recent steps

# rules every project follows: change these to your own
RULES = [
    "Prompts are copied verbatim; never write notes.reviewer",
    "Nothing private (names on private-words.txt, emails, passwords) goes in a project file",
    "python3 sync.py must print OK before commit and ./publish.sh",
]


def short(s, n=160):
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


def first_sentence(s):
    return short(re.split(r"(?<=[.!?])\s", str(s or "").strip(), maxsplit=1)[0])


def build(pid, data, recent=6):
    m, phases = data.get("meta", {}), data.get("phases", [])
    steps = [(p, s) for p in phases for s in p.get("steps", [])]
    done_steps = [x for x in steps if x[1].get("status") != "planned"]
    nx = m.get("next", {}) or {}
    counters = ", ".join(f"{c.get('label')} {c.get('value')}" for c in m.get("counters", []))
    out = [
        f"# {m.get('title', pid)} map (v{m.get('version', '?')}, updated {m.get('updated', '?')})",
        f"File: projects/{pid}.json · {counters}",
        "",
        "Goal: " + short(m.get("goal") or m.get("subtitle"), 300),
        "Decisions:",
    ]
    out += [f"- Planned: {p['id']} {p.get('name')}" + (f" ({first_sentence(p.get('blurb'))})" if p.get("blurb") else "")
            for p in phases if p.get("status") == "planned"][:8] or ["- (none planned)"]
    out.append("Rules and limits:")
    out += [f"- {r}" for r in RULES]
    out.append("Done:")
    done_ph = [p for p in phases if p.get("status") == "done"]
    if done_ph:
        out.append("- Phases done: " + "; ".join(f"{p['id']} {p.get('name')}" for p in done_ph))
    cur = next((p for p in phases if p.get("status") in ("now", "active")), None)
    if cur:
        out.append(f"- Now: phase {cur['id']} {cur.get('name')}")
    out += [f"- {s['id']} {short(s.get('name'), 90)}: {first_sentence(s.get('summary'))}" for _, s in done_steps[-recent:]]
    out.append("Open questions:")
    opens = [x for x in (nx.get("needsMe"), nx.get("blocked") and "Blocked: " + nx["blocked"]) if x]
    opens += [f"Step {s['id']} still {s.get('status')}: {short(s.get('name'), 90)}" for _, s in steps if s.get("status") not in ("done", "planned")]
    out += [f"- {short(o, 220)}" for o in opens[:6]] or ["- (none)"]
    cur_ph = phase_of(phases, m.get("currentStep"))  # meta.currentStep is the latest step, if it names one
    last, last_ph = (m["currentStep"], cur_ph) if cur_ph else (done_steps[-1][1]["id"], done_steps[-1][0]) if done_steps else ("none", None)
    at = nx.get("setAt")
    when = f" (set at step {at}" + (", may be stale: newer steps exist)" if at != last else ")") if at else " (set at an unknown step, may be stale)"
    out.append("Latest ask: " + short(nx.get("what"), 300) + when)
    sched = m.get("schedule") or []
    if sched:
        out.append("Scheduled (schedule.py): " + "; ".join(f"{x['date']} {short(x['what'], 80)}" for x in sched[:5]))
    ctx = m.get("context") or []
    if ctx:
        out.append("Where things live:")
        out += [f"- {c.get('path')}: {short(c.get('what'), 100)}" for c in ctx[:8]]
    home = default_phase(phases)
    out += ["", f"Latest step: {last}" + (f", in phase {last_ph['id']} {last_ph.get('name')}." if last_ph else ".")]
    if not home:
        out.append('add_step.py has no default phase here (none is now or open): put "phase" in step.json.')
    elif cur_ph and home is not cur_ph:  # the same check add_step.py makes
        out.append(f'add_step.py adds to phase {home["id"]} {home.get("name")} by default, so without "phase" it stops: '
                   f'put "phase": "{last_ph["id"]}" (or "{home["id"]}") in step.json.')
    else:
        out.append(f"add_step.py adds to phase {home['id']} {home.get('name')} by default and numbers the step for you.")
    return "\n".join(out) + "\n"


def main():
    index = json.loads((HERE / "projects" / "index.json").read_text())
    OUT.mkdir(exist_ok=True)
    made = []
    for e in index["projects"]:
        if "file" not in e:
            continue
        path = HERE / ("locked" if e.get("locked") else "projects") / e["file"]
        if not path.exists():
            continue
        data, recent = json.loads(path.read_text()), 6
        text = build(e["id"], data)
        while len(text) > BUDGET and recent > 2:
            recent -= 1
            text = build(e["id"], data, recent)
        # a locked project's map stays private (locked/ is never uploaded)
        dest = HERE / "locked" / "maps" if e.get("locked") else OUT
        dest.mkdir(parents=True, exist_ok=True)
        (dest / f"{e['id']}.md").write_text(text)
        made.append(f"{e['id']} ~{len(text) // 4} tokens")
    print("maps: " + ", ".join(made))


if __name__ == "__main__":
    main()
