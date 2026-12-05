export const STORAGE_KEY = "masterlist.tasks.v1";

function readTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];
  return JSON.parse(raw);
}

function writeTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function nowISO() {
  return new Date().toISOString();
}

export function listTasks() {
  const tasks = readTasks().filter((t) => t.deleted === false);
  tasks.sort((a, b) => {
    const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (diff !== 0) return diff;
    // Equal times: the record saved later appears later in the array, so reverse.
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
  };
  const tasks = readTasks();
  tasks.push(task);
  writeTasks(tasks);
  return task;
}

export function markAllReviewed() {
  const tasks = readTasks();
  let changed = 0;
  for (const task of tasks) {
    if (task.deleted === false && task.reviewed === false) {
      task.reviewed = true;
      task.updated_at = nowISO();
      changed++;
    }
  }
  if (changed > 0) {
    writeTasks(tasks);
  }
  return changed;
}

export function deleteTask(id) {
  const tasks = readTasks();
  for (const task of tasks) {
    if (task.id === id && task.deleted === false) {
      task.deleted = true;
      task.updated_at = nowISO();
      writeTasks(tasks);
      return true;
    }
  }
  return false;
}

export function exportData() {
  return {
    format: "masterlist",
    version: 1,
    exported_at: nowISO(),
    tasks: listTasks(),
  };
}

export function importData(data) {
  if (data === null || typeof data !== "object") {
    throw new Error("not a masterlist export");
  }
  if (data.format !== "masterlist") {
    throw new Error("not a masterlist export");
  }
  if (data.version !== 1) {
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
  }

  const tasks = readTasks();
  let added = 0;

  for (const incoming of data.tasks) {
    if (incoming.deleted === true) continue;

    const existingIdx = tasks.findIndex(
      (t) => t.id === incoming.id && t.deleted === false
    );
    if (existingIdx !== -1) continue;

    const tombstoneIdx = tasks.findIndex(
      (t) => t.id === incoming.id && t.deleted === true
    );

    const copy = {
      id: incoming.id,
      text: incoming.text,
      created_at: incoming.created_at,
      updated_at: incoming.updated_at,
      reviewed: incoming.reviewed,
      deleted: incoming.deleted,
    };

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