export const STORAGE_KEY = "masterlist.tasks.v1";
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
  const normalized = tasks.map(normalize);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {
    throw e;
  }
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

export function exportData() {
  const tasks = readTasks().filter((t) => t.deleted === false);
  tasks.sort((a, b) => {
    const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (diff !== 0) return diff;
    return tasks.indexOf(b) - tasks.indexOf(a);
  });
  return {
    format: "masterlist",
    version: 2,
    exported_at: nowISO(),
    tasks,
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

  const tasks = readTasks();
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