const START = new Date(DATA.weeks[0].from + "T00:00:00");
const NWEEKS = DATA.weeks.length;
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
};
const esc = s => String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const RM_PCT = {1: 100, 2: 95, 3: 93, 4: 90, 5: 87, 6: 85, 7: 83, 8: 80, 9: 77, 10: 75};
const orm = k => { const v = +store.get("orm_" + k, ORM_DEF[k]); return v >= 20 && v <= 400 ? v : ORM_DEF[k]; };
const r25 = x => Math.round(x / 2.5) * 2.5;
function fillLoads(s, short){
  return String(s).replace(/\{(tb|fs|bp)\|(\d+)(?:-(\d+))?\}/g, (m, k, a, b) => {
    const lo = r25(orm(k) * a / 100), hi = b ? r25(orm(k) * b / 100) : lo;
    const kg = hi !== lo ? `${lo}-${hi} kg` : `${lo} kg`;
    return short ? kg : `${kg} (${a}${b ? "-" + b : ""}%)`;
  });
}

const fmt = iso => { const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", {weekday:"short", day:"numeric", month:"short"}); };

function todayIndex(){
  const now = new Date(); const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.floor((t - START) / 86400000);
  if (diff < 0) return {w:1, d:0, state:"before"};
  if (diff > NWEEKS * 7 - 1) return {w:NWEEKS, d:6, state:"after"};
  return {w: Math.floor(diff/7)+1, d: diff%7, state:"in"};
}
const tkey = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s); return m ? (+m[1])*60 + (+m[2]) : 9999; };
function uniRow(iso){
  const items = UNI[iso]; if (!items) return "";
  const lines = items.map(u => u.k === "note"
    ? `<p class="unote">${esc(u.x)}</p>`
    : `<div class="ui u-${u.k}">${u.t ? `<span class="ut">${esc(u.t)}</span>` : ""}${u.m ? `<b>${esc(u.m)}</b> ` : ""}${esc(u.x)}</div>`).join("");
  return `<div class="row unirow"><dt>Uni</dt><dd>${lines}</dd></div>`;
}
function studyBlocks(day, week){
  if (week.w < STUDY_FROM || week.w > STUDY_TO) return null;
  const wd = (new Date(day.iso + "T00:00:00").getDay() + 6) % 7;
  return STUDY_OVERRIDE[day.iso] || STUDY_FOR(week.w)[wd];
}
function studyRow(day, week){
  const blocks = studyBlocks(day, week), focus = FOCUS[week.w] || {};
  const all = focus.All ? `<p class="sf"><b>This week:</b> ${esc(focus.All)}</p>` : "";
  if (!blocks) return (day.s && day.s !== "-") || all
    ? `<div class="row"><dt>Study</dt><dd>${day.s && day.s !== "-" ? esc(day.s) : ""}${all}</dd></div>` : "";
  if (!blocks.length) return `<div class="row"><dt>Study</dt><dd>None today. In a deadline week only: 20:00–21:00.</dd></div>`;
  let mins = 0;
  const lines = blocks.map(([a, b, lane, txt]) => { mins += tkey(b) - tkey(a);
    const t = focus[lane] && !STUDY_OVERRIDE[day.iso] ? "" : txt;
    return `<div class="sb"><span class="ut">${a}–${b}</span><b>${esc(LANE_NAME[lane])}</b>${t ? " · " + esc(t) : ""}</div>`; }).join("");
  const lanes = [...new Set(blocks.map(b => b[2]))].filter(l => focus[l]);
  const fl = lanes.map(l => `<p class="sf"><b>${esc(LANE_NAME[l])} this week:</b> ${esc(focus[l])}</p>`).join("");
  return `<div class="row"><dt>Study · ${+(mins / 60).toFixed(2)} h</dt><dd>${lines}${fl}</dd></div>`;
}
function dayCard(day, week, isToday){
  const uni = UNI[day.iso] || [];
  const sb = studyBlocks(day, week);
  const base = sb ? day.t.filter(x => !/\bstudy\b/i.test(x)) : day.t;
  const chips = base.map(x => ({s:x, c:""})).concat((sb || []).map(([a]) => ({s: a + " study", c: "st"}))).concat(uni.filter(u => u.c).map(u =>
    ({s:(u.t ? u.t.slice(0,5) + " " : "") + u.c, c: u.k === "class" ? "u" : "due"})));
  if (chips.every(c => tkey(c.s) < 9999)) chips.sort((a,b) => tkey(a.s) - tkey(b.s));
  const times = chips.map(x => `<span${x.c ? ` class="${x.c}"` : ""}>${esc(x.s)}</span>`).join("");
  const rows = uniRow(day.iso) + [["Running", day.r], ["Gym", day.g], ["Isometrics", day.i], ["Recovery", day.x]]
    .filter(([,v]) => v && v !== "-")
    .map(([k,v]) => `<div class="row"><dt>${k}</dt><dd>${esc(fillLoads(v))}</dd></div>`).join("") + studyRow(day, week);
  const due = uni.some(u => u.k === "due" || u.k === "assess");
  return `<article class="card${isToday ? " today" : ""}">
    <div class="eyebrow">Week ${week.w} · ${esc(week.p)}${week.tag ? " · " + esc(week.tag) : ""}</div>
    <div class="dayhead"><h3>${fmt(day.iso)}</h3><span class="pill p-${day.f}">${day.f}</span>${due ? `<span class="pill p-DUE">Uni due</span>` : ""}<button class="dv-open" data-w="${week.w}" data-d="${week.days.indexOf(day)}">Day view</button></div>
    <div class="times">${times}</div><dl>${rows}</dl></article>`;
}
function dueSoon(n){
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return DUE.map(d => Object.assign({}, d, {days: Math.round((new Date(d.d + "T00:00:00") - t0) / 86400000)}))
    .filter(d => d.days >= 0).slice(0, n);
}
const when = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
function dueCard(n){
  const list = dueSoon(n); if (!list.length) return "";
  return `<h2>Uni deadlines</h2><div class="card duecard">${list.map(d =>
    `<div class="drow${d.days <= 7 && d.k !== "target" ? " soon" : ""}"><span class="dd">${d.lab ? esc(d.lab) : fmt(d.d)}${d.t ? " · " + esc(d.t) : ""}</span>
     <span class="dx"><b>${esc(d.m)}</b> ${esc(d.x)}</span><span class="dn">${d.lab ? "date TBC" : when(d.days)}</span></div>`).join("")}</div>`;
}
function weekUni(week){
  const due = DUE.filter(d => d.d >= week.from && d.d <= week.to), note = WEEKNOTE[week.w];
  if (!due.length && !note) return "";
  return `<div class="card unicard"><div class="eyebrow">Uni this week</div>${note ? `<p>${esc(note)}</p>` : ""}
    ${due.map(d => `<div class="ui u-${d.k}"><span class="ut">${fmt(d.d)}${d.t ? " " + esc(d.t) : ""}</span><b>${esc(d.m)}</b> ${esc(d.x)}</div>`).join("")}</div>`;
}
function renderToday(){
  const {w, d, state} = todayIndex();
  const week = DATA.weeks[w-1], day = week.days[d];
  const next = d < 6 ? week.days[d+1] : (DATA.weeks[w] ? DATA.weeks[w].days[0] : null);
  const lead = state === "before" ? `<p class='note'>The block starts on ${fmt(DATA.weeks[0].from)}. This is day one.</p>`
    : state === "after" ? "<p class='note'>The block is finished. This is the last day of it.</p>" : "";
  document.getElementById("v-today").innerHTML =
    `${dueCard(3)}<h2>Today</h2>${lead}${dayCard(day, week, state === "in")}
     ${next ? `<h2>Tomorrow</h2>${dayCard(next, d < 6 ? week : DATA.weeks[w], false)}` : ""}`;
}
let weekCursor = todayIndex().w;
function renderWeek(){
  const week = DATA.weeks[weekCursor-1];
  const today = todayIndex();
  document.getElementById("v-week").innerHTML =
    `<div class="weeknav">
       <button class="nav-week" id="prev" ${weekCursor === 1 ? "disabled" : ""}>&larr;</button>
       <span class="wlabel">Week ${week.w}</span>
       <span class="eyebrow">${fmt(week.from)} – ${fmt(week.to)} · ${esc(week.p)}</span>
       ${week.tag ? `<span class="tag">${esc(week.tag)}</span>` : ""}
       <button class="nav-week" id="next" ${weekCursor === NWEEKS ? "disabled" : ""}>&rarr;</button>
     </div>
     ${weekUni(week)}
     ${week.days.map((dy,i) => dayCard(dy, week, today.state === "in" && today.w === week.w && today.d === i)).join("")}`;
  document.getElementById("prev").onclick = () => { weekCursor--; renderWeek(); };
  document.getElementById("next").onclick = () => { weekCursor++; renderWeek(); };
}
function renderLoads(){
  const L = [["tb", "Trap-bar deadlift"], ["fs", "Front squat"], ["bp", "Bench press"]];
  const body = () => DATA.loads.map(l => `<tr><td class="num">${l.w}</td><td class="num">${esc(fillLoads(l.fs, true))}</td>
    <td class="num">${esc(fillLoads(l.tb, true))}</td><td class="num">${esc(fillLoads(l.bp, true))}</td></tr>`).join("");
  document.getElementById("v-loads").innerHTML = `<h2>Your 1RMs</h2>
    <div class="inputs">${L.map(([k, n]) => `<div><label for="orm-${k}">${n} 1RM (kg)</label><input id="orm-${k}" type="number" step="2.5" min="20" max="400" value="${orm(k)}"></div>`).join("")}</div>
    <p class="note">From week 10 every lift is a percentage of these, rounded to 2.5 kg, so changing one updates the whole block, the Today view and the Day view. The starting values are estimated from your September 3RMs (a 3RM is about 93% of a 1RM). Adjust them from training: if RPE 7 sets move fast, add 2.5-5 kg; if they grind, take it off. RPE and bar speed always overrule the percentages.</p>
    <h2>Estimate a 1RM from a set</h2>
    <div class="inputs">
      <div><label for="est-kg">Weight (kg)</label><input id="est-kg" type="number" step="2.5" min="0"></div>
      <div><label for="est-reps">Reps, close to failure</label><input id="est-reps" type="number" min="1" max="10" value="3"></div>
      <div><label for="est-out">Estimated 1RM</label><input id="est-out" readonly value="-"></div>
    </div>
    <div class="estbtns">${L.map(([k, n]) => `<button class="nav-week" data-orm="${k}">Use for ${n.toLowerCase()}</button>`).join("")}</div>
    <p class="note">Only sets within 1-2 reps of failure give a fair estimate. Your RPE 7-8 working sets will underestimate it.</p>
    <h2>Main lifts by week</h2>
    <div class="scroll"><table><thead><tr><th>Wk</th><th>Front squat (Fri)</th><th>Trap bar (Wed)</th><th>Bench (Thu)</th></tr></thead>
    <tbody id="loadbody">${body()}</tbody></table></div>
    ${LOADS_HTML}`;
  const refresh = () => { document.getElementById("loadbody").innerHTML = body(); };
  L.forEach(([k]) => { const el = document.getElementById("orm-" + k);
    el.oninput = () => { const v = +el.value; if (v >= 20 && v <= 400) { store.set("orm_" + k, v); refresh(); } }; });
  const kg = document.getElementById("est-kg"), reps = document.getElementById("est-reps"), out = document.getElementById("est-out");
  const est = () => { const w = +kg.value, r = Math.round(+reps.value); return w > 0 && RM_PCT[r] ? r25(w * 100 / RM_PCT[r]) : null; };
  const upd = () => { const e = est(); out.value = e ? e + " kg" : "-"; };
  kg.oninput = upd; reps.oninput = upd;
  document.querySelectorAll("#v-loads [data-orm]").forEach(b => { b.onclick = () => { const e = est(); if (!e) return;
    const k = b.dataset.orm; store.set("orm_" + k, e); document.getElementById("orm-" + k).value = e; refresh(); }; });
}
const mmss = s => `${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,"0")}`;
function paceRows(km){
  return ZONES.map(([n, m, use]) => { const s = km * m;
    return `<tr><td>${n}</td><td class="num">${mmss(s)}</td><td class="num">${Math.round(s*0.4)}s</td>
      <td class="num">${Math.round(s*0.8)}s</td><td class="num">${Math.round(s)}s</td><td>${use}</td></tr>`; }).join("");
}
function renderPaces(){
  const km = +store.get("km_v2", 185), hr = +store.get("hr", 195);
  document.getElementById("v-paces").innerHTML = `<h2>Paces from your 1 km</h2>
    <div class="inputs">
      <div><label for="in-km">1 km time (seconds)</label><input id="in-km" type="number" value="${km}" min="120" max="400"></div>
      <div><label for="in-hr">Max heart rate</label><input id="in-hr" type="number" value="${hr}" min="150" max="230"></div>
      <div><label>Zone 2 ceiling</label><input id="out-hr" value="${Math.round(hr*0.72)} bpm" readonly></div>
    </div>
    <div class="scroll"><table><thead><tr><th>Zone</th><th>per km</th><th>400 m</th><th>800 m</th><th>1000 m</th><th>Used in</th></tr></thead>
    <tbody id="pacebody">${paceRows(km)}</tbody></table></div>
    <p class="note">Easy running is held by heart rate, below about 72% of your max, at a pace that lets you speak in full sentences.
    The easy figure above is what to expect, not a target. Hard runs are held on pace, all set from your 3:05 1 km; change the 1 km box after your next time trial and the table follows. Monday's threshold work is on the bike and goes by RPE, so it has no pace.</p>
    <h2>Phases</h2><div class="card"><dl class="ph">${DATA.phases.map(p =>
      `<dt>W${p.w}</dt><dd><b>${esc(p.n)}</b>${esc(p.d)}</dd>`).join("")}</dl></div>`;
  const kmEl = document.getElementById("in-km"), hrEl = document.getElementById("in-hr");
  kmEl.oninput = () => { const v = +kmEl.value; if (v > 120 && v < 400) {
    document.getElementById("pacebody").innerHTML = paceRows(v); store.set("km_v2", v); } };
  hrEl.oninput = () => { const v = +hrEl.value; if (v > 150 && v < 230) {
    document.getElementById("out-hr").value = Math.round(v*0.72) + " bpm"; store.set("hr", v); } };
}
function renderPlan(){
  document.getElementById("v-plan").innerHTML = `${PLAN_HTML}
    <h2>Every week</h2><div class="mini">${DATA.weeks.map(w =>
      `<article class="card"><h4>Week ${w.w} · ${esc(w.p)}${w.tag ? " · " + esc(w.tag) : ""}</h4>
       <p class="sub">${fmt(w.from)} – ${fmt(w.to)}</p>
       ${(w.sum || []).map(([d, x]) => `<p><b>${d}</b> ${esc(x)}</p>`).join("")}
       ${DUE.filter(d => d.d >= w.from && d.d <= w.to).map(d => `<p class="uni"><b>Uni</b> ${fmt(d.d)}: ${esc(d.m)} ${esc(d.x)}</p>`).join("")}</article>`).join("")}</div>`;
}
/* ---------- Day view: hourly timeline ---------- */
const HOUR_PX = 56, GUTTER = 46;
const hhmm = n => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
function trainKind(l){
  if (/easy bike/i.test(l)) return "aero";
  if (/sauna|mobility/i.test(l)) return "rec";
  if (/GAA/i.test(l)) return "gaa";
  if (/SPEED|TEST|technical/i.test(l)) return "speed";
  if (/aerobic|run/i.test(l)) return "aero";
  if (/gym|upper|lower/i.test(l)) return "gym";
  return "easy";
}
function trainMins(time, l, day){
  if (/run/i.test(l)) { const m = new RegExp(time + " easy run (\\d+)(?:-(\\d+))? min").exec(day.r); return m ? +(m[2] || m[1]) : 45; }
  if (/GAA/i.test(l)) return 90;
  { const eb = new RegExp(time + " easy bike (\\d+) min").exec(day.r || ""); if (eb) return +eb[1]; }
  if (/bike/i.test(l)) return 50;
  if (/sauna/i.test(l)) return 25;
  if (/top-up/i.test(l)) return 15;
  if (/mobility/i.test(l)) return 10;
  if (/intervals/i.test(l)) return 40;
  if (/gym|upper|lower/i.test(l)) { const g = new RegExp(time + ", (\\d+) min").exec(day.g || ""); if (g) return +g[1]; }
  if (/gym \+ bike/i.test(l)) return 105;
  if (/lower gym/i.test(l)) return 60;
  if (/upper/i.test(l)) return 40;
  if (/holds/i.test(l)) return /Nordic/i.test(l) ? 35 : 25;
  if (/technical/i.test(l)) return 50;
  if (/SQUAD TEST/i.test(l)) return 150;
  if (/aerobic/i.test(l)) return 65;
  if (/SPEED/i.test(l)) return tkey(time) < 17 * 60 ? 60 : 70;
  return 45;
}
function trainDetail(l, day){
  if (/GAA/i.test(l)) return "GAA squad training. Log session RPE × duration afterwards.";
  if (/sauna|mobility/i.test(l)) return day.x || "";
  if (/holds/i.test(l)) return day.i;
  if (/gym|upper|SQUAD TEST/i.test(l)) return day.g;
  return day.r;
}
function dayEvents(day, week){
  const wd = (new Date(day.iso + "T00:00:00").getDay() + 6) % 7;
  const ev = [], marks = [], allday = [];
  const add = (s, e, k, title, detail) => ev.push({a: tkey(s), b: tkey(e), s, e, k, title, detail: detail && detail !== "-" ? fillLoads(detail) : ""});
  if (wd >= 5) add("08:00", "17:00", "work", "Lab shift", "");
  if (wd === 0 && VOL_WEEK(week.w)) add("09:30", "12:00", "vol", "Volunteering", "");
  day.t.forEach(x => {
    const m = /^(\d{1,2}:\d{2})\s+(.+)$/.exec(x);
    if (!m || /\bstudy\b|volunteering/i.test(m[2])) return;
    add(m[1], hhmm(tkey(m[1]) + trainMins(m[1], m[2], day)), trainKind(m[2]), m[2][0].toUpperCase() + m[2].slice(1), trainDetail(m[2], day));
  });
  const sb = studyBlocks(day, week), focus = FOCUS[week.w] || {};
  if (sb) sb.forEach(([a, b, lane, txt]) => add(a, b, "st-" + lane, "Study · " + LANE_NAME[lane], focus[lane] || txt));
  else if (day.s && day.s !== "-") [...day.s.matchAll(/(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/g)]
    .forEach(m => add(m[1], m[2], "st-Light", "Study", focus.All || ""));
  (UNI[day.iso] || []).forEach(u => {
    if (u.k === "note" || u.k === "target") { allday.push({k: u.k, x: u.x}); return; }
    const r = /^(\d{1,2}:\d{2})(?:–(\d{1,2}:\d{2}))?/.exec(u.t || "");
    if (!r) return;
    if (!r[2]) { marks.push({a: tkey(r[1]), s: r[1], title: `${u.m} due`}); allday.push({k: "due", x: `${r[1]} · ${u.m} due: ${u.x}`}); return; }
    add(r[1], r[2], u.k === "class" ? "uni" : "assess", `${u.m} · ${u.x}`, u.k === "class" ? "" : u.x);
  });
  if (week.w >= 9) { marks.push({a: tkey("06:45"), s: "06:45", title: "Wake"}); marks.push({a: tkey("22:15"), s: "22:15", title: "Lights out"}); }
  return {ev, marks, allday};
}
function layoutDay(evs){
  const list = evs.slice().sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a)), out = [];
  let cluster = [], end = -1;
  const flush = () => { const cols = [];
    cluster.forEach(e => { let c = 0; while (cols[c] !== undefined && cols[c] > e.a) c++; cols[c] = e.b; e.col = c; });
    cluster.forEach(e => e.ncol = cols.length); out.push(...cluster); cluster = []; };
  list.forEach(e => { if (cluster.length && e.a >= end) { flush(); end = -1; } cluster.push(e); end = Math.max(end, e.b); });
  if (cluster.length) flush();
  return out;
}
let dayCursor = null;
const LAST_DAY = () => DATA.weeks.length * 7 - 1;
function shiftDay(c, n){ const i = Math.max(0, Math.min(LAST_DAY(), (c.w - 1) * 7 + c.d + n)); return {w: Math.floor(i / 7) + 1, d: i % 7}; }
function openSheet(e){
  let s = document.getElementById("dv-sheet");
  if (!s) { s = document.createElement("div"); s.id = "dv-sheet"; document.body.appendChild(s); }
  s.innerHTML = `<div class="sh-back"></div><div class="sh-card k-${e.k}" role="dialog" aria-modal="true" aria-labelledby="sh-title">
    <div class="sh-head"><div><span class="ev-t">${e.s}–${e.e}</span><h3 id="sh-title">${esc(e.title)}</h3></div>
    <button class="nav-week" id="sh-x" aria-label="Close">✕</button></div>${e.detail ? `<p>${esc(e.detail)}</p>` : ""}</div>`;
  s.hidden = false;
  const close = () => { s.hidden = true; s.innerHTML = ""; document.removeEventListener("keydown", onKey); };
  const onKey = ev => { if (ev.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  s.querySelector(".sh-back").onclick = close; s.querySelector("#sh-x").onclick = close;
  s.querySelector("#sh-x").focus();
}
function renderDay(scrollNow){
  if (!dayCursor) { const t = todayIndex(); dayCursor = {w: t.w, d: t.d}; }
  const week = DATA.weeks[dayCursor.w - 1], day = week.days[dayCursor.d];
  const {ev, marks, allday} = dayEvents(day, week);
  const pts = ev.flatMap(e => [e.a, e.b]).concat(marks.map(m => m.a));
  const startH = Math.min(7, Math.floor(Math.min(...pts, 7 * 60) / 60));
  const endH = Math.max(23, Math.ceil(Math.max(...pts, 23 * 60) / 60));
  const y = n => (n - startH * 60) / 60 * HOUR_PX;
  const placed = layoutDay(ev);
  const t = todayIndex(), isToday = t.state === "in" && t.w === dayCursor.w && t.d === dayCursor.d;
  let hours = "";
  for (let hr = startH; hr < endH; hr++) hours += `<div class="dv-h" style="top:${y(hr * 60)}px"><span>${String(hr).padStart(2, "0")}:00</span></div>`;
  const blocks = placed.map((e, i) => { const ht = Math.max(20, y(e.b) - y(e.a) - 2);
    return `<button class="dv-ev k-${e.k}${ht < 34 ? " short" : ""}" data-i="${i}" style="top:${y(e.a) + 1}px;height:${ht}px;` +
      `left:calc(${GUTTER}px + (100% - ${GUTTER + 4}px) * ${e.col} / ${e.ncol});width:calc((100% - ${GUTTER + 4}px) / ${e.ncol} - 3px)">` +
      `<span class="ev-t">${e.s}–${e.e}</span><b>${esc(e.title)}</b>${ht >= 60 && e.detail ? `<span class="ev-d">${esc(e.detail)}</span>` : ""}</button>`; }).join("");
  const markers = marks.map(m => `<div class="dv-mark" style="top:${y(m.a)}px"><span>${m.s} ${esc(m.title)}</span></div>`).join("");
  let now = "";
  if (isToday) { const d = new Date(), n = d.getHours() * 60 + d.getMinutes();
    if (n >= startH * 60 && n <= endH * 60) now = `<div class="dv-now" id="dv-now" style="top:${y(n)}px"></div>`; }
  const i0 = (dayCursor.w - 1) * 7 + dayCursor.d;
  const key = [["speed", "Speed / GAA"], ["aero", "Running"], ["gym", "Gym"], ["easy", "Holds"], ["uni", "Class / meeting"],
    ["st-Project", "Project"], ["st-Next", "Next deadline"], ["st-FSC", "FSC"], ["st-ESI", "ESI"], ["st-Exam", "BIO3301 exam"], ["st-Light", "Light study"], ["work", "Work"], ["rec", "Sauna / mobility"]]
    .map(([k, l]) => `<span class="k-${k}"><i></i>${l}</span>`).join("");
  document.getElementById("v-day").innerHTML = `
    <div class="dv-nav">
      <button class="nav-week" id="dprev" aria-label="Previous day" ${i0 === 0 ? "disabled" : ""}>&larr;</button>
      <div class="dv-date"><b>${fmt(day.iso)}</b><span class="eyebrow">Week ${week.w} · ${esc(week.p)}${week.tag ? " · " + esc(week.tag) : ""}</span></div>
      <button class="nav-week" id="dnext" aria-label="Next day" ${i0 === LAST_DAY() ? "disabled" : ""}>&rarr;</button>
      <button class="nav-week" id="dtoday" ${isToday ? "disabled" : ""}>Today</button>
    </div>
    ${allday.length ? `<div class="dv-allday">${allday.map(a => `<div class="dv-ad ad-${a.k}">${esc(a.x)}</div>`).join("")}</div>` : ""}
    <div class="dv-grid" style="height:${y(endH * 60)}px">${hours}${blocks}${markers}${now}</div>
    <div class="dv-key">${key}</div>
    <p class="note">Tap a block for the full session. Swipe the timeline left or right to change day.</p>`;
  const go = c => { dayCursor = c; renderDay(false); };
  document.getElementById("dprev").onclick = () => go(shiftDay(dayCursor, -1));
  document.getElementById("dnext").onclick = () => go(shiftDay(dayCursor, 1));
  document.getElementById("dtoday").onclick = () => { const tt = todayIndex(); dayCursor = {w: tt.w, d: tt.d}; renderDay(true); };
  document.querySelectorAll("#v-day .dv-ev").forEach(b => { b.onclick = () => openSheet(placed[+b.dataset.i]); });
  const g = document.querySelector("#v-day .dv-grid"); let sx = 0, sy = 0;
  g.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, {passive: true});
  g.addEventListener("touchend", e => { const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) go(shiftDay(dayCursor, dx < 0 ? 1 : -1)); }, {passive: true});
  if (scrollNow && isToday) { const el = document.getElementById("dv-now"); if (el) el.scrollIntoView({block: "center"}); }
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest(".dv-open");
  if (!b) return;
  dayCursor = {w: +b.dataset.w, d: +b.dataset.d};
  window.scrollTo(0, 0); show("day");
});
let TABS = [["today", renderToday], ["day", () => renderDay(true)], ["week", renderWeek], ["loads", renderLoads], ["paces", renderPaces], ["plan", renderPlan]];
function show(name){
  TABS.forEach(([n, fn]) => {
    const on = n === name;
    document.getElementById("t-" + n).setAttribute("aria-selected", on ? "true" : "false");
    document.getElementById("v-" + n).hidden = !on;
    if (on) fn();
  });
  store.set("tab", name);
  if (location.hash.slice(1) !== name) history.replaceState(null, "", "#" + name);
}
