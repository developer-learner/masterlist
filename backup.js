import { exportData, importData } from "./store.js";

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
  a.download = `masterlist-export-${formatDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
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
    document.getElementById("status-message").textContent = `Imported ${count} tasks.`;
    window.dispatchEvent(new Event("masterlist:changed"));
  } catch {
    document.getElementById("status-message").textContent =
      "Import failed — that file is not a masterlist export.";
  } finally {
    input.value = "";
  }
});