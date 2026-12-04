# Off-Season Training Block

Phone-first training app for the off-season block (28 Sep 2026 - 7 Mar 2027), with a dashboard layout on wide screens.
Live at https://callumgrant190-cpu.github.io/Off-Season/ - add it to the home screen from Safari.

## What it does

- **Today**: morning check-in (sleep, energy, soreness, mood, stress, optional resting HR / HRV / weight), today's training with one-tap logging, uni deadlines, today and tomorrow in full.
- **Day**: hourly timeline. Tap a block for the session and to log it (RPE, minutes, notes and weights). Logged blocks show a tick.
- **Week**: the week's day cards.
- **Study**: every study block and uni item for the week, day by day, with tick boxes. Hours planned against done, by subject; weekly goals; deadlines; progress on hour targets such as the 40 h Christmas research block. Study blocks can also be ticked from Today and the Day view.
- **Stats**: countdowns, readiness, training load (session RPE x minutes, acute:chronic ratio), weekly plan vs done, muscle-load body map, 28-day readiness trend, adherence, recent sessions, backup.
- **Loads / Paces / Plan**: 1RM-driven gym loads, run paces from the 1 km time, the block explained.

## Files

| File | Purpose |
|---|---|
| `plan.js` | The plan data. **A new plan replaces only this file.** Format: `PLAN-FORMAT.md` |
| `index.html` | Layout and styles |
| `app.js` | Plan views (Today, Day, Week, Loads, Paces, Plan) |
| `track.js` | Logging, check-in, load, dashboard, backup |
| `study.js` | Study tab, study tick-offs and hour targets |
| `sw.js` | Offline support: network first, cached copy when there is no signal |
| `offseason.ics` | Calendar feed built from `plan.js` |

## Your data

Logs, check-ins and study ticks are stored on the device only (browser storage). Back up from Stats > Your data:
JSON for a full backup you can restore on another phone or browser, CSV for spreadsheets.
