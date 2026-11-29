# Solar Tracker

A project tracker that looks like a forge room with a solar system on the table. Every project is a planet, its phases are moons, and every step you finish becomes an asteroid. It also has:
- a private calendar locked with your own password;
- an ideas page;
- a group chat page where your Claude chats are planets that send each other messages as meteors.

It starts empty: three example planets, an empty calendar, no ideas and no messages. Make it yours with [CUSTOMISE.md](CUSTOMISE.md).

## What you need
- Python 3 (to run the local server and the scripts).
- Node.js (only to lock the calendar with your password).
- A free Cloudflare account, only if you want it online (Cloudflare Pages).
- Claude Code, if you want Claude to keep it up to date for you (see `skills/tracker`).

## Start it
```bash
python3 serve.py
```
Then open http://localhost:8801. The server only listens on your own computer. Through it you can:
- pause, resume and edit projects (right-click a card);
- add ideas;
- add and remove calendar events.

## Lock your calendar
Open **Calendar** while `serve.py` is running. The first password you type becomes the calendar's password. Only the locked (encrypted) copy goes online. The readable copy stays in `locked/`, which is never uploaded.

Then use **Add** in the calendar window to put events in. To remove one, click it, then click **Remove**. Every change locks itself again with your password.

## Add what you did
Write one step as JSON (see the top of `add_step.py` for every field), then:
```bash
python3 add_step.py my-first-project step.json
python3 sync.py
```
`sync.py` checks every number against the data and refuses anything wrong. It also rebuilds the short maps in `maps/`, so a Claude chat can read about 600 tokens instead of a whole project file.

Other helpers:
- `python3 status.py <project> paused|ongoing|done`
- `python3 schedule.py <project> <YYYY-MM-DD> "what"` (shows under Coming up)
- `python3 add_day.py <YYYY-MM-DD> <project> "what was done"` (a missed day)

## Put it online
1. Set `SITE` in `publish.sh` to a name for your site.
2. Sign in to Cloudflare once with `npx wrangler login`.
3. Run `./publish.sh`.

It uploads only the website's files. The site is hidden from search engines, but anyone with the link can see the projects (not the calendar). So keep private things out of project files, and list words that must never go online in `private-words.txt`: `sync.py` fails if one appears.

## Licence
MIT (see LICENSE). Three.js is MIT (`assets/world/THREE-LICENSE.txt`). The fonts are under the SIL Open Font License (`assets/fonts/LICENSES.txt`).
