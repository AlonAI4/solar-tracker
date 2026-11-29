# Customise your tracker

Everything here is a small edit to a JSON file or one line of code. After changing a project, run `python3 sync.py`: it must print OK.

## Your projects (the planets)
Each project is a file in `projects/` plus one line in `projects/index.json`:
```json
{ "id": "my-game", "status": "ongoing", "file": "my-game.json", "accent": "#FF6A1F" }
```
- `id`: letters, numbers and dashes. The page for it is `#/my-game`.
- `status`: `ongoing` (a glowing lava planet close to the sun), `paused` or `done` (rocky, gas, ice or desert planets further out). An ongoing project with no step for 14 days shows as paused until its next step. Setting it to ongoing by hand starts its 14 days again.
- `accent`: the project's colour.

The easiest start: copy `projects/my-first-project.json`, rename it, and change `meta.title`, `meta.subtitle` and `meta.goal`. Phases are the moons. Steps (added with `add_step.py`) are the asteroids, and their bugs are counted on the step. Delete the three example projects when you have your own: remove their files and their lines in `index.json`.

Planets are ordered by how recently you worked on them: the newest is closest to the sun.

## Colours for one project
Projects use the tracker's own colours unless you give them a palette. Add two lines near the other `[data-p=...]` lines at the top of `index.html`:
```css
[data-p="my-game"]{--bg:#0b0d10;--text:#e7eaee;--fill:#E5484D;--acc:#F2555A;--on:#0b0d10;--two:#E5484D}
[data-theme="light"][data-p="my-game"],[data-theme="light"] [data-p="my-game"]{--bg:#f6f7f9;--text:#14171b;--fill:#B42318;--acc:#B42318;--on:#FFFFFF;--two:#B42318}
```

## Logos on the forges
Put a square PNG in `assets/world/logos/<id>.png` and add the id to `LOGOS` at the top of `assets/world/hall.js`.

## The hub's title
Search `index.html` for `My build log` and `Everything being built` and write your own.

## The calendar
Add and remove events with the calendar's **Add** button, through `serve.py` after signing in. Each event has a name, a kind, a date, a start and end time, a note, and an "every week" switch.

**Kinds** (the colours and icons) are school, homework, sport, activity, watch and other. They are listed in `KIND` in `index.html` and `CAL_KINDS` in `serve.py`. Change both if you rename one.

**Waking and sleeping hours** shade the grid. Edit `calendar.routine` in `locked/calendar.json`:
```json
"routine": { "wake": { "mon": "07:00", ... }, "bed": { "mon": "22:30", ... } }
```

**A school timetable** is optional. Add `calendar.timetable` to `locked/calendar.json`:
```json
"timetable": {
  "anchor": "2026-11-02",
  "lessons": { "A": { "mon": [ { "time": "08:30", "end": "09:20", "what": "Maths" } ] }, "B": { } },
  "weeks": { "2026-12-21": "none" },
  "travel": { "leave": "07:40", "back": "16:10" }
}
```
- `anchor` is a Monday in week A, and the weeks then alternate A and B. Use only `"A"` if every week is the same.
- `weeks` marks holiday weeks (`"none"`).
- `travel` draws the journey around school.
- A lesson called `PE` adds a "PE kit" reminder on that day.

After editing `locked/calendar.json` by hand, open the calendar on your computer and sign in. It locks itself again with your password.

## The group chat
`chat-maps/GROUP-CHAT.md` is the board. Each line under `## Board` is a message:
```
- 2026-12-01 Planner: the plan is ready, Builder can start
```
- Every chat name becomes a planet.
- A line that names another chat flies to it as a meteor. A line that names no chat flies into the sun, as a message to everyone.
- The chat that posted last orbits closest to the sun.

**Design a chat's planet.** Add it to `assets/world/chat-planets.json`, keyed by the chat's name:
```json
{ "Planner": { "kind": "ice", "color": "#9FB4C7", "air": "#5FE0F0",
  "ring": { "color": "#C9D6E2", "tilt": -25, "width": 0.5 }, "moons": 1, "size": 1.05, "spin": 0.8,
  "motto": "Up to 80 characters, shown when you click the planet" } }
```
- `kind`: lava, rocky, gas, ice or desert.
- `moons`: 0 to 3.
- `size`: 0.8 to 1.4.
- `spin`: 0 to 3.

Anything else in the file is ignored.

## Private words
Create `private-words.txt` with one word or name per line: surnames, family names, an email address. It is in `.gitignore`, so it never goes online. `sync.py` fails if any of these words appears in a project, the daily summaries, the ideas or the group chat. That way you can't publish them by mistake.

## Rules for Claude
The rules every project map repeats are in `RULES` at the top of `maps.py`. Change them to your own.

## Light and dark
The page follows your system theme. The Light/Dark button in the top bar switches it and remembers your choice.
