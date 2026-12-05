import { listTasks, addTask, markAllReviewed, deleteTask } from "./store.js";

const captureInput = document.getElementById("capture-input");
const captureSave = document.getElementById("capture-save");
const statusMessage = document.getElementById("status-message");
const newCount = document.getElementById("new-count");
const reviewAll = document.getElementById("review-all");
const taskList = document.getElementById("task-list");

function render() {
  const tasks = listTasks();
  taskList.innerHTML = "";
  let unreviewedCount = 0;

  for (const task of tasks) {
    const li = document.createElement("li");
    li.setAttribute("data-testid", "task-item");

    const span = document.createElement("span");
    span.setAttribute("data-testid", "task-text");
    span.textContent = task.text;
    li.appendChild(span);

    if (task.reviewed === false) {
      unreviewedCount++;
      const marker = document.createElement("span");
      marker.setAttribute("data-testid", "task-new-marker");
      marker.textContent = "new";
      li.appendChild(marker);
    }

    const btn = document.createElement("button");
    btn.setAttribute("data-testid", "task-delete");
    btn.textContent = "Delete";
    btn.addEventListener("click", () => {
      try {
        deleteTask(task.id);
        render();
      } catch (error) {
        statusMessage.textContent = "Could not save that change.";
      }
    });
    li.appendChild(btn);

    taskList.appendChild(li);
  }

  newCount.textContent = String(unreviewedCount);
  reviewAll.disabled = unreviewedCount === 0;
}

captureInput.addEventListener("input", () => {
  captureSave.disabled = captureInput.value.trim() === "";
});

function save() {
  const value = captureInput.value.trim();
  if (value === "") return;

  try {
    addTask(value);
    captureInput.value = "";
    captureSave.disabled = true;
    statusMessage.textContent = "";
    render();
    captureInput.focus();
  } catch (error) {
    statusMessage.textContent = "Could not save — your task is still in the box.";
  }
}

captureInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    save();
  }
});

captureSave.addEventListener("click", () => {
  save();
});

reviewAll.addEventListener("click", () => {
  try {
    markAllReviewed();
    render();
  } catch (error) {
    statusMessage.textContent = "Could not save that change.";
  }
});

render();
window.addEventListener("masterlist:changed", () => {
  render();
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((error) => {
    console.warn("Offline mode unavailable:", error);
  });
}