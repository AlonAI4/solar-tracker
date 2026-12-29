#!/usr/bin/env python3
"""The tracker on this Mac, with editing: ideas, pause and edit save straight into the tracker files.

  python3 serve.py            then open http://localhost:8801

The public site is read-only; the right-click Pause and Edit and the Add idea form only work here.
Only this Mac can reach it (127.0.0.1). Every write needs the X-Tracker header, which a web page on
another site cannot send without asking first, so other sites can't change anything.
Changes are saved locally; the good-night collector checks them with sync.py, commits and publishes.
"""
import json, subprocess, sys, time, uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
PROJECTS = HERE / "projects"
PORT = 8801


def read(p):
    return json.loads(p.read_text())


def write(p, data):
    p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def ideas_path():
    p = PROJECTS / "ideas.json"
    if not p.exists():
        write(p, {"about": "Ideas: future projects (project null) and ideas for a project. Added on the tracker.", "ideas": []})
    return p


def entry(pid):
    index = read(PROJECTS / "index.json")
    e = next((p for p in index["projects"] if p.get("id") == pid), None)
    if not e:
        raise ValueError("no project " + pid)
    return index, e


def do_ideas(body):
    p = ideas_path()
    data = read(p)
    if body.get("action") == "add":
        text = str(body.get("text", "")).strip()[:1000]
        if not text:
            raise ValueError("write the idea first")
        pid = body.get("project") or None
        if pid:
            _, e = entry(pid)
            if e.get("locked"):
                raise ValueError("ideas are public, so they can't go on a locked project")
        data["ideas"].insert(0, {"id": uuid.uuid4().hex[:8], "text": text, "project": pid, "at": time.strftime("%Y-%m-%d")})
    elif body.get("action") == "delete":
        data["ideas"] = [i for i in data["ideas"] if i["id"] != body.get("id")]
    else:
        raise ValueError("unknown action")
    write(p, data)
    return data


def do_status(body):
    if body.get("status") not in ("paused", "ongoing", "done"):
        raise ValueError("status must be paused, ongoing or done")
    index, e = entry(body.get("id", ""))
    e["status"] = body["status"]
    if body["status"] == "ongoing":
        e["resumed"] = __import__("datetime").date.today().isoformat()   # a resume by hand counts as activity for the 14-day rule
    write(PROJECTS / "index.json", index)
    return {"id": e["id"], "status": e["status"]}


def do_edit(body):
    _, e = entry(body.get("id", ""))
    if e.get("locked") or not e.get("file"):
        raise ValueError("this project can't be edited here")
    p = PROJECTS / e["file"]
    data = read(p)
    m = data.setdefault("meta", {})
    for k in ("title", "subtitle"):
        if k in body:
            m[k] = str(body[k]).strip()[:200]
    if "next" in body:
        m.setdefault("next", {})["what"] = str(body["next"]).strip()[:500]
    write(p, data)
    return {"meta": m}


def do_schedule_done(body):
    """Take a finished item off a project's schedule (the same as schedule.py --remove)."""
    _, e = entry(body.get("id", ""))
    if e.get("locked") or not e.get("file"):
        raise ValueError("this project can't be edited here")
    p = PROJECTS / e["file"]
    data = read(p)
    sched = data.get("meta", {}).get("schedule") or []
    item = {"date": str(body.get("date", "")), "what": str(body.get("what", ""))}
    if item not in sched:
        raise ValueError("not on the schedule")
    sched.remove(item)
    write(p, data)
    subprocess.run([sys.executable, str(HERE / "maps.py")], check=True)  # as schedule.py does
    return {"schedule": sched}



EMPTY_CALENDAR = {"meta": {"title": "Calendar", "lockedSubtitle": "Private. Sign in to see it.", "subtitle": "My week.", "updated": "2026-12-01", "next": {"what": "Add your first event with the Add button."}}, "calendar": {"timetable": {}, "routine": {"wake": {"mon": "07:00", "tue": "07:00", "wed": "07:00", "thu": "07:00", "fri": "07:00", "sat": "07:00", "sun": "07:00"}, "bed": {"mon": "22:30", "tue": "22:30", "wed": "22:30", "thu": "22:30", "fri": "22:30", "sat": "22:30", "sun": "22:30"}}, "events": []}}   # a new calendar: no events yet, awake 07:00 to 22:30


def do_set_pass(body):
    """Choose the password for a locked project whose index entry says "setup": true. Works once: the
    first password typed encrypts locked/<id>.json (lock.mjs) and the setup flag goes, so it can't be reset
    from the page again. The password is passed to lock.mjs and never saved."""
    i, e = entry(body.get("id", ""))
    if not e.get("locked") or not e.get("setup"):
        raise ValueError("this project has no password to choose")
    pw = str(body.get("pass", ""))
    if len(pw) < 4:
        raise ValueError("use at least 4 characters")
    plain = HERE / "locked" / e["file"]
    if not plain.exists():   # a fresh copy of the template: start the private copy from the empty starter
        plain.parent.mkdir(exist_ok=True)
        plain.write_text(json.dumps(EMPTY_CALENDAR, indent=2) + "\n")
    subprocess.run(["node", str(HERE / "lock.mjs"), e["id"]], check=True, cwd=str(HERE),
                   env={"PATH": __import__("os").environ.get("PATH", "") + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin", "TRACKER_PASSCODE": pw},
                   stdout=subprocess.DEVNULL)
    idx = read(PROJECTS / "index.json")
    for p in idx["projects"]:
        if p["id"] == e["id"]:
            p.pop("setup", None)
            p.pop("login", None)
    write(PROJECTS / "index.json", idx)
    return {"ok": True}



def do_locked_read(body):
    """The plain copy of a locked project (locked/<id>.json, never uploaded), for the page on this Mac only.
    The page compares it with what it just unlocked and, if Claude or you changed it, locks it again."""
    _, e = entry(body.get("id", ""))
    p = HERE / "locked" / (e["id"] + ".json")
    if not e.get("locked") or not p.exists():
        raise ValueError("no local copy")
    return {"text": p.read_text()}


def do_locked_save(body):
    """Save a locked project the page encrypted in the browser with the password typed there (the password
    itself never reaches this server). Only the encrypted form is accepted."""
    _, e = entry(body.get("id", ""))
    b = body.get("blob") or {}
    if not e.get("locked") or b.get("locked") is not True or not all(isinstance(b.get(k), (str, dict)) for k in ("kdf", "iv", "data", "meta")):
        raise ValueError("not an encrypted project")
    (PROJECTS / e["file"]).write_text(json.dumps(b, indent=1) + "\n")
    return {"ok": True}


CAL_KINDS = ("school", "homework", "sport", "activity", "watch", "other")


def do_calendar_event(body):
    """Add or remove one calendar event in the plain copy (locked/<id>.json). The page then locks it again
    with the password typed there (relock), so the plain and the locked copies always match."""
    import datetime, re
    _, e = entry(body.get("id", ""))
    p = HERE / "locked" / (e["id"] + ".json")
    if not e.get("locked") or not p.exists():
        raise ValueError("no local copy of this calendar")
    D = json.loads(p.read_text())
    ev = D.setdefault("calendar", {}).setdefault("events", [])
    if body.get("action") == "remove":
        n = len(ev)
        ev[:] = [x for x in ev if x.get("id") != body.get("event")]
        if len(ev) == n:
            raise ValueError("no such event")
    else:
        x = body.get("event") or {}
        what = str(x.get("what", "")).strip()[:80]
        date, t, end = str(x.get("date", "")), str(x.get("time", "")), str(x.get("end", ""))
        if not what:
            raise ValueError("give it a name")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            raise ValueError("pick a date")
        day = datetime.date.fromisoformat(date)
        hm = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
        if not hm.fullmatch(t) or (end and not hm.fullmatch(end)) or (end and end <= t):
            raise ValueError("check the times (the end must be after the start)")
        new = {"id": re.sub(r"[^a-z0-9]+", "-", what.lower()).strip("-")[:30] + "-" + date + "-" + t.replace(":", ""),
               "date": date, "time": t, "what": what, "kind": x.get("kind") if x.get("kind") in CAL_KINDS else "other"}
        if end:
            new["end"] = end
        note = str(x.get("note", "")).strip()[:200]
        if note:
            new["note"] = note
        if x.get("weekly") is True:
            new["weekly"] = True
            new["weekday"] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"][day.weekday()]
        ev[:] = [y for y in ev if y.get("id") != new["id"]] + [new]
    D.setdefault("meta", {})["updated"] = datetime.date.today().isoformat()
    p.write_text(json.dumps(D, indent=2, ensure_ascii=False) + "\n")
    return {"ok": True}


ROUTES = {"/api/calendar-event": do_calendar_event, "/api/ideas": do_ideas, "/api/status": do_status, "/api/edit": do_edit, "/api/schedule-done": do_schedule_done,
          "/api/set-pass": do_set_pass, "/api/locked-read": do_locked_read, "/api/locked-save": do_locked_save}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(HERE), **k)

    def send_json(self, code, obj):
        raw = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def open_file(self):
        """Only what the public site has too. Judged by the real file the address ends up at, so spelling it another
        way (%6c, capitals, ..) opens nothing; and only for this Mac's own address."""
        if self.headers.get("Host") not in (f"localhost:{PORT}", f"127.0.0.1:{PORT}"):
            return False
        root, p = HERE.resolve(), Path(self.translate_path(self.path)).resolve()
        if p == root:
            return True
        if root not in p.parents or not p.is_file():
            return False
        parts = p.relative_to(root).parts
        return parts[0] in ("projects", "graphs", "maps", "assets") or "/".join(parts) in ("index.html", "chat.html", "robots.txt", "chat-maps/GROUP-CHAT.md")

    def do_HEAD(self):
        return super().do_HEAD() if self.open_file() else self.send_json(404, {"error": "not here"})

    def do_GET(self):
        if self.path == "/api/ping":
            return self.send_json(200, {"ok": True})
        if not self.open_file():
            return self.send_json(404, {"error": "not here"})
        return super().do_GET()

    def do_POST(self):
        fn = ROUTES.get(self.path)
        if not fn:
            return self.send_json(404, {"error": "no such action"})
        if self.headers.get("X-Tracker") != "1":
            return self.send_json(403, {"error": "missing X-Tracker header"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            return self.send_json(200, fn(body))
        except (ValueError, KeyError, json.JSONDecodeError) as err:
            return self.send_json(400, {"error": str(err)})


if __name__ == "__main__":
    print(f"Tracker with editing: http://localhost:{PORT}  (Ctrl+C to stop)")
    ThreadingHTTPServer.request_queue_size = 64  # the page loads every project at once; the default queue of 5 refused some
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
