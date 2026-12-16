const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o = {}) => Button({ action, args }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// Departure board: a dark board, amber for what is next.
const S = system({ ground: "#101215", well: "#1F2328", ink: "#F2EEE6", gray: "#F2EEE6B3", muted: "#F2EEE68C", accent: "#F2B84B" });
const { ground, well, ink, gray, muted, accent, t, second, hero, round, root } = S;
const FEED = "https://callumgrant190-cpu.github.io/Off-Season/widget-feed.json";
const APP = "https://callumgrant190-cpu.github.io/Off-Season/#day";
const LEFT = { maxWidth: "infinity", frameAlign: "leading" }, KEEP = 40;
const KIND = { t: "Training", s: "Study", u: "Uni", w: "Work" };
const isoOf = day => { const p = partsOf(day); return p.year + "-" + String(p.month).padStart(2, "0") + "-" + String(p.n).padStart(2, "0"); };
const mins = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; };
const clock = ctx => { const p = {}; for (const { type, value } of formatOf("en-GB", { timeZone: ctx.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ctx.now))) p[type] = +value; return p.hour * 60 + p.minute; };
const h1 = n => String(Math.round(n * 10) / 10);

// Today's blocks, the ones still to do first: upcoming, then missed, then done.
function today(ctx) {
  const s = ctx.state, day = dayOf(ctx.now, ctx.timeZone), iso = isoOf(day), now = clock(ctx), log = s.done[iso] || {};
  const all = (s.days[iso] || []).map(x => ({ ...x, iso, done: !!log[x.id], live: mins(x.s) <= now && now < mins(x.e), past: mins(x.e) <= now }));
  // Order by the clock only, so a tick never moves a row: what is still ahead, then what has passed.
  const ahead = all.filter(x => !x.past), gone = all.filter(x => x.past);
  const study = all.filter(x => x.k === "s"), plan = study.reduce((a, x) => a + mins(x.e) - mins(x.s), 0) / 60, got = study.filter(x => x.done).reduce((a, x) => a + mins(x.e) - mins(x.s), 0) / 60;
  // Tomorrow's blocks follow today's, named by their weekday.
  const tIso = isoOf(day + 1), tLog = s.done[tIso] || {}, wd = sayDay(day + 1, ctx.locale, { weekday: "short" });
  const next = (s.days[tIso] || []).map(x => ({ ...x, iso: tIso, done: !!tLog[x.id], later: wd, live: false, past: false }));
  return { day, iso, list: [...ahead, ...gone, ...next], next: ahead.find(x => !x.done), left: all.filter(x => !x.done).length, total: all.length, train: all.filter(x => x.k === "t").length, plan, got };
}
function targetOf(ctx) {
  const g = ctx.state.target; if (!g) return null;
  const day = dayOf(ctx.now, ctx.timeZone); if (dayOf(g.to) < day) return null;
  const dots = g.blocks.map(([id]) => (ctx.state.done[id.slice(0, 10)] || {})[id] ? 1 : 0);
  const got = g.blocks.reduce((a, [id, h]) => a + ((ctx.state.done[id.slice(0, 10)] || {})[id] ? h : 0), 0);
  return { ...g, dots, got, starts: dayOf(g.from) > day ? dayOf(g.from) : null };
}

widget = {
  layout: 2,
  initialState: { days: {}, target: null, done: {}, at: 0 },
  refreshMinutes: 360,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const r = await fetch(FEED);
    if (!r.ok) throw new Error("HTTP " + r.status + " for the day feed: " + (await r.text()).slice(0, 200));
    const f = await r.json();
    if (!f || typeof f.days !== "object") throw new Error("The day feed has another shape");
    const day = dayOf(ctx.now, ctx.timeZone), days = {};
    for (let i = 0; i < 3; i++) { const iso = isoOf(day + i);
      days[iso] = (Array.isArray(f.days[iso]) ? f.days[iso] : []).slice(0, 16).map(([s, e, k, title, sub]) => ({ id: iso + "|" + s + "|" + title, s, e, k, title: String(title || ""), sub: String(sub || "") })); }
    const g = (f.targets || []).find(x => x && dayOf(x.to) >= day);
    ctx.state.days = days;
    ctx.state.target = g ? { label: String(g.label), from: g.from, to: g.to, hours: +g.hours, blocks: (g.blocks || []).slice(0, 60) } : null;
    const keep = new Set([...Object.keys(days), ...(g ? g.blocks.map(([id]) => id.slice(0, 10)) : [])]);
    for (const iso of Object.keys(ctx.state.done)) if (!keep.has(iso) && dayOf(iso) < day - KEEP) delete ctx.state.done[iso];
    ctx.state.at = ctx.now;
  },
  timeline(ctx) {
    const d = new Date(ctx.now), base = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const iso = isoOf(dayOf(ctx.now, ctx.timeZone)), marks = new Set();
    for (const x of ctx.state.days[iso] || []) for (const m of [mins(x.s) - 20, mins(x.s), mins(x.e)]) marks.add(base + m * 60000 + 1000);
    return [...[...marks].filter(at => at > ctx.now).sort((a, b) => a - b).slice(0, 30).map(at => ({ at, state: {} })), ...midnights(ctx.now)];
  },
  relevantNow(ctx) { const n = today(ctx).next; return !!n && (n.live || mins(n.s) - clock(ctx) <= 20); },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    async tick(ctx, a) {
      const log = ctx.state.done[a.iso] || (ctx.state.done[a.iso] = {});
      if (log[a.id]) delete log[a.id]; else log[a.id] = ctx.now;
    },
  },
  render(ctx) {
    const f = ctx.family, small = f === "small", wide = f === "extraWide", d = today(ctx), g = targetOf(ctx);
    const head = d.next ? (d.next.live ? "Now · until " + d.next.e : "Next · " + d.next.s + "–" + d.next.e) : d.total ? "Day done" : "Free day";
    const after = ctx.state.at ? "Nothing planned today" : "Loading your plan";
    const tick = x => Button({ action: "tick", args: { iso: x.iso, id: x.id } },
      Icon(x.done ? "check-circle" : "circle", { font: 20, style: x.done ? "fill" : undefined, color: x.done ? accent : gray, width: 32, height: 32, label: (x.done ? "Done, " : "Not done, ") + x.title + " at " + x.s }));
    const chip = x => t(x.s, 13, "bold", { design: "monospaced", color: x === d.next ? ground : x.done ? muted : ink, background: x === d.next ? accent : well, cornerRadius: 8, width: 52, height: 28, border: x === d.next ? { color: ink, width: 2 } : undefined });
    const name = (x, lines) => t((x.later ? x.later + " · " : "") + x.title, 13, "semibold", { color: x.done || x.later ? muted : ink, lineLimit: lines, textAlign: "leading", ...LEFT });
    const row = h => x => small
      ? VStack({ align: "leading", spacing: 4, height: h, ...LEFT }, name(x, 3), Spacer({ minLength: 0 }), HStack({ spacing: 8, ...LEFT }, chip(x), Spacer(), tick(x)))
      : HStack({ spacing: 10, height: h, ...LEFT }, chip(x), name(x, 2), tick(x));
    const label = small ? d.left + " to do" : d.left ? count(d.left, "block") + " to do" : "All done";
    const board = h => d.list.length
      ? ZStack({ align: "topTrailing", ...FULL }, List({ id: "blocks", spacing: 0 }, Header({ height: 32, padding: { trailing: small ? 0 : 36 } }, t(label, small ? 15 : 17, "semibold", { contentTransition: "numericText", ...LEFT })), d.list.map(row(h))),
          small ? null : round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" }))
      : VStack({ align: "leading", spacing: 4, ...FULL, frameAlign: "topLeading" }, hero(ctx.state.at ? "Free day" : "Opening", ctx.state.at ? "Rest" : "One moment", small ? 17 : 28), second(after, 15, { lineLimit: 2 }), Spacer());
    const bar = (part, whole, h = 6) => ZStack({ align: "leading", height: h, maxWidth: "infinity", clip: "capsule" }, Capsule({ fill: { color: ink, opacity: 0.15 } }),
      Capsule({ fill: accent, width: whole > 0 ? Math.max(h, Math.min(1, part / whole) * 84) : 0, hidden: !(part > 0) }));
    const big = d.next ? d.next.title : d.total ? "All blocks ticked" : "Rest";
    const top = HStack({ align: "top", spacing: 12, height: 72, ...LEFT },
      VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, second(head, 15),
        t(big, big.length > 14 ? 20 : 28, "bold", { lineLimit: 2, minScale: 0.7, textAlign: "leading", accentable: true, ...LEFT })),
      VStack({ align: "trailing", spacing: 2, width: 84 }, second("Study", 15), t(h1(d.got) + "/" + h1(d.plan) + " h", 20, "bold", { contentTransition: "numericText", fixedSize: true }), bar(d.got, d.plan)));
    const goal = g ? S.box({ height: 84, ...LEFT, spacing: 6 },
      HStack({ spacing: 8, ...LEFT }, t(g.label, 15, "semibold", LEFT), t(h1(g.got) + " of " + g.hours + " h", 15, "bold", { color: accent, fixedSize: true, contentTransition: "numericText" })),
      second(g.starts ? "Starts " + sayDay(g.starts, ctx.locale) : "Ends " + sayDay(dayOf(g.to), ctx.locale), 13, LEFT),
      Dots({ data: g.dots, columns: g.dots.length || 1, gap: 0.3, shape: "rounded", color: accent, maxWidth: "infinity", height: 12, label: h1(g.got) + " of " + g.hours + " hours" }))
      : S.box({ height: 84, ...LEFT }, t("Today", 15, "semibold"), second(count(d.train, "training block") + " · " + h1(d.plan) + " h study", 13, LEFT));
    if (small || f === "medium") return VStack({ ...root }, board(small ? ctx.height - 72 : Math.floor((ctx.height - 72) / 2)));
    if (wide) return HStack({ ...root, spacing: 32, align: "top" }, VStack({ spacing: 16, width: 340 }, top, goal, Spacer()), board(Math.floor((ctx.height - 72) / 5)));
    const xl = f === "extraLarge", n = xl ? 6 : 4, rest = ctx.height - 40 - 72 - 12 - (xl ? 96 : 0) - 32;
    return VStack({ ...root, spacing: 12 }, top, xl ? goal : null, board(Math.floor(rest / n)));
  },
  lockScreen: {
    circular: ctx => { const n = today(ctx).next; return VStack({ spacing: 0 }, Text(n ? (n.live ? "Now" : "Next") : "Done", { font: 13, color: "secondary" }), Text(n ? n.s : "✓", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const d = today(ctx), n = d.next;
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text(n ? (n.live ? "Now · until " + n.e : "Next · " + n.s) : d.total ? "Day done" : "Free day", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(n ? n.title : "Nothing left today", { font: 15, lineLimit: 1 }),
        Text(count(d.left, "block") + " to do", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const n = today(ctx).next, w = n && (n.s + " " + n.title).length <= 22 ? n.title : n && KIND[n.k]; return Text(n ? n.s + " " + w : "Day done", { lineLimit: 1 }); },
  },
  extraWide: ctx => widget.render(ctx),
};
