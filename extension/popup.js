// Formhand popup: "Fill password".
// Only a person clicking this button can fill a password: background.js accepts the request only from this popup,
// it is not an MCP tool, and the password never goes to the MCP tools or to Claude.

const status = document.getElementById("status");
const btn = document.getElementById("fill");

btn.addEventListener("click", async () => {
  btn.disabled = true;
  status.textContent = "Working…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const r = await chrome.runtime.sendMessage({ formhandPassword: true, tabId: tab.id });
    status.textContent = r && r.ok
      ? `${r.reused ? "Used the saved" : "Made and saved a new"} password ("${r.service}"); filled ${r.filled} box(es).`
      : `Not filled: ${r ? r.error : "no answer"}`;
  } catch (e) {
    status.textContent = `Not filled: ${e.message || e}`;
  }
  btn.disabled = false;
});
