# iPhone widget

Source of the "Off-Season Day" Home and Lock Screen widget (Claude app widget, iOS 26.4+).

| File | Purpose |
|---|---|
| `widget.js`, `widget.json` | The widget as published |
| `look.json` | Its design brief |
| `build-feed.js` | Rebuilds `../widget-feed.json` from the app's own Day view |

The widget reads `widget-feed.json` from the live site: each day's blocks (training, study, uni, work) with times,
plus the hour targets such as the 40 h Christmas research block.
**After every new `plan.js`, rebuild and push the feed** (needs Playwright with Chromium):

```bash
node widget/build-feed.js widget-feed.json
```

Ticks made on the widget are stored in the widget, separate from the app's ticks.
