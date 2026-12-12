// Everything — the screens and every interaction, ported from the CEO-tested
// prototype (docs/m2/masterlist-m2-prototype.html). All saving goes through
// store.js; backup.js handles Back up / Restore.
import {
  listTasks, listPast, listDay, addTask, markAllReviewed, moveToPast, putBack,
  moveToDay, moveDayToPast, moveDayToEverything, restoreDay, setFrog, takeOffFrog,
  getTask, restoreTask, DAY_LIMIT,
  getDayState, startOnIt, markDone, restoreDayState, tidyDay, timeSpent,
} from "./store.js";

const $ = (id) => document.getElementById(id);
const DAY = 864e5;
const SAVE_FAILED = "Could not save — your task is still in the box.";
const CHANGE_FAILED = "Could not save that change.";
const phone = $("screens");
const track = $("track");

// ---------- time helpers ----------
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
const ms = (iso) => Date.parse(iso);
function ago(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  const n = (v, u) => { v = Math.floor(v); return v + " " + u + (v === 1 ? "" : "s") + " ago"; };
  if (s < 60) return "Just now";
  if (s < 3600) return n(s / 60, "min").replace("mins", "min");
  if (s < 86400) return n(s / 3600, "hour");
  if (s < 7 * 86400) return n(s / 86400, "day");
  if (s < 30 * 86400) return n(s / (7 * 86400), "week");
  if (s < 365 * 86400) return n(s / (30 * 86400), "month");
  return n(s / (365 * 86400), "year");
}
function when(ts) {
  const d = new Date(ts), sod = startOfToday();
  const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (ts >= sod) return "Today, " + t;
  if (ts >= sod - DAY) return "Yesterday, " + t;
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year }) + ", " + t;
}

// The Day list's "on it" state (which task is running, times, done marks),
// read fresh on every render; `asking` is the task whose "Done?" is open.
let dayState = { active: null, spent: {}, done: {} }, asking = null;
function clockText(msSpent) {
  const s = Math.floor(msSpent / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(r).padStart(2, "0");
}
// One line, "Wed, 9 Dec" (CEO).
const todayText = () => { const d = new Date(); return d.toLocaleDateString("en-US", { weekday: "short" }) + ", " + d.getDate() + " " + d.toLocaleDateString("en-US", { month: "short" }); };

// ---------- drawing ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function srButton(testid, act, id, label) {
  return `<button class="sr" data-testid="${testid}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
}
function actions(x, ctx) {
  if (ctx === "now") return srButton("put-on-day", "day", x.id, "Put on Day list") + srButton("move-past", "past", x.id, "Move to Past");
  if (ctx === "past") return srButton("put-back", "back", x.id, "Put back on Everything");
  const on = dayState.active && dayState.active.id === x.id, done = !!dayState.done[x.id];
  return (done ? "" : on ? srButton("mark-done", "markdone", x.id, "Mark done") : srButton("on-it", "onit", x.id, "Start: I'm on it")) +
    (x.day === "frog"
    ? srButton("take-frog-off", "unfrog", x.id, "Take the frog off")
    : srButton("give-frog", "frog", x.id, "Give this the frog")) +
    srButton("day-back", "dayback", x.id, "Put back on Everything") + srButton("move-past", "daypast", x.id, "Move to Past");
}
function rowHtml(x, ctx) {
  const isNew = ctx === "now" && !x.reviewed;
  const dotClass = ctx === "past" ? "dot gone" : ctx === "day" ? "dot seen" : isNew ? "dot" : "dot seen";
  const uL = ctx === "past" ? "" : ctx === "day" ? '<div class="under u-left" aria-hidden="true">← Everything</div>'
    : '<div class="under u-left" aria-hidden="true">← Past</div>';
  const uR = ctx === "now" ? '<div class="under u-right" aria-hidden="true">Day list →</div>'
    : ctx === "past" ? '<div class="under u-right" aria-hidden="true">Everything →</div>'
    : '<div class="under u-right" aria-hidden="true">Past →</div>';
  const frog = ctx === "day" && x.day === "frog";
  const on = ctx === "day" && dayState.active && dayState.active.id === x.id;
  const done = ctx === "day" && !!dayState.done[x.id];
  const spentMs = ctx === "day" ? timeSpent(dayState, x.id, Date.now()) : 0;
  const label = x.text + (isNew ? ", new" : "") + (frog ? ", your frog" : "") + (on ? ", on it" : "") + (done ? ", done" : "");
  const badge = frog ? '<img class="rowfrog" data-testid="row-frog" src="frog.png" alt="" aria-hidden="true">' : "";
  const clock = on ? `<span class="clock" data-testid="task-timer"><span class="live" aria-hidden="true"></span><span class="time">${clockText(spentMs)}</span></span>`
    : ctx === "day" && spentMs >= 1000 ? `<span class="clock spent" data-testid="task-timer"><span class="time">${clockText(spentMs)}</span></span>` : "";
  const ask = ctx === "day" && asking === x.id
    ? '<div class="ask" data-testid="done-ask"><b>Done?</b><button type="button" class="ask-no" data-testid="done-no" data-ask="no">No</button><button type="button" class="ask-yes" data-testid="done-yes" data-ask="yes">Yes</button></div>' : "";
  return `<li data-testid="task-item" data-id="${esc(x.id)}"${frog ? ' data-frog="true"' : ""}${on ? ' data-on="true"' : ""}${done ? ' data-done="true"' : ""}>${uL}${uR}` +
    `<div class="row" tabindex="0" aria-label="${esc(label)}">` +
    `<span class="${dotClass}" data-testid="task-bullet" data-new="${isNew}" aria-hidden="true"></span>` +
    `<span class="txt" data-testid="task-text">${esc(x.text)}</span>${badge}${clock}` +
    `<span class="when" data-testid="task-date"></span></div>${ask}${actions(x, ctx)}</li>`;
}
function grouped(list, field, ctx) {
  const sod = startOfToday();
  const today = list.filter((x) => ms(x[field]) >= sod), earlier = list.filter((x) => ms(x[field]) < sod);
  return [["Today", today], ["Earlier", earlier]].filter(([, l]) => l.length)
    .map(([c, l]) => `<div class="cap" data-testid="group-heading">${c}</div><ul>${l.map((x) => rowHtml(x, ctx)).join("")}</ul>`).join("");
}
const empty = (text) => `<div class="empty" data-testid="empty-state">${text}</div>`;
function render() {
  const now = listTasks(), past = listPast(), day = listDay();
  dayState = getDayState();
  if (asking && !(dayState.active && dayState.active.id === asking)) asking = null;
  $("task-list").innerHTML = now.length ? grouped(now, "created_at", "now") : empty("Your list is clear");
  $("past-list").innerHTML = past.length ? grouped(past, "past_at", "past") : empty("Nothing in Past");
  $("day-list").innerHTML = day.length ? "<ul>" + day.map((x) => rowHtml(x, "day")).join("") + "</ul>" : empty("Nothing planned yet");
  $("frog-dock").dataset.empty = day.some((x) => x.day === "frog") ? "false" : "true";
  const doneCount = day.filter((x) => dayState.done[x.id]).length, left = day.length - doneCount;
  $("day-progress").hidden = day.length === 0;
  $("day-done").textContent = doneCount + " of " + day.length + " done";
  $("day-to-go").textContent = left ? left + " to go" : "all done";
  $("day-dashes").innerHTML = day.map((_, i) => `<i${i < doneCount ? ' class="on"' : ""}></i>`).join("");
  $("day-date").textContent = todayText();
  $("review-all").disabled = !now.some((x) => !x.reviewed);
}

// ---------- message pill ----------
let undoFn = null, toastTimer = 0, fadeTimer = 0;
function toast(msg, undo) {
  const t = $("toast");
  $("status-message").textContent = msg;
  undoFn = undo || null;
  $("undo-btn").hidden = !undo;
  t.dataset.withUndo = undo ? "true" : "false";
  t.classList.remove("out");
  t.hidden = false;
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toastTimer); clearTimeout(fadeTimer);
  const life = undo ? 4000 : 3000;
  fadeTimer = setTimeout(() => t.classList.add("out"), life - 500);
  toastTimer = setTimeout(() => { t.hidden = true; t.classList.remove("out"); undoFn = null; }, life);
}
function hideToast() { clearTimeout(toastTimer); clearTimeout(fadeTimer); $("toast").hidden = true; undoFn = null; }
$("undo-btn").addEventListener("click", () => {
  const fn = undoFn;
  hideToast();
  if (fn) safely(fn);
  render();
});
window.addEventListener("everything:message", (e) => toast(e.detail));
window.addEventListener("masterlist:changed", render);

// Every saving call goes through here: a failed save shows the change message
// and the lists are redrawn from what is actually saved.
function safely(fn) {
  try { return fn(); } catch (err) { console.warn("Could not save:", err); render(); toast(CHANGE_FAILED); return undefined; }
}

// ---------- moves ----------
function withUndo(id, move, message) {
  const before = getTask(id);
  if (!before) return;
  const ok = safely(() => move(id));
  if (ok === undefined) return;
  render();
  if (ok) toast(message + before.text, () => restoreTask(before));
}
const toPast = (id) => withUndo(id, moveToPast, "Moved to Past: ");
const backToList = (id) => withUndo(id, putBack, "Back on Everything: ");
const dayToPast = (id) => withUndo(id, moveDayToPast, "Moved to Past: ");
const dayBack = (id) => withUndo(id, moveDayToEverything, "Back on Everything: ");
function dayFull() { return listDay().length >= DAY_LIMIT; }
function toDay(id) {
  if (dayFull()) { render(); toast("Day list is full: four tasks."); return false; }
  withUndo(id, moveToDay, "Put on Day list: ");
  return true;
}
function restoreAll(records) { return () => restoreDay(records); }
// "On it": one Day task's clock runs at a time; Undo puts the clocks back.
function startTask(id) {
  const t = getTask(id);
  if (!t) return;
  asking = null;
  const before = safely(() => startOnIt(id));
  render();
  if (before) toast("On it: " + t.text, () => restoreDayState(before));
}
function finishTask(id) {
  const t = getTask(id);
  asking = null;
  if (!t) { render(); return; }
  const before = safely(() => markDone(id));
  render();
  if (before) toast("Done: " + t.text, () => restoreDayState(before));
}
// Holding a Day task starts it; holding the running task asks "Done?".
function dayHold(id) {
  const ds = getDayState();
  if (ds.done[id]) return;
  if (ds.active && ds.active.id === id) { asking = id; render(); return; }
  startTask(id);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ask]");
  if (!b) return;
  const id = asking;
  if (b.dataset.ask === "yes" && id) finishTask(id); else { asking = null; render(); }
});
// Done tasks move to Past the next day; checked at start, on return, and each minute.
let lastDay = startOfToday();
function tidyUp() {
  lastDay = startOfToday();
  const moved = safely(() => tidyDay(lastDay));
  if (moved) render();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tidyUp(); render(); } });
setInterval(() => {
  if (startOfToday() !== lastDay) { tidyUp(); render(); return; }
  const li = document.querySelector('#day-list [data-on="true"]');
  if (li) { const t = li.querySelector(".clock .time"); if (t) t.textContent = clockText(timeSpent(dayState, li.dataset.id, Date.now())); }
}, 1000);
function makeFrog(id) {
  const x = getTask(id);
  const records = safely(() => setFrog(id));
  render();
  if (records && records.length) toast("Frog on: " + x.text, restoreAll(records));
}
function unFrog() {
  const records = safely(() => takeOffFrog());
  render();
  if (records && records.length) toast("Frog back in its box", restoreAll(records));
}

// ---------- capture ----------
const input = $("capture-input"), save = $("capture-save");
function add() {
  const text = input.value.trim();
  if (!text) return;
  try { addTask(text); } catch (err) { console.warn("Could not save:", err); toast(SAVE_FAILED); return; }
  input.value = ""; save.disabled = true;
  render(); input.focus();
}
// Typing mode (the slide layer steps aside) starts when the person types or
// taps the bar, not on the automatic focus at opening, so sliding along the
// bar works straight away.
input.addEventListener("input", () => { save.disabled = !input.value.trim(); $("slider").classList.add("typing"); });
input.addEventListener("blur", () => setTimeout(() => {
  if (document.activeElement !== input && document.activeElement !== save) $("slider").classList.remove("typing");
}, 150));
$("capture-bar").addEventListener("submit", (e) => { e.preventDefault(); add(); });

// ---------- screens ----------
const PAGES = ["past", "everything", "day"];
const pageDirs = { past: { left: "everything" }, everything: { right: "past", left: "day" }, day: { right: "everything" } };
let page = "everything";
const baseX = (i) => -i * phone.clientWidth;
// A slide turns the screen past 12% of its width, or on a quick flick of
// 30 px or more (CEO, 2026-12-12): the last 100 ms of movement gives the speed.
function trackVel(o, x) { const t = performance.now(); o.samples = (o.samples || []).filter((p) => t - p.t < 100); o.samples.push({ x, t }); }
function flickVel(o) { const a = (o.samples || [])[0], b = (o.samples || []).slice(-1)[0]; return a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; }
function turns(o, dx, w) { const v = flickVel(o); return Math.abs(dx) > w * 0.12 || (Math.abs(dx) >= 30 && Math.abs(v) > 0.3 && Math.sign(v) === Math.sign(dx)); }
function goPage(p, instant = false) {
  page = p;
  const i = PAGES.indexOf(p);
  track.classList.toggle("drag", instant);
  track.style.transform = `translateX(${baseX(i)}px)`;
  $("screen-past").inert = p !== "past";
  $("screen-everything").inert = p !== "everything";
  $("day-screen").inert = p !== "day";
  phone.dataset.screen = p;
  document.body.dataset.screen = p;
  phone.scrollLeft = 0;
  closeMenu();
}
addEventListener("resize", () => { track.classList.add("drag"); track.style.transform = `translateX(${baseX(PAGES.indexOf(page))}px)`; });
document.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) { e.stopPropagation(); goPage(b.dataset.go); } });

// sliding along the typing bar changes screen; a quick tap starts typing
let sd = null;
document.addEventListener("pointerdown", (e) => {
  const gr = e.target.closest(".grip");
  if (!gr) return;
  e.preventDefault(); e.stopPropagation();
  sd = { x0: e.clientX, y0: e.clientY, dx: 0, maxMove: 0, slide: false, pid: e.pointerId, w: phone.clientWidth };
  try { gr.setPointerCapture(e.pointerId); } catch (err) { console.warn("grip capture failed", err); }
}, true);
document.addEventListener("pointermove", (e) => {
  if (!sd || e.pointerId !== sd.pid) return;
  const dx = e.clientX - sd.x0, dy = e.clientY - sd.y0;
  sd.maxMove = Math.max(sd.maxMove, Math.abs(dx), Math.abs(dy)); trackVel(sd, e.clientX);
  if (!sd.slide && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) sd.slide = true;
  if (!sd.slide) return;
  const d = pageDirs[page];
  sd.dx = Math.max(d.left ? -1e4 : 0, Math.min(d.right ? 1e4 : 0, dx));
  track.classList.add("drag");
  track.style.transform = `translateX(${baseX(PAGES.indexOf(page)) + sd.dx}px)`;
}, true);
function endSlide(e) {
  if (!sd || e.pointerId !== sd.pid) return;
  const s = sd; sd = null;
  if (s.slide) { const to = pageDirs[page][s.dx < 0 ? "left" : "right"]; goPage(to && turns(s, s.dx, s.w) ? to : page); return; }
  if (s.maxMove >= 12) return;
  const gb = save.getBoundingClientRect();
  if (!save.disabled && e.clientX >= gb.left && e.clientX <= gb.right) { $("capture-bar").requestSubmit(); return; }
  $("slider").classList.add("typing"); input.focus();
}
document.addEventListener("pointerup", endSlide, true);
document.addEventListener("pointercancel", endSlide, true);

// ---------- menu and help ----------
const menu = $("more-menu");
function closeMenu() { menu.hidden = true; $("more-btn").setAttribute("aria-expanded", "false"); }
$("more-btn").addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; $("more-btn").setAttribute("aria-expanded", String(!menu.hidden)); });
document.addEventListener("click", (e) => { if (!menu.contains(e.target)) closeMenu(); });
menu.addEventListener("click", (e) => { if (e.target.closest("button")) closeMenu(); });
$("review-all").addEventListener("click", () => { safely(() => markAllReviewed()); render(); });
function openHelp() { closeMenu(); $("help-sheet").hidden = false; $("help-close").focus(); }
function closeHelp() { $("help-sheet").hidden = true; $("more-btn").focus(); }
$("help-btn").addEventListener("click", (e) => { e.stopPropagation(); openHelp(); });
$("help-close").addEventListener("click", closeHelp);
$("help-sheet").addEventListener("click", (e) => { if (e.target === $("help-sheet")) closeHelp(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("help-sheet").hidden) closeHelp(); else if (page !== "everything") goPage("everything");
});

// ---------- title ----------
let tagTimer = 0;
$("app-title").addEventListener("click", () => {
  const l = $("app-title");
  l.classList.remove("shine"); void l.offsetWidth; l.classList.add("shine");
  $("tagline").classList.add("on");
  clearTimeout(tagTimer);
  tagTimer = setTimeout(() => { $("tagline").classList.remove("on"); l.classList.remove("shine"); }, 3500);
});

// ---------- screen-reader actions ----------
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-act]");
  if (a) {
    const id = a.dataset.id;
    ({ day: toDay, past: toPast, back: backToList, daypast: dayToPast, dayback: dayBack, frog: makeFrog, unfrog: unFrog, onit: startTask, markdone: finishTask })[a.dataset.act](id);
  }
});

// ---------- gestures: hold = date (Day list: on it / Done?); row swipe = move; edge or empty space = change screen ----------
let g = null, tipTimer = 0, swapTimer = 0, fadeSwapTimer = 0;
function hideTip() {
  document.querySelectorAll('[data-testid="task-item"][data-held]').forEach((li) => {
    li.removeAttribute("data-held");
    const w = li.querySelector(".when");
    if (w) w.textContent = "";
  });
}
function showTip(li, x, ctx) {
  const ts = ctx === "past" ? ms(x.past_at) : ms(x.created_at), pre = ctx === "past" ? "Off " : "";
  const w = li.querySelector(".when");
  w.innerHTML = "<b></b>";
  const b = w.firstChild;
  b.textContent = pre + ago(ts);
  clearTimeout(swapTimer); clearTimeout(fadeSwapTimer);
  swapTimer = setTimeout(() => {
    b.classList.add("out");
    fadeSwapTimer = setTimeout(() => {
      b.textContent = pre + when(ts); b.classList.remove("out"); b.classList.add("in"); void b.offsetWidth; b.classList.remove("in");
    }, 600);
  }, 1200);
  hideTip();
  li.dataset.held = "true";
  clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 5600);
}
const EDGE = 20;
// The Day list is the CEO's own call (2026-12-09): left sends a task back to
// Everything (the screen on its left), right takes it off into Past.
const rowDirs = { now: { left: "past", right: "day" }, past: { right: "back" }, day: { left: "dayback", right: "daypast" } };
const ctxOf = (el) => { const p = el.closest(".page").dataset.screenName; return p === "everything" ? "now" : p; };
phone.addEventListener("pointerdown", (e) => {
  if (e.target.closest("header,form,.slider,.menu,.sheet,.toast,.ask,[data-act],.frogbadge,.rowfrog,.frogdock,.edge")) return;
  const pr = phone.getBoundingClientRect(), x = e.clientX - pr.left;
  const atEdge = x < EDGE || x > pr.width - EDGE;
  const side = x < EDGE ? "right" : x > pr.width - EDGE ? "left" : null;
  const row = e.target.closest(".row");
  if (row && !atEdge) {
    const li = row.parentElement, ctx = ctxOf(row), id = li.dataset.id;
    g = { kind: "row", row, li, id, ctx, x0: e.clientX, y0: e.clientY, dx: 0, mode: null, pid: e.pointerId };
    row.classList.remove("anim");
    if (ctx === "day" && !dayState.done[id]) li.classList.add("arming");
    g.hold = setTimeout(() => {
      if (!g || g.mode) return;
      g.mode = "hold"; li.classList.remove("arming");
      if (ctx === "day") { dayHold(id); return; }
      const t = getTask(id); if (t) showTip(li, t, ctx);
    }, 450);
  } else {
    g = { kind: "page", x0: e.clientX, y0: e.clientY, dx: 0, mode: null, pid: e.pointerId, w: pr.width, side };
  }
});
phone.addEventListener("pointermove", (e) => {
  if (!g || e.pointerId !== g.pid) return;
  const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
  if (g.kind === "page") trackVel(g, e.clientX);
  if (!g.mode) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      g.mode = "swipe"; clearTimeout(g.hold); if (g.li) g.li.classList.remove("arming");
      try { phone.setPointerCapture(g.pid); } catch (err) { console.warn("swipe capture failed", err); }
    } else if (Math.abs(dy) > 10) { clearTimeout(g.hold); if (g.li) g.li.classList.remove("arming"); g = null; return; } else return;
  }
  if (g.mode !== "swipe") return;
  if (g.kind === "row") {
    const d = rowDirs[g.ctx];
    g.dx = Math.max(d.left ? -1e4 : 0, Math.min(d.right ? 1e4 : 0, dx));
    g.li.classList.toggle("sw-left", g.dx < 0); g.li.classList.toggle("sw-right", g.dx > 0);
    g.row.style.transform = `translateX(${g.dx}px)`;
  } else {
    const d = pageDirs[page];
    g.dx = Math.max(d.left ? -1e4 : 0, Math.min(d.right ? 1e4 : 0, dx));
    track.classList.add("drag");
    track.style.transform = `translateX(${baseX(PAGES.indexOf(page)) + g.dx}px)`;
  }
});
function endGesture() {
  if (!g) return;
  clearTimeout(g.hold);
  const s = g; g = null;
  if (s.li) s.li.classList.remove("arming");
  if (s.kind === "page" && !s.mode && s.side) { const to = pageDirs[page][s.side]; if (to) goPage(to); return; }
  if (s.mode !== "swipe") return;
  if (s.kind === "row") {
    const row = s.row, li = s.li;
    row.classList.add("anim");
    const act = rowDirs[s.ctx][s.dx < 0 ? "left" : "right"];
    const reset = () => { row.style.transform = ""; setTimeout(() => li.classList.remove("sw-left", "sw-right"), 260); };
    if (act && Math.abs(s.dx) > Math.min(120, row.offsetWidth * 0.35)) {
      if (act === "day" && dayFull()) { reset(); toast("Day list is full: four tasks."); return; }
      row.style.transform = `translateX(${s.dx < 0 ? -110 : 110}%)`;
      const run = { past: toPast, back: backToList, day: toDay, daypast: dayToPast, dayback: dayBack }[act];
      setTimeout(() => run(s.id), 230);
    } else reset();
  } else {
    const to = pageDirs[page][s.dx < 0 ? "left" : "right"];
    goPage(to && turns(s, s.dx, s.w) ? to : page);
  }
}
phone.addEventListener("pointerup", endGesture);
phone.addEventListener("pointercancel", endGesture);
phone.addEventListener("contextmenu", (e) => { if (e.target.closest(".row")) e.preventDefault(); });
phone.addEventListener("keydown", (e) => {
  const row = e.target.closest(".row");
  if (!row || (e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  const li = row.parentElement, t = getTask(li.dataset.id);
  if (!t) return;
  if (ctxOf(row) === "day") dayHold(t.id); else showTip(li, t, ctxOf(row));
});

// ---------- frog drag: pick up the frog, drop it on a Day task or back in its box ----------
let fd = null;
const frogOut = () => $("frog-dock").dataset.empty === "false";
// The box is small and sits top right, so it catches a drop on or just
// around it (24 px of slack), whichever way the frog is held.
function nearDock(x, y) {
  const r = $("frog-dock").getBoundingClientRect(), pad = 24;
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}
function frogTarget(x, y) {
  if (nearDock(x, y)) return $("frog-dock");
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const dock = el.closest("#frog-dock");
  if (dock) return dock;
  const li = el.closest('#day-list [data-testid="task-item"]');
  return li && li.dataset.frog !== "true" ? li : null;
}
function setOver(t) {
  if (t === fd.over) return;
  if (fd.over) fd.over.removeAttribute("data-drop");
  fd.over = t;
  if (t) t.dataset.drop = "true";
}
function moveFrog(e) {
  if (!fd || e.pointerId !== fd.pid) return;
  const pr = phone.getBoundingClientRect();
  fd.gh.style.left = (e.clientX - pr.left) + "px";
  fd.gh.style.top = (e.clientY - pr.top - 22) + "px";
  setOver(frogTarget(e.clientX, e.clientY - 22));
}
phone.addEventListener("pointerdown", (e) => {
  const src = e.target.closest(".frogbadge,.rowfrog");
  if (!src) return;
  e.preventDefault();
  const gh = document.createElement("div");
  gh.className = "frogghost"; gh.dataset.testid = "frog-ghost";
  gh.innerHTML = '<img src="frog.png" alt="">';
  phone.appendChild(gh);
  fd = { pid: e.pointerId, gh, over: null, src };
  src.style.opacity = "0.3";
  try { src.setPointerCapture(e.pointerId); } catch (err) { console.warn("frog capture failed", err); }
  moveFrog(e);
});
phone.addEventListener("pointermove", moveFrog);
function dropFrog(e) {
  if (!fd || e.pointerId !== fd.pid) return;
  const s = fd; fd = null;
  s.gh.remove(); s.src.style.opacity = "";
  if (!s.over) return;
  s.over.removeAttribute("data-drop");
  if (s.over.id === "frog-dock") unFrog(); else makeFrog(s.over.dataset.id);
}
phone.addEventListener("pointerup", dropFrog);
phone.addEventListener("pointercancel", (e) => {
  if (!fd || e.pointerId !== fd.pid) return;
  const s = fd; fd = null; s.gh.remove(); s.src.style.opacity = "";
  if (s.over) s.over.removeAttribute("data-drop");
});

// ---------- start ----------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Offline mode unavailable:", err));
}
tidyUp();
render();
goPage(page, true);
requestAnimationFrame(() => requestAnimationFrame(() => track.classList.remove("drag")));
