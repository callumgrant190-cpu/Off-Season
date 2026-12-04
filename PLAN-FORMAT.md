# Plan file format

The app is split in two:

| File | What it is | Who changes it |
|---|---|---|
| `plan.js` | The plan: every week, day, session, uni item, study block and the Plan-tab text | The plan chat. Replace this file to change the plan |
| `index.html`, `app.js`, `track.js`, `sw.js` | The app: layout, views, logging, check-in, load, charts, backup | Only when the app itself changes |

**A new plan is one file: `plan.js`.** Logs, check-ins and settings live on the phone and survive any number of plan changes.
The calendar feed (`offseason.ics`) is rebuilt from `plan.js` after each plan update.

## What `plan.js` must define

Plain JavaScript, top-level `const`s, no `import`/`export`. Dates are `YYYY-MM-DD`, times are 24-hour `HH:MM`.

| Name | Shape | Used for |
|---|---|---|
| `DATA.weeks[]` | `{w, p, tag, from, to, days[7], sum}` | Every view. `w` = week number from 1, `p` = phase code (e.g. `"P2"`), `tag` = label such as `"DELOAD + TEST"` (a tag containing `TEST` drives the countdown), `from`/`to` = Monday/Sunday |
| `DATA.weeks[].days[]` | `{n, iso, f, t[], r, g, i, x, s}` | `n` = `"Mon"`, `f` = day focus (`SPEED`, `KEY`, `EASY`, `OFF`, `TEST`, `GYM`...), `t` = timed items like `"18:00 SPEED (coached)"`, `r` = running text, `g` = gym text, `i` = isometrics, `x` = recovery, `s` = study text or `"-"` |
| `DATA.weeks[].sum` | `[["Mon", "text"], ...]` | Plan tab week summaries |
| `DATA.phases[]` | `{n, w, d}` | Paces tab phase list |
| `DATA.loads[]` | `{w, fs, tb, bp}` | Loads tab table. `{tb\|85}` or `{tb\|80-85}` inside any text becomes kilos from the 1RM boxes |
| `UNI` | `{ "YYYY-MM-DD": [{t, m, x, k, c}] }` | Uni classes and deadlines. `k` = `class`, `due`, `assess`, `note` or `target`; `t` = `"11:00–13:00"` (en dash) or `"12:00"` for a deadline |
| `DUE` | `[{d, t, m, x, k, lab?}]` | Deadline list and countdown |
| `WEEKNOTE` | `{ "9": "text" }` | "Uni this week" note |
| `STUDY`, `STUDY_HL`, `STUDY2` | `{ "0".."6": [[start, end, lane, text]] }` | Study templates by weekday (0 = Monday) |
| `STUDY_FOR` | `w => template` | Which study template a week uses |
| `STUDY_FROM`, `STUDY_TO` | numbers | Weeks that have study blocks |
| `STUDY_OVERRIDE` | `{ "YYYY-MM-DD": [[start, end, lane, text]] }` | One-off study days |
| `FOCUS` | `{ "9": {lane: "text", All: "text"} }` | Weekly study focus |
| `LANE_NAME` | `{lane: "Label"}` | Study lane names |
| `ORM_DEF` | `{tb, fs, bp}` | Default 1RMs in kg |
| `ZONES` | `[[name, multiple of 1 km pace, "where it is used"]]` | Paces tab |
| `VOL_WEEK` | `w => true/false` | Weeks with Monday volunteering 09:30-12:00 |
| `STUDY_TARGETS` | `[{label, lane, from, to, hours}]` | Hour targets the Study tab tracks, e.g. the 40 h Christmas research block. Optional |
| `PLAN_HTML` | HTML string | Plan tab, "What this block is" down to the weekly list |
| `LOADS_HTML` | HTML string | Loads tab text below the lifts table, including the test targets |

## How session lengths are read

The Day view, logging and calendar take each session's length from the text:
easy runs from `"07:15 easy run 20 min"` in `r`, gym from `"16:45, 40 min"` in `g`, bikes from `"easy bike 30 min"`.
Anything else falls back to a default for its type (speed 60-70, aerobic 65, holds 25-35, GAA 90).
Keep the item names in `t` consistent (`easy run`, `SPEED`, `upper`, `lower gym`, `holds`, `aerobic`, `technical`, `bike`, `sauna`, `mobility`)
so sessions keep their colour, their muscle-map regions and their log history.

## Logs and renamed sessions

A logged session is keyed by date, start time and name. If a new plan moves or renames a session that is already logged,
the log still counts towards load and history; it just no longer ticks the new block in the Day view.

## The Christmas research block

The end of `plan.js` adds the 40 h Christmas research block: `STUDY_OVERRIDE` days for 21 Dec - 3 Jan (20 h of Project a week,
Mon-Thu, with 25 Dec, 1 Jan and the lab-shift weekends free), `FOCUS` for weeks 13-14 and `STUDY_TARGETS`.
**A new `plan.js` must keep that block**, or carry the same hours in its own `STUDY_OVERRIDE`, or the Study tab loses the 40 h target.

## Study tab ticks

Ticks are keyed by date, start time and lane (study blocks) or date, time and module (uni items).
Moving a block keeps its old tick on the old slot; the hours already ticked still count.
