/* Study tab: every uni and study task for the week, day by day, with tick-offs and hours.
   Ticks are stored with the training log (LOG.t), so they go into the same backup. */
LOG.t = LOG.t || {};
const LANE_KIND = lane => "st-" + (LANE_NAME[lane] ? lane : "Light");
const TARGETS = typeof STUDY_TARGETS !== "undefined" ? STUDY_TARGETS : [];
let studyCursor = null;
TABS.splice(TABS.findIndex(t => t[0] === "week") + 1, 0, ["study", () => renderStudy()]);

function studyItems(iso){
  const x = DAY_INDEX[iso]; if (!x) return [];
  const {week, day} = x, focus = FOCUS[week.w] || {}, items = [];
  const sb = studyBlocks(day, week);
  if (sb) sb.forEach(([a, b, lane, txt]) => items.push({type: "study", s: a, e: b, lane, title: LANE_NAME[lane] || lane,
    txt: STUDY_OVERRIDE[iso] ? txt : (focus[lane] || txt), mins: tkey(b) - tkey(a)}));
  else if (day.s && day.s !== "-") [...day.s.matchAll(/(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/g)]
    .forEach(m => items.push({type: "study", s: m[1], e: m[2], lane: "Light", title: "Study", txt: focus.All || "", mins: tkey(m[2]) - tkey(m[1])}));
  (UNI[iso] || []).forEach(u => {
    if (u.k === "note") return;
    const r = /^(\d{1,2}:\d{2})(?:–(\d{1,2}:\d{2}))?/.exec(u.t || "");
    items.push({type: u.k, s: r ? r[1] : "", e: r && r[2] ? r[2] : "", lane: u.m || "Uni", title: u.m || "Uni", txt: u.x || "", mins: 0});
  });
  items.forEach(it => { it.key = it.type === "study" ? `t|${iso}|${it.s}|${it.lane}` : `t|${iso}|${it.s}|${it.title}|${it.txt.slice(0, 30)}`; it.iso = iso; });
  return items.sort((a, b) => tkey(a.s || "23:59") - tkey(b.s || "23:59"));
}
const isDone = key => !!LOG.t[key];
function studyHours(isos, lane){
  let plan = 0, done = 0;
  isos.forEach(iso => studyItems(iso).forEach(it => { if (it.type !== "study" || (lane && it.lane !== lane)) return;
    plan += it.mins; if (isDone(it.key)) done += it.mins; }));
  return {plan: plan / 60, done: done / 60};
}
const h1 = n => (Math.round(n * 10) / 10).toString().replace(/\.0$/, "");
const typeLabel = t => ({study: "", class: "Class", due: "Due", assess: "Assessment", target: "Target"})[t] ?? "";

function itemRow(it){
  const kind = it.type === "study" ? LANE_KIND(it.lane) : it.type === "class" ? "uni" : "assess";
  const tm = it.s ? `${it.s}${it.e ? "–" + it.e : ""}` : "All day";
  return `<button class="chk k-${kind}${isDone(it.key) ? " on" : ""}" data-act="tick" data-key="${esc(it.key)}" aria-pressed="${isDone(it.key)}">
    <i class="box" aria-hidden="true"></i>
    <span class="chk-b"><span class="chk-t">${tm}${it.mins ? ` · ${h1(it.mins / 60)} h` : ""}${typeLabel(it.type) ? ` · ${typeLabel(it.type)}` : ""}</span>
    <b>${esc(it.title)}</b>${it.txt ? `<span class="chk-x">${esc(it.txt)}</span>` : ""}</span></button>`;
}
function studyTodayCard(iso){
  const items = studyItems(iso); if (!items.length) return "";
  const hrs = studyHours([iso]), n = items.filter(i => isDone(i.key)).length;
  return `<section class="card"><div class="c-h"><h3>Today's study</h3><span class="eyebrow">${n}/${items.length} done · ${h1(hrs.done)}/${h1(hrs.plan)} h</span></div>
    <div class="chks">${items.map(itemRow).join("")}</div></section>`;
}
function targetCard(t){
  const isos = Object.keys(DAY_INDEX).filter(d => d >= t.from && d <= t.to);
  const h = studyHours(isos, t.lane), pct = Math.min(100, h.done / t.hours * 100);
  return `<section class="card target"><div class="c-h"><h3>${esc(t.label)}</h3><span class="eyebrow">${fmt(t.from)} – ${fmt(t.to)}</span></div>
    <div class="kpis"><div><b class="big" style="color:var(--c-proj)">${h1(h.done)}</b><span>Hours done</span></div>
    <div><b class="big">${t.hours}</b><span>Target</span></div><div><b class="big">${h1(Math.max(0, t.hours - h.done))}</b><span>To go</span></div></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="note">${h1(h.plan)} h of ${esc(LANE_NAME[t.lane] || t.lane)} blocks are scheduled in this window. Tick a block when you have done it.</p></section>`;
}
function renderStudy(){
  if (!studyCursor) { const t = todayIndex(); studyCursor = t.state === "before" ? 1 : t.w; }
  const week = DATA.weeks[studyCursor - 1], isos = week.days.map(d => d.iso), today = todayIso();
  const focus = FOCUS[week.w] || {}, tot = studyHours(isos);
  const lanes = {};
  isos.forEach(iso => studyItems(iso).forEach(it => { if (it.type !== "study") return;
    const l = lanes[it.lane] || (lanes[it.lane] = {plan: 0, done: 0}); l.plan += it.mins; if (isDone(it.key)) l.done += it.mins; }));
  const laneRows = Object.entries(lanes).sort((a, b) => b[1].plan - a[1].plan).map(([l, v]) =>
    `<div class="ln k-${LANE_KIND(l)}"><span>${esc(LANE_NAME[l] || l)}</span><div class="bar"><i style="width:${v.plan ? v.done / v.plan * 100 : 0}%"></i></div>
     <b>${h1(v.done / 60)}/${h1(v.plan / 60)} h</b></div>`).join("");
  const goals = Object.entries(focus).map(([lane, txt]) => ({key: `g|${week.w}|${lane}`, lane, txt}));
  const due = DUE.filter(d => d.d >= week.from && d.d <= week.to);
  const targets = TARGETS.filter(t => t.from <= week.to && t.to >= week.from);
  const days = week.days.map(d => {
    const items = studyItems(d.iso), hrs = studyHours([d.iso]), n = items.filter(i => isDone(i.key)).length;
    return `<section class="card sday${d.iso === today ? " today" : ""}"><div class="c-h"><h3>${fmt(d.iso)}</h3>
      <span class="eyebrow">${items.length ? `${n}/${items.length} · ${h1(hrs.done)}/${h1(hrs.plan)} h` : "Free"}</span></div>
      ${items.length ? `<div class="chks">${items.map(itemRow).join("")}</div>` : `<p class="note">No study or uni today.</p>`}</section>`;
  }).join("");
  document.getElementById("v-study").innerHTML = `
    <div class="weeknav">
      <button class="nav-week" id="sprev" ${studyCursor === 1 ? "disabled" : ""}>&larr;</button>
      <span class="wlabel">Week ${week.w}</span><span class="eyebrow">${fmt(week.from)} – ${fmt(week.to)}</span>
      ${week.tag ? `<span class="tag">${esc(week.tag)}</span>` : ""}
      <button class="nav-week" id="snext" ${studyCursor === NWEEKS ? "disabled" : ""}>&rarr;</button>
      <button class="nav-week" id="snow">This week</button>
    </div>
    <div class="sgrid">
      <div class="s-side">
        <section class="card"><div class="c-h"><h3>This week</h3><span class="eyebrow">Study hours</span></div>
          <div class="kpis"><div><b class="big" style="color:var(--aero)">${h1(tot.done)}</b><span>Done</span></div>
          <div><b class="big">${h1(tot.plan)}</b><span>Planned</span></div>
          <div><b class="big">${tot.plan ? Math.round(tot.done / tot.plan * 100) : 0}%</b><span>Complete</span></div></div>
          ${laneRows || `<p class="note">No study blocks this week.</p>`}</section>
        ${targets.map(targetCard).join("")}
        ${goals.length ? `<section class="card"><div class="c-h"><h3>Goals for the week</h3></div><div class="chks">${goals.map(g =>
          `<button class="chk k-${g.lane === "All" ? "st-Light" : LANE_KIND(g.lane)}${isDone(g.key) ? " on" : ""}" data-act="tick" data-key="${esc(g.key)}" aria-pressed="${isDone(g.key)}">
           <i class="box" aria-hidden="true"></i><span class="chk-b"><span class="chk-t">${g.lane === "All" ? "Overall" : esc(LANE_NAME[g.lane] || g.lane)}</span><b>${esc(g.txt)}</b></span></button>`).join("")}</div></section>` : ""}
        ${due.length || WEEKNOTE[week.w] ? `<section class="card unicard"><div class="c-h"><h3>Deadlines</h3></div>
          ${due.map(d => `<div class="ui u-${d.k}"><span class="ut">${fmt(d.d)}${d.t ? " " + esc(d.t) : ""}</span><b>${esc(d.m)}</b> ${esc(d.x)}</div>`).join("") || `<p class="note">Nothing due this week.</p>`}
          ${WEEKNOTE[week.w] ? `<details><summary>Week note</summary><p class="note">${esc(WEEKNOTE[week.w])}</p></details>` : ""}</section>` : ""}
      </div>
      <div class="s-days">${days}</div>
    </div>`;
  document.getElementById("sprev").onclick = () => { studyCursor--; renderStudy(); };
  document.getElementById("snext").onclick = () => { studyCursor++; renderStudy(); };
  document.getElementById("snow").onclick = () => { studyCursor = null; renderStudy(); };
}

/* tick handler (runs before track.js's general click handler sees nothing to do) */
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-act=tick]"); if (!b) return;
  const k = b.dataset.key;
  if (LOG.t[k]) delete LOG.t[k]; else LOG.t[k] = {at: Date.now()};
  saveLog();
  if (sheetCtx && sheetCtx.mode === "study") { sheetCtx.close(); }
  refresh();
});

/* Today: add the study card under today's training */
const _renderTodayT = renderToday;
renderToday = function(){
  _renderTodayT();
  const mid = document.querySelector("#v-today .c-mid > .card");
  if (mid) mid.insertAdjacentHTML("afterend", studyTodayCard(todayIso()));
};
/* Day view: study blocks get a tick, and tapping one offers "mark done" */
const _renderDayS = renderDay;
renderDay = function(scrollNow){
  _renderDayS(scrollNow);
  const iso = DATA.weeks[dayCursor.w - 1].days[dayCursor.d].iso;
  const byStart = {}; studyItems(iso).forEach(it => { if (it.type === "study") byStart[it.s + "|" + it.lane] = it; });
  document.querySelectorAll("#v-day .dv-ev[class*='k-st-']").forEach(b => {
    const s = ((b.querySelector(".ev-t") || {}).textContent || "").slice(0, 5);
    const lane = ([...b.classList].find(c => c.startsWith("k-st-")) || "").slice(5);
    const it = byStart[s + "|" + lane]; if (it && isDone(it.key)) b.classList.add("done");
  });
};
const _openSheetS = openSheet;
openSheet = function(e){
  if (!/^st-/.test(e.k)) return _openSheetS(e);
  const iso = DATA.weeks[dayCursor.w - 1].days[dayCursor.d].iso;
  const it = studyItems(iso).find(x => x.type === "study" && x.s === e.s && LANE_KIND(x.lane) === e.k);
  sheetCtx = {mode: "study"};
  const close = sheet(`<div class="sh-head"><div><span class="ev-t">${fmt(iso)} · ${e.s}–${e.e}</span><h3 id="sh-title">${esc(e.title)}</h3></div>
    <button class="nav-week" data-close aria-label="Close">✕</button></div>${e.detail ? `<p>${esc(e.detail)}</p>` : ""}
    ${it ? `<div class="lg-act"><button class="btn ${isDone(it.key) ? "ghost" : "pri"}" data-act="tick" data-key="${esc(it.key)}">${isDone(it.key) ? "Mark not done" : "Mark done"}</button></div>` : ""}`, `k-${e.k}`);
  sheetCtx.close = close;
};
