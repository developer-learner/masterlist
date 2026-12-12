export const STORAGE_KEY = "masterlist.tasks.v1";
export const HISTORY_KEY = "masterlist.history.v1";
export const EVENT_TYPES = ["created","day_in","day_out","past","back"];
export const DAY_LIMIT = 4;

function normalize(r) {
  return {
    id: r.id,
    text: r.text,
    created_at: r.created_at,
    updated_at: r.updated_at,
    reviewed: r.reviewed,
    deleted: r.deleted,
    past_at: r.past_at !== undefined ? r.past_at : null,
    day: r.day !== undefined ? r.day : null,
    day_at: r.day_at !== undefined ? r.day_at : null,
  };
}

function readTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];
  return JSON.parse(raw).map(normalize);
}

function writeTasks(tasks) {
  const oldTasks = readTasks();
  const state = getDayState();
  const normalized = tasks.map(normalize);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {
    throw e;
  }
  logChanges(oldTasks, normalized, state);
}

function nowISO() {
  return new Date().toISOString();
}

export function listTasks() {
  const tasks = readTasks().filter(
    (t) => t.deleted === false && t.past_at === null && t.day === null
  );
  tasks.sort((a, b) => {
    const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (diff !== 0) return diff;
    return tasks.indexOf(b) - tasks.indexOf(a);
  });
  return tasks;
}

export function listDay() {
  const tasks = readTasks().filter(
    (t) => t.deleted === false && t.day !== null && t.past_at === null
  );
  tasks.sort((a, b) => {
    if (a.day_at === null && b.day_at === null) {
      return tasks.indexOf(a) - tasks.indexOf(b);
    }
    if (a.day_at === null) return 1;
    if (b.day_at === null) return -1;
    const diff = Date.parse(a.day_at) - Date.parse(b.day_at);
    if (diff !== 0) return diff;
    return tasks.indexOf(a) - tasks.indexOf(b);
  });
  return tasks;
}

export function listPast() {
  const tasks = readTasks().filter(
    (t) => t.deleted === false && t.past_at !== null
  );
  tasks.sort((a, b) => {
    const diff = Date.parse(b.past_at) - Date.parse(a.past_at);
    if (diff !== 0) return diff;
    return tasks.indexOf(b) - tasks.indexOf(a);
  });
  return tasks;
}

export function addTask(text) {
  const trimmed = text.trim();
  if (trimmed === "") {
    throw new Error("task text is empty");
  }
  const now = nowISO();
  const task = {
    id: crypto.randomUUID(),
    text: trimmed,
    created_at: now,
    updated_at: now,
    reviewed: false,
    deleted: false,
    past_at: null,
    day: null,
    day_at: null,
  };
  const tasks = readTasks();
  tasks.push(task);
  writeTasks(tasks);
  return task;
}

export function markAllReviewed() {
  const allTasks = readTasks();
  const activeIds = new Set(listTasks().map((t) => t.id));
  let changed = 0;
  for (const task of allTasks) {
    if (activeIds.has(task.id) && task.reviewed === false) {
      task.reviewed = true;
      task.updated_at = nowISO();
      changed++;
    }
  }
  if (changed > 0) {
    writeTasks(allTasks);
  }
  return changed;
}

export function moveToDay(id) {
  if (listDay().length >= DAY_LIMIT) {
    return false;
  }
  const tasks = readTasks();
  for (const task of tasks) {
    if (
      task.id === id &&
      task.deleted === false &&
      task.past_at === null &&
      task.day === null
    ) {
      const now = nowISO();
      task.day = "small";
      task.day_at = now;
      task.updated_at = now;
      task.reviewed = true;
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function clearDay() {
  const dayTasks = listDay();
  if (dayTasks.length === 0) {
    return [];
  }
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.deleted === false && task.day !== null && task.past_at === null) {
      task.day = null;
      task.day_at = null;
      task.updated_at = nowISO();
    }
  }
  writeTasks(tasks);
  return dayTasks;
}

export function restoreDay(records) {
  const tasks = readTasks();
  for (const record of records) {
    if (record === null || typeof record !== "object") {
      return false;
    }
    const existing = tasks.find((t) => t.id === record.id);
    if (existing === undefined || existing.deleted === true) {
      return false;
    }
  }
  for (const record of records) {
    const idx = tasks.findIndex((t) => t.id === record.id);
    tasks[idx] = normalize(record);
  }
  writeTasks(tasks);
  return true;
}

export function setFrog(id) {
  const tasks = readTasks();
  let targetIdx = -1;
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id && tasks[i].deleted === false) {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx === -1) return false;
  const target = tasks[targetIdx];
  if (target.past_at !== null || target.day === null) return false;
  if (target.day === "frog") return [];
  const now = nowISO();
  const changed = [];
  for (let i = 0; i < tasks.length; i++) {
    if (i !== targetIdx && tasks[i].day === "frog" && tasks[i].past_at === null) {
      changed.push(normalize(tasks[i]));
      tasks[i].day = "small";
      tasks[i].updated_at = now;
    }
  }
  changed.push(normalize(target));
  target.day = "frog";
  target.updated_at = now;
  writeTasks(tasks);
  return changed;
}

export function takeOffFrog() {
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.day === "frog" && task.past_at === null) {
      const record = normalize(task);
      task.day = "small";
      task.updated_at = nowISO();
      writeTasks(tasks);
      return [record];
    }
  }
  return [];
}

export function moveDayToPast(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (
      task.id === id &&
      task.deleted === false &&
      task.day !== null &&
      task.past_at === null
    ) {
      const now = nowISO();
      task.past_at = now;
      task.day = null;
      task.day_at = null;
      task.updated_at = now;
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function moveDayToEverything(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (
      task.id === id &&
      task.deleted === false &&
      task.day !== null &&
      task.past_at === null
    ) {
      task.day = null;
      task.day_at = null;
      task.updated_at = nowISO();
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function moveToPast(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.id === id && task.deleted === false && task.past_at === null) {
      const now = nowISO();
      task.past_at = now;
      task.day = null;
      task.day_at = null;
      task.updated_at = now;
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function putBack(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.id === id && task.deleted === false && task.past_at !== null) {
      task.past_at = null;
      task.updated_at = nowISO();
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function getTask(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.id === id) {
      return task;
    }
  }
  return null;
}

export function restoreTask(record) {
  const tasks = readTasks();
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === record.id) {
      tasks[i] = normalize(record);
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

function seedEvents(t) {
  const events = [{ type: "created", at: t.created_at }];
  if (t.day !== null && t.past_at === null) {
    events.push({ type: "day_in", at: t.day_at || t.created_at });
  }
  if (t.past_at !== null) {
    events.push({ type: "past", at: t.past_at });
  }
  return events;
}

function loadHistory(tasks) {
  const raw = localStorage.getItem(HISTORY_KEY);
  if (raw === null) {
    const h = {};
    for (const t of tasks) {
      if (t.deleted !== true) {
        h[t.id] = seedEvents(t);
      }
    }
    return h;
  }
  return JSON.parse(raw);
}

function saveHistory(h) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch (e) {
    console.warn("Task history not saved:", e);
  }
}

function logChanges(oldTasks, newTasks, state) {
  const h = loadHistory(oldTasks);
  const at = nowISO();
  let changed = false;
  for (const t of newTasks) {
    if (t.deleted === true) continue;
    const o = oldTasks.find((ot) => ot.id === t.id);
    if (!o || o.deleted === true) {
      if (!(t.id in h)) {
        h[t.id] = seedEvents(t);
        changed = true;
      }
    } else {
      if (!(t.id in h)) {
        h[t.id] = seedEvents(o);
      }
      if (o.day === null && t.day !== null) {
        h[t.id].push({ type: "day_in", at });
        changed = true;
      }
      if (o.day !== null && t.day === null) {
        h[t.id].push({
          type: "day_out",
          at,
          timer_ms: timeSpent(state, t.id, Date.now()),
          done_at: state.done[t.id] || null,
        });
        changed = true;
      }
      if (o.past_at === null && t.past_at !== null) {
        h[t.id].push({ type: "past", at });
        changed = true;
      }
      if (o.past_at !== null && t.past_at === null) {
        h[t.id].push({ type: "back", at });
        changed = true;
      }
    }
  }
  if (changed) {
    saveHistory(h);
  }
}

export function getHistory(id) {
  const tasks = readTasks();
  const task = tasks.find((t) => t.id === id && t.deleted !== true);
  if (!task) return [];
  const h = loadHistory(tasks);
  return h[id] || seedEvents(task);
}

export function taskSummary(id, nowMs = Date.now()) {
  const tasks = readTasks();
  const task = tasks.find((t) => t.id === id && t.deleted !== true);
  if (!task) return null;
  const events = getHistory(id);
  let start = null;
  let day_ms = 0;
  let timer_ms = 0;
  let day_visits = 0;
  for (const ev of events) {
    if (ev.type === "day_in") {
      start = Date.parse(ev.at);
      day_visits++;
    } else if (ev.type === "day_out") {
      if (start !== null) {
        day_ms += Date.parse(ev.at) - start;
        start = null;
      }
      timer_ms += ev.timer_ms || 0;
    }
  }
  if (task.day !== null && task.past_at === null && start !== null) {
    day_ms += nowMs - start;
    timer_ms += timeSpent(getDayState(), id, nowMs);
  }
  return {
    created_at: task.created_at,
    past_at: task.past_at,
    created_to_past_ms: task.past_at ? Date.parse(task.past_at) - Date.parse(task.created_at) : null,
    day_ms,
    timer_ms,
    day_visits,
  };
}

export function exportData() {
  const tasks = readTasks().filter((t) => t.deleted === false);
  tasks.sort((a, b) => {
    const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (diff !== 0) return diff;
    return tasks.indexOf(b) - tasks.indexOf(a);
  });
  const allForHistory = readTasks();
  const h = loadHistory(allForHistory);
  const history = {};
  for (const t of tasks) {
    history[t.id] = h[t.id] || seedEvents(t);
  }
  return {
    format: "masterlist",
    version: 2,
    exported_at: nowISO(),
    tasks,
    history,
  };
}

export function importData(data) {
  if (data === null || typeof data !== "object") {
    throw new Error("not a masterlist export");
  }
  if (data.format !== "masterlist") {
    throw new Error("not a masterlist export");
  }
  if (data.version !== 1 && data.version !== 2) {
    throw new Error("not a masterlist export");
  }
  if (!Array.isArray(data.tasks)) {
    throw new Error("not a masterlist export");
  }
  for (const task of data.tasks) {
    if (task === null || typeof task !== "object") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.id !== "string" || task.id.trim() === "") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.text !== "string" || task.text.trim() === "") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.created_at !== "string" || task.created_at === "") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.updated_at !== "string" || task.updated_at === "") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.reviewed !== "boolean") {
      throw new Error("not a masterlist export");
    }
    if (typeof task.deleted !== "boolean") {
      throw new Error("not a masterlist export");
    }
    if (data.version === 2) {
      if (
        !(task.past_at === null || (typeof task.past_at === "string" && task.past_at !== ""))
      ) {
        throw new Error("not a masterlist export");
      }
      if (
        !(task.day_at === null || (typeof task.day_at === "string" && task.day_at !== ""))
      ) {
        throw new Error("not a masterlist export");
      }
      if (
        !(
          task.day === null ||
          task.day === "frog" ||
          task.day === "small"
        )
      ) {
        throw new Error("not a masterlist export");
      }
      if (
        task.day !== null &&
        !(task.past_at === null || (typeof task.past_at === "string" && task.past_at !== ""))
      ) {
        throw new Error("not a masterlist export");
      }
    }
  }

  if (data.history !== undefined) {
    if (data.history === null || typeof data.history !== "object" || Array.isArray(data.history)) {
      throw new Error("not a masterlist export");
    }
  }

  const tasks = readTasks();

  if (data.history !== undefined) {
    const h = loadHistory(tasks);
    for (const incoming of data.tasks) {
      if (incoming.deleted === true) continue;
      const existingIdx = tasks.findIndex(
        (t) => t.id === incoming.id && t.deleted === false
      );
      if (existingIdx !== -1) continue;
      const incomingHistory = data.history[incoming.id];
      if (
        Array.isArray(incomingHistory) &&
        incomingHistory.every(
          (ev) =>
            ev !== null &&
            typeof ev === "object" &&
            EVENT_TYPES.includes(ev.type) &&
            typeof ev.at === "string" &&
            ev.at !== ""
        )
      ) {
        h[incoming.id] = incomingHistory;
      }
    }
    saveHistory(h);
  }

  let added = 0;

  for (const incoming of data.tasks) {
    if (incoming.deleted === true) continue;

    const isPast = incoming.past_at !== null && incoming.past_at !== "";
    const isDay =
      incoming.day !== null &&
      incoming.day !== "" &&
      incoming.day_at !== null &&
      incoming.day_at !== "" &&
      !isPast;
    const hasFrog = incoming.day === "frog";

    const existingIdx = tasks.findIndex(
      (t) => t.id === incoming.id && t.deleted === false
    );
    if (existingIdx !== -1) continue;

    const tombstoneIdx = tasks.findIndex(
      (t) => t.id === incoming.id && t.deleted === true
    );

    const copy = normalize(incoming);

    if (isDay && copy.past_at !== null) {
      copy.past_at = null;
    }
    if (isPast && copy.day !== null) {
      copy.day = null;
      copy.day_at = null;
    }
    if (hasFrog) {
      for (const t of tasks) {
        if (t.day === "frog" && t.past_at === null) {
          t.day = "small";
        }
      }
    }

    if (tombstoneIdx !== -1) {
      tasks[tombstoneIdx] = copy;
    } else {
      tasks.push(copy);
    }
    added++;
  }

  writeTasks(tasks);
  return added;
}
// ---------- Day list "on it" state (CEO design, 2026-12-09) ----------
// Kept apart from the task records so the task format and backups are
// unchanged: which Day task is "on it" (and since when), the time already
// spent on each Day task, and which Day tasks are done (and when). Entries
// for tasks no longer on the Day list are dropped on every read.
export const DAY_STATE_KEY = "masterlist.daystate.v1";

function emptyDayState() {
  return { active: null, spent: {}, done: {} };
}

function cleanDayState(raw, dayIds) {
  const state = emptyDayState();
  if (raw === null || typeof raw !== "object") return state;
  const a = raw.active;
  if (a && typeof a === "object" && dayIds.has(a.id) && typeof a.since === "string") {
    state.active = { id: a.id, since: a.since };
  }
  for (const [id, v] of Object.entries(raw.spent || {})) {
    if (dayIds.has(id) && Number.isFinite(v) && v > 0) state.spent[id] = Math.floor(v);
  }
  for (const [id, v] of Object.entries(raw.done || {})) {
    if (dayIds.has(id) && typeof v === "string") state.done[id] = v;
  }
  if (state.active && state.done[state.active.id]) state.active = null;
  return state;
}

export function getDayState() {
  const dayIds = new Set(listDay().map((t) => t.id));
  const raw = localStorage.getItem(DAY_STATE_KEY);
  if (raw === null) return emptyDayState();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    console.warn("Day state unreadable, starting fresh:", e);
    return emptyDayState();
  }
  return cleanDayState(parsed, dayIds);
}

function writeDayState(state) {
  localStorage.setItem(DAY_STATE_KEY, JSON.stringify(state));
}

// Milliseconds spent on a Day task, counting the running stretch.
export function timeSpent(state, id, nowMs) {
  let total = state.spent[id] || 0;
  if (state.active && state.active.id === id) {
    total += Math.max(0, nowMs - Date.parse(state.active.since));
  }
  return total;
}

function pauseActive(state, nowMs) {
  if (!state.active) return;
  const id = state.active.id;
  state.spent[id] = timeSpent(state, id, nowMs);
  state.active = null;
}

// Puts a Day task "on it": its clock runs, any other running clock pauses.
// Returns the state from before the change (for Undo), or false.
export function startOnIt(id) {
  const before = getDayState();
  if (!listDay().some((t) => t.id === id) || before.done[id]) return false;
  if (before.active && before.active.id === id) return false;
  const state = getDayState();
  const now = Date.now();
  pauseActive(state, now);
  state.active = { id, since: new Date(now).toISOString() };
  writeDayState(state);
  return before;
}

// Marks a Day task done: its clock stops and it stays on the Day list.
// Returns the state from before the change (for Undo), or false.
export function markDone(id) {
  const before = getDayState();
  if (!listDay().some((t) => t.id === id) || before.done[id]) return false;
  const state = getDayState();
  const now = Date.now();
  if (state.active && state.active.id === id) pauseActive(state, now);
  state.done[id] = new Date(now).toISOString();
  writeDayState(state);
  return before;
}

export function restoreDayState(state) {
  const dayIds = new Set(listDay().map((t) => t.id));
  writeDayState(cleanDayState(state, dayIds));
  return true;
}

// The next day, done tasks leave the Day list for Past, keeping the moment
// they were done. Returns how many moved.
export function tidyDay(startOfTodayMs) {
  const state = getDayState();
  const old = Object.entries(state.done).filter(([, at]) => Date.parse(at) < startOfTodayMs);
  if (old.length === 0) return 0;
  const tasks = readTasks();
  const now = nowISO();
  let moved = 0;
  for (const [id, at] of old) {
    const task = tasks.find((t) => t.id === id && t.deleted === false && t.day !== null && t.past_at === null);
    if (!task) continue;
    task.past_at = at;
    task.day = null;
    task.day_at = null;
    task.updated_at = now;
    moved++;
  }
  writeTasks(tasks);
  writeDayState(cleanDayState(state, new Set(listDay().map((t) => t.id))));
  return moved;
}
