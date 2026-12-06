import { exportData, importData } from "./store.js";

// Messages go to the pill drawn by app.js.
function showToast(message) {
  window.dispatchEvent(new CustomEvent("everything:message", { detail: message }));
}

function formatDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

document.getElementById("export-btn").addEventListener("click", () => {
  const json = JSON.stringify(exportData(), null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `everything-backup-${formatDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("restore-btn").addEventListener("click", () => {
  document.getElementById("import-input").click();
});

document.getElementById("import-input").addEventListener("change", async (e) => {
  const input = e.target;
  const file = input.files[0];
  if (!file) {
    input.value = "";
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const count = importData(parsed);
    showToast(count === 1 ? "Restored 1 task." : `Restored ${count} tasks.`);
    window.dispatchEvent(new Event("masterlist:changed"));
  } catch {
    showToast("Restore failed — that file is not an Everything backup.");
  } finally {
    input.value = "";
  }
});