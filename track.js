/* Tracking layer: session logs, morning check-in, training load, dashboard, backup.
   Everything is stored in this browser only (localStorage key os_log_v1). */
const LOG_KEY = "os_log_v1";
const TRAIN_KINDS = new Set(["speed", "gaa", "aero", "gym", "easy"]);
let LOG = loadLog();
let editingCI = false, sheetCtx = null;

function loadLog(){
  try { const v = JSON.parse(localStorage.getItem(LOG_KEY)); if (v && v.s && v.w) { v.meta = v.meta || {}; v.t = v.t || {}; return v; } } catch(e){}
  return {v: 1, s: {}, w: {}, t: {}, meta: {}};
}
function saveLog(){
  try { localStorage.setItem(LOG_KEY, JSON.stringify(LOG)); return true; }
  catch(e){ toast("Could not save on this device"); return false; }
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(e){}

/* ---------- dates and plan lookups ---------- */
const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return isoOf(d); };
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const longDate = iso => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
const DAY_INDEX = {};
DATA.weeks.forEach(w => w.days.forEach((d, i) => { DAY_INDEX[d.iso] = {week: w, day: d, i}; }));
const PLANNED = {};
function plannedTraining(iso){
  if (PLANNED[iso]) return PLANNED[iso];
  const x = DAY_INDEX[iso];
  let ev = [];
  if (x) { try { ev = dayEvents(x.day, x.week).ev.filter(e => TRAIN_KINDS.has(e.k)); } catch(e){ ev = []; } }
  return (PLANNED[iso] = ev.sort((a, b) => a.a - b.a));
}
const sessKey = (iso, e) => `${iso}|${e.s}|${e.title}`;
const evMins = e => Math.max(0, tkey(e.e) - tkey(e.s));
function plannedRpe(e){
  const t = e.title.toLowerCase();
  if (e.k === "speed") return /technical/.test(t) ? 5 : 8;
  if (e.k === "gaa") return 7;
  if (e.k === "gym") return /upper/.test(t) ? 6 : 7;
  if (e.k === "aero") return /easy/.test(t) ? 3 : /aerobic|tempo|interval/.test(t) ? 6 : 5;
  return 3;
}

/* ---------- load maths ---------- */
function loadByIso(){
  const m = {};
  Object.values(LOG.s).forEach(r => { if (r.rpe && r.min) m[r.iso] = (m[r.iso] || 0) + r.rpe * r.min; });
  return m;
}
const plannedLoad = iso => plannedTraining(iso).reduce((s, e) => s + evMins(e) * plannedRpe(e), 0);
function loadStatus(){
  const L = loadByIso(), t = todayIso();
  let acute = 0, chronic = 0;
  for (let i = 0; i < 28; i++) { const v = L[addDays(t, -i)] || 0; chronic += v; if (i < 7) acute += v; }
  const logged = Object.keys(L).sort();
  const span = logged.length ? daysBetween(logged[0], t) + 1 : 0;
  const ratio = chronic > 0 && span >= 21 ? acute / (chronic / 4) : null;
  return {acute, chronic: chronic / 4, ratio, span};
}
function acwrBand(r){
  if (r == null) return ["Building baseline", "var(--muted)", "Needs about 3 weeks of logged sessions before the ratio means anything."];
  if (r < 0.8) return ["Low", "var(--aero)", "Less than your recent normal. Fine in a deload; otherwise you are losing fitness."];
  if (r <= 1.3) return ["Sweet spot", "var(--easy)", "This week matches what your body is used to."];
  if (r <= 1.5) return ["Caution", "var(--gym)", "A jump on your recent normal. Keep extra running and sprinting off the menu."];
  return ["High spike", "var(--speed)", "Well above your recent normal. This is when soft-tissue injuries pile up: drop volume."];
}

/* ---------- readiness ---------- */
const CI_FIELDS = [["sq", "Sleep quality", "Poor", "Great"], ["en", "Energy", "Flat", "Fresh"], ["so", "Soreness", "None", "Very sore"],
  ["mo", "Mood", "Low", "Good"], ["st", "Stress", "Low", "High"]];
function readiness(w){
  if (!w) return null;
  const v = [w.sq, w.en, w.so != null ? 6 - w.so : null, w.mo, w.st != null ? 6 - w.st : null].filter(x => x != null);
  if (!v.length) return null;
  let s = (v.reduce((a, b) => a + b, 0) / v.length - 1) / 4 * 100;
  if (w.sleep && w.sleep < 7) s -= (7 - w.sleep) * 6;
  return Math.max(0, Math.min(100, Math.round(s)));
}
function readyBand(r){
  if (r >= 75) return ["Ready", "var(--easy)", "Train as planned."];
  if (r >= 55) return ["Moderate", "var(--gym)", "Train as planned, but stop sprints at the first slow rep."];
  return ["Low", "var(--speed)", "Keep the quality work short and cut the volume today."];
}

/* ---------- body map ---------- */
const REGION_NAME = {shoulders: "Shoulders", chest: "Chest", arms: "Arms", core: "Core", back: "Back", hipflex: "Hip flexors",
  quads: "Quads", hams: "Hamstrings", glutes: "Glutes", calves: "Calves"};
function regionsFor(title, k){
  const t = title.toLowerCase(), r = {};
  const add = o => Object.entries(o).forEach(([a, b]) => { r[a] = (r[a] || 0) + b; });
  if (k === "gaa" || /gaa|match|game/.test(t)) add({hams: 2, quads: 2, calves: 2, glutes: 2, hipflex: 1, core: 1});
  else if (k === "speed" || /speed|sprint|technical|test/.test(t)) add({hams: 3, glutes: 2, calves: 2, hipflex: 2, quads: 1});
  if (/upper/.test(t)) add({chest: 3, shoulders: 3, back: 3, arms: 2, core: 1});
  if (/lower|trap|squat/.test(t)) add({quads: 3, glutes: 3, hams: 2, back: 1, core: 1});
  if (/bike/.test(t)) add({quads: 3, glutes: 1, calves: 1});
  else if (k === "aero" || /run|aerobic|tempo|interval/.test(t)) add({calves: 2, quads: 2, hams: 1, glutes: 1, hipflex: 1});
  if (/hold/.test(t)) add({calves: 2, quads: 2});
  if (/nordic/.test(t)) add({hams: 3});
  if (!Object.keys(r).length) add({core: 1});
  return r;
}
function bodyLoad(){
  const t = todayIso(), from = addDays(t, -6), R = {};
  const recent = Object.values(LOG.s).filter(r => r.iso >= from && r.iso <= t && r.rpe && r.min);
  let mode = "logged";
  let items = recent.map(r => ({title: r.title, k: r.k, load: r.rpe * r.min}));
  if (!items.length) {
    mode = "planned";
    const x = DAY_INDEX[t];
    const days = x ? x.week.days.map(d => d.iso) : [];
    items = days.flatMap(iso => plannedTraining(iso).map(e => ({title: e.title, k: e.k, load: evMins(e) * plannedRpe(e)})));
  }
  items.forEach(it => { const reg = regionsFor(it.title, it.k), tot = Object.values(reg).reduce((a, b) => a + b, 0);
    Object.entries(reg).forEach(([k, v]) => { R[k] = (R[k] || 0) + it.load * v / tot; }); });
  return {R, mode};
}
function bodySVG(R){
  const max = Math.max(0, ...Object.values(R));
  const f = r => `fill="var(--hot)" fill-opacity="${(0.08 + 0.87 * (max ? (R[r] || 0) / max : 0)).toFixed(2)}"`;
  const base = `fill="var(--line)"`;
  const fig = (ox, front) => `<g transform="translate(${ox},0)">
    <circle cx="50" cy="13" r="10" ${base}/><rect x="45" y="22" width="10" height="8" ${base}/>
    <ellipse cx="31" cy="37" rx="9" ry="8" ${f("shoulders")}/><ellipse cx="69" cy="37" rx="9" ry="8" ${f("shoulders")}/>
    ${front ? `<rect x="37" y="30" width="26" height="22" rx="6" ${f("chest")}/><rect x="39" y="54" width="22" height="28" rx="6" ${f("core")}/>`
            : `<rect x="37" y="30" width="26" height="27" rx="6" ${f("back")}/><rect x="39" y="59" width="22" height="23" rx="6" ${f("back")}/>`}
    <rect x="19" y="45" width="9" height="24" rx="4.5" ${f("arms")}/><rect x="72" y="45" width="9" height="24" rx="4.5" ${f("arms")}/>
    <rect x="17" y="71" width="8" height="23" rx="4" ${f("arms")}/><rect x="75" y="71" width="8" height="23" rx="4" ${f("arms")}/>
    ${front ? `<ellipse cx="43" cy="88" rx="6.5" ry="5" ${f("hipflex")}/><ellipse cx="57" cy="88" rx="6.5" ry="5" ${f("hipflex")}/>
               <rect x="35" y="95" width="13" height="44" rx="6.5" ${f("quads")}/><rect x="52" y="95" width="13" height="44" rx="6.5" ${f("quads")}/>
               <rect x="37" y="144" width="10" height="36" rx="5" ${f("calves")}/><rect x="53" y="144" width="10" height="36" rx="5" ${f("calves")}/>`
            : `<ellipse cx="42" cy="90" rx="9" ry="8" ${f("glutes")}/><ellipse cx="58" cy="90" rx="9" ry="8" ${f("glutes")}/>
               <rect x="35" y="99" width="13" height="40" rx="6.5" ${f("hams")}/><rect x="52" y="99" width="13" height="40" rx="6.5" ${f("hams")}/>
               <ellipse cx="42" cy="158" rx="6.5" ry="17" ${f("calves")}/><ellipse cx="58" cy="158" rx="6.5" ry="17" ${f("calves")}/>`}
    <ellipse cx="42" cy="186" rx="6" ry="3" ${base}/><ellipse cx="58" cy="186" rx="6" ry="3" ${base}/>
    <text x="50" y="200" text-anchor="middle" class="svg-l">${front ? "FRONT" : "BACK"}</text></g>`;
  return `<svg class="body" viewBox="0 0 210 206" role="img" aria-label="Body map of training load">${fig(0, true)}${fig(110, false)}</svg>`;
}

/* ---------- small SVG pieces ---------- */
function ring(frac, label, color, sub){
  const c = 2 * Math.PI * 30, f = Math.max(0, Math.min(1, frac || 0));
  return `<svg class="ring" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="30" fill="none" stroke="var(--line)" stroke-width="7"/>
    <circle cx="38" cy="38" r="30" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)"/>
    <text x="38" y="${sub ? 38 : 43}" text-anchor="middle" class="ring-n">${label}</text>${sub ? `<text x="38" y="52" text-anchor="middle" class="svg-l">${sub}</text>` : ""}</svg>`;
}
function weeklyChart(){
  const t = todayIndex(), cur = t.state === "before" ? 1 : t.w, from = Math.max(1, cur - 7), L = loadByIso();
  const weeks = DATA.weeks.slice(from - 1, cur).map(w => ({w: w.w, tag: w.tag,
    plan: w.days.reduce((s, d) => s + plannedLoad(d.iso), 0), done: w.days.reduce((s, d) => s + (L[d.iso] || 0), 0)}));
  const max = Math.max(1, ...weeks.map(w => Math.max(w.plan, w.done)));
  const W = 320, H = 130, bw = W / weeks.length;
  const bars = weeks.map((w, i) => { const x = i * bw + bw * 0.18, wd = bw * 0.64, hp = (H - 24) * w.plan / max, hd = (H - 24) * w.done / max;
    return `<rect x="${x}" y="${H - 18 - hp}" width="${wd}" height="${hp}" rx="3" class="b-plan"/>
      <rect x="${x + wd * 0.2}" y="${H - 18 - hd}" width="${wd * 0.6}" height="${hd}" rx="3" class="b-done${w.w === cur ? " cur" : ""}"/>
      <text x="${x + wd / 2}" y="${H - 4}" text-anchor="middle" class="svg-l">W${w.w}</text>`; }).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly load, planned against done">${bars}</svg>`;
}
function wellnessChart(){
  const t = todayIso(), days = Array.from({length: 28}, (_, i) => addDays(t, i - 27));
  const pts = days.map((d, i) => ({i, r: readiness(LOG.w[d]), s: LOG.w[d] && LOG.w[d].sleep}));
  if (pts.filter(p => p.r != null).length < 2) return `<p class="note">Check in each morning. The trend appears after a couple of days.</p>`;
  const W = 320, H = 120, x = i => 8 + i * (W - 16) / 27, y = r => H - 16 - (H - 26) * r / 100;
  const sleep = pts.filter(p => p.s).map(p => { const h = (H - 26) * Math.min(p.s, 10) / 10;
    return `<rect x="${x(p.i) - 3}" y="${H - 16 - h}" width="6" height="${h}" rx="2" class="b-sleep"/>`; }).join("");
  const line = pts.filter(p => p.r != null).map(p => `${x(p.i).toFixed(1)},${y(p.r).toFixed(1)}`).join(" ");
  const dots = pts.filter(p => p.r != null).map(p => `<circle cx="${x(p.i)}" cy="${y(p.r)}" r="2.6" class="dot"/>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Readiness and sleep, last 28 days">
    <line x1="8" x2="${W - 8}" y1="${y(75)}" y2="${y(75)}" class="g-line"/><line x1="8" x2="${W - 8}" y1="${y(55)}" y2="${y(55)}" class="g-line"/>
    ${sleep}<polyline points="${line}" class="ln-ready"/>${dots}
    <text x="8" y="${H - 3}" class="svg-l">${fmt(days[0])}</text><text x="${W - 8}" y="${H - 3}" text-anchor="end" class="svg-l">Today</text></svg>
    <div class="legend"><span><i class="lg-ready"></i>Readiness</span><span><i class="lg-sleep"></i>Sleep hours</span></div>`;
}

/* ---------- cards ---------- */
const segBtns = (name, n, val) => `<div class="seg seg-${n}" data-name="${name}">${Array.from({length: n}, (_, i) =>
  `<button type="button" data-seg="${i + 1}" aria-pressed="${+val === i + 1}">${i + 1}</button>`).join("")}</div><input type="hidden" name="${name}" value="${val ?? ""}">`;
function checkinCard(){
  const t = todayIso(), w = LOG.w[t];
  if (!w || editingCI) {
    const v = w || {};
    return `<section class="card ci"><div class="c-h"><h3>Morning check-in</h3><span class="eyebrow">${fmt(t)}</span></div>
      <form data-form="ci">
        <div class="ci-row"><div class="ci-l"><span>Sleep</span><small>hours</small></div>
          <input name="sleep" class="in-sm" type="number" inputmode="decimal" step="0.25" min="0" max="14" value="${v.sleep ?? ""}" placeholder="7.5"></div>
        ${CI_FIELDS.map(([k, l, a, b]) => `<div class="ci-row"><div class="ci-l"><span>${l}</span><small>${a} → ${b}</small></div>${segBtns(k, 5, v[k])}</div>`).join("")}
        <details${v.rhr || v.hrv || v.wt ? " open" : ""}><summary>Numbers from your Garmin (optional)</summary>
          <div class="inputs"><div><label>Resting HR</label><input name="rhr" type="number" inputmode="numeric" value="${v.rhr ?? ""}"></div>
          <div><label>HRV (ms)</label><input name="hrv" type="number" inputmode="numeric" value="${v.hrv ?? ""}"></div>
          <div><label>Weight (kg)</label><input name="wt" type="number" inputmode="decimal" step="0.1" value="${v.wt ?? ""}"></div></div></details>
        <div class="lg-act"><button class="btn pri" type="submit">Save check-in</button>${w ? `<button class="btn ghost" type="button" data-act="ci-cancel">Cancel</button>` : ""}</div>
      </form></section>`;
  }
  const r = readiness(w), [lab, col, hint] = readyBand(r ?? 0);
  const chips = [w.sleep ? `${w.sleep} h sleep` : "", w.rhr ? `RHR ${w.rhr}` : "", w.hrv ? `HRV ${w.hrv} ms` : "", w.wt ? `${w.wt} kg` : ""].filter(Boolean);
  return `<section class="card ci"><div class="c-h"><h3>Readiness</h3><button class="lnk" data-act="ci-edit">Edit</button></div>
    <div class="rd">${ring((r ?? 0) / 100, r ?? "-", col)}<div><b class="rd-l" style="color:${col}">${lab}</b><p class="note">${hint}</p>
    ${chips.length ? `<div class="chips">${chips.map(c => `<span>${c}</span>`).join("")}</div>` : ""}</div></div></section>`;
}
function sessionsFor(iso){
  const planned = plannedTraining(iso).map(e => ({e, key: sessKey(iso, e), log: LOG.s[sessKey(iso, e)]}));
  const extras = Object.entries(LOG.s).filter(([, v]) => v.iso === iso && v.extra)
    .map(([key, log]) => ({e: {s: log.s, e: hhmm(tkey(log.s) + (log.min || 0)), title: log.title, k: log.k}, key, log, extra: true}));
  return planned.concat(extras).sort((a, b) => tkey(a.e.s) - tkey(b.e.s));
}
function trainingCard(iso){
  const list = sessionsFor(iso), done = list.filter(x => x.log).length;
  const rows = list.map(x => `<button class="tr-row k-${x.e.k}${x.log ? " done" : ""}" data-act="log" data-iso="${iso}" data-key="${esc(x.key)}">
      <span class="tr-t">${x.e.s}</span><span class="tr-n">${esc(x.e.title)}</span>
      <span class="tr-s">${x.log ? `✓ RPE ${x.log.rpe} · ${x.log.min} min` : "Log"}</span></button>`).join("");
  return `<section class="card"><div class="c-h"><h3>${iso === todayIso() ? "Today's training" : fmt(iso)}</h3><span class="eyebrow">${done}/${list.length} logged</span></div>
    ${rows || `<p class="note">Nothing planned. Log a GAA session or anything extra below.</p>`}
    <div class="lg-act"><button class="btn ghost" data-act="add" data-iso="${iso}">+ Add session (GAA, match, extra)</button></div></section>`;
}
function countdownTiles(){
  const t = todayIso(), ti = todayIndex(), total = NWEEKS * 7;
  const dayN = Math.min(total, Math.max(0, daysBetween(DATA.weeks[0].from, t) + 1));
  const test = DATA.weeks.find(w => /test/i.test(w.tag || "") && w.to >= t);
  const end = DATA.weeks[NWEEKS - 1].to, due = dueSoon(1)[0];
  const tile = (n, l, s, c) => `<div class="tile"${c ? ` style="--tc:${c}"` : ""}><b>${n}</b><span>${l}</span>${s ? `<small>${esc(s)}</small>` : ""}</div>`;
  return [
    tile(dayN, `Day of ${total}`, ti.state === "in" ? `Week ${ti.w} · ${DATA.weeks[ti.w - 1].p}` : "", "var(--aero)"),
    test ? (test.from <= t ? tile("Now", "Test week", `Week ${test.w} · ${test.tag}`, "var(--speed)")
      : tile(daysBetween(t, test.from), "Days to test", `Week ${test.w} · ${test.tag}`, "var(--speed)")) : "",
    tile(Math.max(0, daysBetween(t, end)), "Days left", `Ends ${fmt(end)}`, "var(--gym)"),
    due ? tile(due.days, "Days to deadline", `${due.m} ${due.x}`, "var(--uni)") : ""
  ].join("");
}
function loadCard(){
  const s = loadStatus(), [lab, col, hint] = acwrBand(s.ratio);
  const pos = s.ratio == null ? null : Math.min(100, s.ratio / 2 * 100);
  return `<section class="card"><div class="c-h"><h3>Training load</h3><span class="eyebrow">Last 7 days</span></div>
    <div class="kpis"><div><b class="big">${Math.round(s.acute)}</b><span>Acute load (AU)</span></div>
    <div><b class="big">${Math.round(s.chronic)}</b><span>4-week weekly avg</span></div>
    <div><b class="big" style="color:${col}">${s.ratio == null ? "–" : s.ratio.toFixed(2)}</b><span>Acute : chronic</span></div></div>
    <div class="meter"><i class="m-ok"></i>${pos == null ? "" : `<b style="left:${pos}%;background:${col}"></b>`}</div>
    <div class="meter-l"><span>0</span><span>0.8</span><span>1.3</span><span>2.0</span></div>
    <p class="note"><b style="color:${col}">${lab}.</b> ${hint}${s.ratio == null && s.span ? ` ${s.span} of 21 days so far.` : ""}</p>
    <p class="note">Load = session RPE × minutes, logged after each session.</p></section>`;
}
const weeklyCard = () => `<section class="card"><div class="c-h"><h3>Weekly load</h3><span class="eyebrow">Plan vs done</span></div>${weeklyChart()}
  <div class="legend"><span><i class="lg-plan"></i>Planned (estimated RPE)</span><span><i class="lg-done"></i>Logged</span></div></section>`;
function bodyCard(){
  const {R, mode} = bodyLoad(), tot = Object.values(R).reduce((a, b) => a + b, 0);
  const top = Object.entries(R).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return `<section class="card"><div class="c-h"><h3>Muscle load</h3><span class="eyebrow">${mode === "logged" ? "Logged, last 7 days" : "Planned this week"}</span></div>
    <div class="bodywrap">${bodySVG(R)}<div class="toplist">${top.map(([k, v]) =>
      `<div><b>${Math.round(v / tot * 100)}%</b><span>${REGION_NAME[k]}</span></div>`).join("") || `<p class="note">No training yet.</p>`}</div></div>
    ${mode === "planned" ? `<p class="note">Showing the plan until you log sessions.</p>` : ""}</section>`;
}
const wellnessCard = () => `<section class="card"><div class="c-h"><h3>Readiness trend</h3><span class="eyebrow">28 days</span></div>${wellnessChart()}</section>`;
function adherenceCard(){
  const t = todayIso(), ti = todayIndex();
  const count = isos => isos.reduce((a, iso) => { const l = sessionsFor(iso).filter(x => !x.extra); return [a[0] + l.filter(x => x.log).length, a[1] + l.length]; }, [0, 0]);
  const wk = ti.state === "in" ? DATA.weeks[ti.w - 1].days.map(d => d.iso).filter(d => d <= t) : [];
  const all = Object.keys(DAY_INDEX).filter(d => d <= t && d >= (LOG.meta.since || t));
  const [wd, wp] = count(wk), [ad, ap] = count(all);
  return `<section class="card"><div class="c-h"><h3>Sessions done</h3><span class="eyebrow">Planned to date</span></div>
    <div class="rd">${ring(wp ? wd / wp : 0, `${wd}/${wp}`, "var(--aero)", "this week")}
    <div><p class="note">${LOG.meta.since && ap ? `${Math.round(ad / ap * 100)}% of planned sessions logged since you started tracking (${fmt(LOG.meta.since)}).` : "Log your first session to start the count."}</p></div></div></section>`;
}
function recentCard(){
  const rows = Object.values(LOG.s).sort((a, b) => (b.iso + b.s).localeCompare(a.iso + a.s)).slice(0, 8);
  return `<section class="card"><div class="c-h"><h3>Recent sessions</h3></div>${rows.length ? `<div class="scroll"><table>
    <thead><tr><th>Date</th><th>Session</th><th>Min</th><th>RPE</th><th>Load</th></tr></thead><tbody>${rows.map(r =>
    `<tr><td class="num">${fmt(r.iso)}</td><td>${esc(r.title)}</td><td class="num">${r.min}</td><td class="num">${r.rpe}</td><td class="num">${r.min * r.rpe}</td></tr>`).join("")}
    </tbody></table></div>` : `<p class="note">Nothing logged yet. Tap a session on the Today tab or in the Day view.</p>`}</section>`;
}
function dataCard(){
  const n = Object.keys(LOG.s).length, m = Object.keys(LOG.w).length, q = Object.keys(LOG.t || {}).length, last = LOG.meta.lastExport;
  return `<section class="card"><div class="c-h"><h3>Your data</h3><span class="eyebrow">${n} sessions · ${m} check-ins · ${q} ticks</span></div>
    <p class="note">Everything stays on this phone. Back it up weekly; import the file on a new phone or browser to carry on.</p>
    <p class="note">Last backup: <b>${last ? `${Math.floor((Date.now() - last) / 86400000)} days ago` : "never"}</b></p>
    <div class="lg-act wrapbtn"><button class="btn pri" data-act="export">Back up (JSON)</button>
      <button class="btn ghost" data-act="csv-s">Sessions CSV</button><button class="btn ghost" data-act="csv-w">Check-ins CSV</button>
      <label class="btn ghost">Restore backup<input type="file" accept=".json,application/json" data-act="import" hidden></label></div></section>`;
}
function backupNag(){
  const n = Object.keys(LOG.s).length + Object.keys(LOG.w).length, last = LOG.meta.lastExport;
  if (n < 5 || (last && Date.now() - last < 7 * 86400000)) return "";
  return `<div class="nag"><span>${last ? `Last backup ${Math.floor((Date.now() - last) / 86400000)} days ago.` : "Your logs are not backed up yet."}</span>
    <button class="btn ghost" data-act="export">Back up</button></div>`;
}

/* ---------- views ---------- */
const _renderToday = renderToday;
renderToday = function(){
  _renderToday();
  const el = document.getElementById("v-today"), orig = el.innerHTML, t = todayIso();
  el.innerHTML = `<div class="dash3">
    <div class="c-left">${backupNag()}${checkinCard()}<div class="desk"><div class="tiles t2">${countdownTiles()}</div>${wellnessCard()}</div></div>
    <div class="c-mid">${trainingCard(t)}${orig}</div>
    <div class="c-right desk">${loadCard()}${bodyCard()}${adherenceCard()}</div></div>`;
};
function renderStats(){
  document.getElementById("v-stats").innerHTML = `<div class="tiles">${countdownTiles()}</div>
    <div class="dash">${checkinCard()}${loadCard()}${weeklyCard()}${bodyCard()}${wellnessCard()}${adherenceCard()}${recentCard()}${dataCard()}</div>`;
}
const _renderDay = renderDay;
renderDay = function(scrollNow){
  _renderDay(scrollNow);
  const iso = DATA.weeks[dayCursor.w - 1].days[dayCursor.d].iso;
  document.querySelectorAll("#v-day .dv-ev").forEach(b => {
    const s = (b.querySelector(".ev-t") || {}).textContent || "", title = (b.querySelector("b") || {}).textContent || "";
    if (LOG.s[`${iso}|${s.slice(0, 5)}|${title}`]) b.classList.add("done");
  });
};
openSheet = function(e){ openLogSheet(e, DATA.weeks[dayCursor.w - 1].days[dayCursor.d].iso); };
function refresh(){
  const cur = store.get("tab", "today");
  if (cur === "day") renderDay(false); else { const t = TABS.find(x => x[0] === cur); if (t) t[1](); }
}

/* ---------- sheets ---------- */
function sheet(html, cls){
  let s = document.getElementById("dv-sheet");
  if (!s) { s = document.createElement("div"); s.id = "dv-sheet"; document.body.appendChild(s); }
  s.innerHTML = `<div class="sh-back"></div><div class="sh-card ${cls || ""}" role="dialog" aria-modal="true" aria-labelledby="sh-title">${html}</div>`;
  s.hidden = false;
  const close = () => { s.hidden = true; s.innerHTML = ""; sheetCtx = null; document.removeEventListener("keydown", onKey); };
  const onKey = ev => { if (ev.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  s.querySelector(".sh-back").onclick = close;
  const x = s.querySelector("[data-close]"); if (x) { x.onclick = close; x.focus(); }
  return close;
}
const rpeHelp = `<p class="note">1-3 easy · 4-6 steady · 7-8 hard · 9-10 flat out. Rate the whole session about 30 min after.</p>`;
function openLogSheet(e, iso){
  const key = sessKey(iso, e), L = LOG.s[key], can = TRAIN_KINDS.has(e.k);
  sheetCtx = {mode: "log", iso, e, key};
  const close = sheet(`<div class="sh-head"><div><span class="ev-t">${fmt(iso)} · ${e.s}–${e.e}</span><h3 id="sh-title">${esc(e.title)}</h3></div>
    <button class="nav-week" data-close aria-label="Close">✕</button></div>${e.detail ? `<p>${esc(e.detail)}</p>` : ""}
    ${can ? `<form data-form="log" class="logf"><h4>${L ? "Logged" : "Log this session"}</h4>
      <label>Session RPE</label>${segBtns("rpe", 10, L ? L.rpe : "")}${rpeHelp}
      <div class="inputs"><div><label>Minutes</label><input name="min" type="number" inputmode="numeric" min="1" max="400" value="${L ? L.min : evMins(e) || ""}"></div></div>
      <label>Notes, weights lifted, how it felt</label><textarea name="note" rows="3">${L ? esc(L.note || "") : ""}</textarea>
      <div class="lg-act"><button class="btn pri" type="submit">${L ? "Update" : "Save as done"}</button>${L ? `<button class="btn ghost" type="button" data-act="log-del">Remove log</button>` : ""}</div></form>` : ""}`,
    `k-${e.k}`);
  sheetCtx.close = close;
}
const PRESETS = [["GAA training", "gaa", 90], ["GAA match", "gaa", 70], ["Gym", "gym", 60], ["Run", "aero", 40], ["Bike", "aero", 45], ["Other", "easy", 30]];
function openAddSheet(iso, key){
  const L = key ? LOG.s[key] : null, now = new Date();
  sheetCtx = {mode: "add", key};
  const close = sheet(`<div class="sh-head"><div><span class="ev-t">Not in the plan</span><h3 id="sh-title">${L ? "Edit session" : "Add a session"}</h3></div>
    <button class="nav-week" data-close aria-label="Close">✕</button></div>
    <form data-form="add" class="logf">
      <label>Type</label><div class="seg seg-wrap" data-name="preset">${PRESETS.map(([n], i) =>
        `<button type="button" data-seg="${i}" aria-pressed="${L ? L.title === n : i === 0}">${n}</button>`).join("")}</div>
      <input type="hidden" name="preset" value="${L ? Math.max(0, PRESETS.findIndex(p => p[0] === L.title)) : 0}">
      <div class="inputs"><div><label>Name</label><input name="title" class="in-w" value="${esc(L ? L.title : PRESETS[0][0])}"></div>
        <div><label>Date</label><input name="iso" type="date" value="${L ? L.iso : iso || todayIso()}"></div>
        <div><label>Start</label><input name="s" type="time" value="${L ? L.s : hhmm(now.getHours() * 60)}"></div>
        <div><label>Minutes</label><input name="min" type="number" inputmode="numeric" min="1" max="400" value="${L ? L.min : 90}"></div></div>
      <label>Session RPE</label>${segBtns("rpe", 10, L ? L.rpe : "")}${rpeHelp}
      <label>Notes</label><textarea name="note" rows="2">${L ? esc(L.note || "") : ""}</textarea>
      <div class="lg-act"><button class="btn pri" type="submit">Save</button>${L ? `<button class="btn ghost" type="button" data-act="log-del">Delete</button>` : ""}</div></form>`, "k-gaa");
  sheetCtx.close = close;
}

/* ---------- export / import ---------- */
function toast(msg){
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2600);
}
async function shareOrDownload(name, text, type){
  const blob = new Blob([text], {type});
  const mobile = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  try {
    const file = new File([blob], name, {type});
    if (mobile && navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return true; }
  } catch(e){ if (e && e.name === "AbortError") return false; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return true;
}
const SETTINGS = ["orm_tb", "orm_fs", "orm_bp", "km_v2", "hr"];
async function exportJSON(){
  const settings = {}; SETTINGS.forEach(k => { const v = store.get(k, null); if (v !== null) settings[k] = v; });
  const ok = await shareOrDownload(`offseason-backup-${todayIso()}.json`, JSON.stringify({app: "offseason", v: 1, exported: new Date().toISOString(), log: LOG, settings}, null, 1), "application/json");
  if (ok) { LOG.meta.lastExport = Date.now(); saveLog(); refresh(); toast("Backup saved"); }
}
const csvCell = v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function exportCSV(which){
  let rows;
  if (which === "s") rows = [["date", "start", "session", "kind", "minutes", "rpe", "load", "extra", "notes"]].concat(
    Object.values(LOG.s).sort((a, b) => (a.iso + a.s).localeCompare(b.iso + b.s)).map(r => [r.iso, r.s, r.title, r.k, r.min, r.rpe, r.min * r.rpe, r.extra ? "yes" : "", r.note || ""]));
  else rows = [["date", "readiness", "sleep_h", "sleep_quality", "energy", "soreness", "mood", "stress", "resting_hr", "hrv_ms", "weight_kg"]].concat(
    Object.keys(LOG.w).sort().map(d => { const w = LOG.w[d]; return [d, readiness(w), w.sleep, w.sq, w.en, w.so, w.mo, w.st, w.rhr, w.hrv, w.wt]; }));
  shareOrDownload(`offseason-${which === "s" ? "sessions" : "checkins"}-${todayIso()}.csv`, rows.map(r => r.map(csvCell).join(",")).join("\n"), "text/csv");
}
function importJSON(file){
  const rd = new FileReader();
  rd.onload = () => {
    let d; try { d = JSON.parse(rd.result); } catch(e){ toast("That file is not a backup"); return; }
    if (!d || d.app !== "offseason" || !d.log || !d.log.s || !d.log.w) { toast("That file is not an Off-Season backup"); return; }
    let n = 0;
    [["s"], ["w"], ["t"]].forEach(([k]) => Object.entries(d.log[k] || {}).forEach(([id, v]) => {
      const cur = LOG[k][id]; if (!cur || (v.at || 0) > (cur.at || 0)) { LOG[k][id] = v; n++; } }));
    if (d.log.meta && d.log.meta.since && (!LOG.meta.since || d.log.meta.since < LOG.meta.since)) LOG.meta.since = d.log.meta.since;
    Object.entries(d.settings || {}).forEach(([k, v]) => { if (SETTINGS.includes(k) && store.get(k, null) === null) store.set(k, v); });
    saveLog(); refresh(); toast(`Restored ${n} entries`);
  };
  rd.readAsText(file);
}

/* ---------- events ---------- */
const num = v => v === "" || v == null || isNaN(+v) ? undefined : +v;
document.addEventListener("click", ev => {
  const sb = ev.target.closest && ev.target.closest("[data-seg]");
  if (sb) {
    const seg = sb.parentElement, form = seg.closest("form");
    seg.querySelectorAll("[data-seg]").forEach(b => b.setAttribute("aria-pressed", b === sb ? "true" : "false"));
    if (form && form.elements[seg.dataset.name]) form.elements[seg.dataset.name].value = sb.dataset.seg;
    if (seg.dataset.name === "preset" && form) { const p = PRESETS[+sb.dataset.seg];
      form.elements.title.value = p[0]; if (!sheetCtx || !sheetCtx.key) form.elements.min.value = p[2]; }
    return;
  }
  const b = ev.target.closest && ev.target.closest("[data-act]");
  if (!b || b.tagName === "INPUT") return;
  const act = b.dataset.act;
  if (act === "ci-edit") { editingCI = true; refresh(); }
  else if (act === "ci-cancel") { editingCI = false; refresh(); }
  else if (act === "add") openAddSheet(b.dataset.iso);
  else if (act === "log") {
    const x = sessionsFor(b.dataset.iso).find(s => s.key === b.dataset.key); if (!x) return;
    if (x.extra) openAddSheet(b.dataset.iso, x.key); else openLogSheet(x.e, b.dataset.iso);
  }
  else if (act === "log-del" && sheetCtx) { delete LOG.s[sheetCtx.key]; saveLog(); sheetCtx.close(); refresh(); toast("Removed"); }
  else if (act === "export") exportJSON();
  else if (act === "csv-s") exportCSV("s");
  else if (act === "csv-w") exportCSV("w");
});
document.addEventListener("change", ev => {
  const i = ev.target; if (i.dataset && i.dataset.act === "import" && i.files && i.files[0]) { importJSON(i.files[0]); i.value = ""; }
});
document.addEventListener("submit", ev => {
  const f = ev.target, kind = f.dataset && f.dataset.form; if (!kind) return;
  ev.preventDefault();
  const v = Object.fromEntries(new FormData(f).entries());
  if (kind === "ci") {
    const w = {sleep: num(v.sleep), rhr: num(v.rhr), hrv: num(v.hrv), wt: num(v.wt), at: Date.now()};
    CI_FIELDS.forEach(([k]) => { w[k] = num(v[k]); });
    if (CI_FIELDS.every(([k]) => w[k] == null) && w.sleep == null) { toast("Fill in at least one line"); return; }
    LOG.w[todayIso()] = w; editingCI = false; saveLog(); refresh(); toast("Check-in saved");
    return;
  }
  const rpe = num(v.rpe), min = num(v.min);
  if (!rpe) { toast("Pick a session RPE"); return; }
  if (!min) { toast("Add the minutes"); return; }
  if (kind === "log" && sheetCtx) {
    const {iso, e, key} = sheetCtx;
    LOG.s[key] = {iso, s: e.s, title: e.title, k: e.k, min, rpe, note: v.note || "", at: Date.now()};
    if (!LOG.meta.since || iso < LOG.meta.since) LOG.meta.since = iso;
  } else if (kind === "add" && sheetCtx) {
    if (!v.iso || !/^\d{2}:\d{2}$/.test(v.s || "")) { toast("Add a date and start time"); return; }
    if (sheetCtx.key) delete LOG.s[sheetCtx.key];
    const p = PRESETS[+v.preset] || PRESETS[0];
    LOG.s[`${v.iso}|x${Date.now()}`] = {iso: v.iso, s: v.s, title: (v.title || p[0]).trim(), k: p[1], min, rpe, note: v.note || "", extra: true, at: Date.now()};
    if (!LOG.meta.since || v.iso < LOG.meta.since) LOG.meta.since = v.iso;
  }
  saveLog(); sheetCtx.close(); refresh(); toast("Logged");
});

/* ---------- start ---------- */
/* Starts after every script has loaded, so later files (study.js) can add their tabs and wrappers first. */
document.addEventListener("DOMContentLoaded", () => {
  TABS = TABS.map(([n, f]) => n === "today" ? [n, () => renderToday()] : [n, f]);
  const after = Math.max(TABS.findIndex(t => t[0] === "study"), TABS.findIndex(t => t[0] === "week"));
  TABS.splice(after + 1, 0, ["stats", renderStats]);
  TABS.forEach(([n]) => { document.getElementById("t-" + n).onclick = () => show(n); });
  document.getElementById("range").textContent = `${longDate(DATA.weeks[0].from)} – ${longDate(DATA.weeks[NWEEKS - 1].to)}`;
  const h = location.hash.slice(1);
  show(TABS.some(t => t[0] === h) ? h : store.get("tab", "today"));
});
