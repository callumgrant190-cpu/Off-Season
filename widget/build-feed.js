// Writes widget-feed.json: every day's blocks as the Day view shows them, for the iPhone widget.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
  const p = await b.newPage();
  await p.goto('file:///home/user/off-season/index.html');
  const feed = await p.evaluate(() => {
    const KIND = k => /^st-/.test(k) ? "s" : (k === "uni" || k === "assess") ? "u" : (k === "work" || k === "vol") ? "w" : "t";
    const days = {};
    DATA.weeks.forEach(w => w.days.forEach(d => {
      days[d.iso] = dayEvents(d, w).ev.filter(e => e.k !== "rec").sort((a, c) => a.a - c.a).map(e => {
        const k = KIND(e.k), parts = e.title.split(" · ");
        const title = k === "s" ? e.title.replace(/^Study · /, "") : k === "u" ? (parts[1] || parts[0]).replace(/\s*\([^)]*\)?/g, "").split(/[.,] /)[0].trim() : e.title;
        return [e.s, e.e, k, title, k === "u" ? parts[0] : ""];
      });
    }));
    const targets = (typeof STUDY_TARGETS !== "undefined" ? STUDY_TARGETS : []).map(t => ({label: t.label, from: t.from, to: t.to, hours: t.hours,
      blocks: Object.keys(days).filter(d => d >= t.from && d <= t.to).flatMap(d => days[d].filter(x => x[2] === "s" && x[3] === (LANE_NAME[t.lane] || t.lane))
        .map(x => [d + "|" + x[0] + "|" + x[3], (tkey(x[1]) - tkey(x[0])) / 60]))}));
    return {v: 1, from: DATA.weeks[0].from, to: DATA.weeks[DATA.weeks.length - 1].to, app: "https://callumgrant190-cpu.github.io/Off-Season/", days, targets};
  });
  await b.close();
  fs.writeFileSync(process.argv[2], JSON.stringify(feed));
  console.log('days', Object.keys(feed.days).length, 'bytes', JSON.stringify(feed).length, 'target blocks', feed.targets.map(t => t.blocks.length + ' / ' + t.blocks.reduce((a, x) => a + x[1], 0) + ' h'));
  console.log(JSON.stringify(feed.days['2026-12-16']));
})();
