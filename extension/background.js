// Formhand service worker: connects to the local MCP server and routes its commands to the page.

const SERVER = "ws://127.0.0.1:8765";
let ws = null;

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  try { ws = new WebSocket(SERVER); } catch { return; }
  ws.onopen = () => setBadge("on");
  ws.onclose = () => { setBadge(""); ws = null; setTimeout(connect, 3000); };
  ws.onerror = () => {};
  ws.onmessage = async (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === "ping") { ws.send(JSON.stringify({ type: "pong" })); return; }
    if (msg.type === "server_result") {
      const done = serverRequests.get(msg.reqId);
      if (done) { serverRequests.delete(msg.reqId); done(msg); }
      return;
    }
    try {
      const result = await handle(msg.cmd, msg.args || {});
      ws.send(JSON.stringify({ id: msg.id, result }));
    } catch (e) {
      ws.send(JSON.stringify({ id: msg.id, error: String(e.message || e) }));
    }
  };
}

function setBadge(text) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: "#2e7d32" });
}

// The service worker can be stopped; the alarm wakes it and reconnects.
chrome.alarms.create("formhand-reconnect", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(connect);
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
connect();

// ---------- Real (trusted) input ----------
// Some widgets ignore script events (React selects, Workday). content.js asks for real input here; it is sent
// through the Chrome DevTools Protocol, the same as a person's mouse and keyboard. Coordinates are viewport
// CSS pixels of the top frame. The debugger detaches after 10 s without use, so Chrome's "debugging" bar goes away.

const KEYS = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Tab: 9, Backspace: 8, Space: 32 };
const attached = new Map(); // tabId -> detach timer

async function attach(tabId) {
  if (!attached.has(tabId)) {
    try { await chrome.debugger.attach({ tabId }, "1.3"); } catch (e) { if (!/already attached/i.test(e.message)) throw e; }
  }
  clearTimeout(attached.get(tabId));
  attached.set(tabId, setTimeout(() => { attached.delete(tabId); chrome.debugger.detach({ tabId }).catch(() => {}); }, 10000));
}
chrome.debugger.onDetach.addListener(({ tabId }) => { clearTimeout(attached.get(tabId)); attached.delete(tabId); });

async function trusted(tabId, msg) {
  await attach(tabId);
  const send = (method, params) => chrome.debugger.sendCommand({ tabId }, method, params);
  if (msg.action === "click") {
    const x = msg.x, y = msg.y;
    const p = { x, y, button: "left", clickCount: 1 };
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...p });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...p });
  } else if (msg.action === "type") {
    await send("Input.insertText", { text: msg.text });
  } else if (msg.action === "key") {
    const code = KEYS[msg.key] || 0;
    for (const type of ["rawKeyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key: msg.key, code: msg.key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
    }
  } else if (msg.action === "selectAll") {
    // "commands" makes Chrome run its own select-all; a bare Meta+A key event does not on macOS.
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 4, commands: ["selectAll"] });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 4 });
  }
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // "Fill password": only from the popup, which only a person can click (never from a page or an MCP command).
  if (msg && msg.formhandPassword) {
    if (sender.tab || sender.url !== chrome.runtime.getURL("popup.html")) return;
    fillPassword(msg.tabId).then(reply, (e) => reply({ ok: false, error: String(e.message || e) }));
    return true;
  }
  // Catch file inputs that a page creates and .click()s (LinkedIn "Upload resume"), so no file picker opens.
  // Runs in the page's own JS world, because the page calls input.click() there.
  if (msg && msg.formhandFileCatch && sender.tab) {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] },
      world: "MAIN",
      args: [!!msg.on, msg.file || null],
      // While on: a file input's click()/showPicker(), or window.showOpenFilePicker(), gets the given file
      // instead of opening the picker. Marks <html data-formhand-caught> when it happens.
      func: (on, file) => {
        const mark = () => document.documentElement.setAttribute("data-formhand-caught", "1");
        if (on && !window.__fh) {
          const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
          const make = () => new File([bytes], file.name, { type: file.mime });
          const fill = (input) => {
            const dt = new DataTransfer();
            dt.items.add(make());
            input.files = dt.files;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
            mark();
          };
          window.__fh = { click: HTMLInputElement.prototype.click, showPicker: HTMLInputElement.prototype.showPicker, sofp: window.showOpenFilePicker };
          HTMLInputElement.prototype.click = function () { if (this.type === "file") return fill(this); return window.__fh.click.call(this); };
          HTMLInputElement.prototype.showPicker = function () { if (this.type === "file") return fill(this); return window.__fh.showPicker.call(this); };
          window.showOpenFilePicker = async () => { mark(); return [{ kind: "file", name: file.name, getFile: async () => make() }]; };
        } else if (!on && window.__fh) {
          HTMLInputElement.prototype.click = window.__fh.click;
          HTMLInputElement.prototype.showPicker = window.__fh.showPicker;
          if (window.__fh.sofp) window.showOpenFilePicker = window.__fh.sofp; else delete window.showOpenFilePicker;
          delete window.__fh;
        }
      },
    }).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e.message || e) }));
    return true;
  }
  if (!msg || !msg.formhandTrusted || !sender.tab) return;
  trusted(sender.tab.id, msg).then(reply, (e) => reply({ ok: false, error: String(e.message || e) }));
  return true;
});

// ---------- Fill password (popup button only) ----------
// The password lives in the macOS Keychain, service "Formhand – <site host>", account = the email on the page.
// The server reads and writes the Keychain; the password passes only between Keychain, server, this worker and
// the page. It is never part of an MCP tool result.

const serverRequests = new Map();
let serverSeq = 1;

function serverRequest(payload) {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      reject(new Error("The Formhand server is not connected. Start a Claude Code session that has the formhand MCP server."));
      return;
    }
    const reqId = serverSeq++;
    serverRequests.set(reqId, resolve);
    ws.send(JSON.stringify({ ...payload, reqId }));
    setTimeout(() => { if (serverRequests.delete(reqId)) reject(new Error("The server did not answer.")); }, 15000);
  });
}

function generatePassword(length = 20) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%^&*-_+=?"];
  const all = sets.join("");
  const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const p = sets.map((s) => s[rnd(s.length)]);
  while (p.length < length) p.push(all[rnd(all.length)]);
  for (let i = p.length - 1; i > 0; i--) { const j = rnd(i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  return p.join("");
}

async function fillPassword(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const service = `Formhand – ${new URL(tab.url).hostname}`;

  const [{ result: info }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
      const pw = [...document.querySelectorAll('input[type="password"]')].filter(vis);
      pw.forEach((e, i) => e.setAttribute("data-formhand-pw", String(i)));
      const em = [...document.querySelectorAll('input[type="email"], input[autocomplete="email"], input[autocomplete="username"], input[name*="email" i], input[id*="email" i], input[data-automation-id="email"]')]
        .find((e) => vis(e) && e.value);
      return { count: pw.length, email: em ? em.value.trim() : "" };
    },
  });
  if (!info.count) throw new Error("No password box on this page.");
  if (!info.email) throw new Error("No email on the page yet. Fill the email first.");

  const got = await serverRequest({ type: "get_password", service, account: info.email });
  if (got.error) throw new Error(got.error);
  let password = got.password;
  const reused = !!password;
  if (!password) {
    password = generatePassword();
    const saved = await serverRequest({ type: "save_password", service, account: info.email, password });
    if (!saved.ok) throw new Error(saved.error || "Could not save to Keychain.");
  }

  for (let i = 0; i < info.count; i++) {
    const [{ result: pt }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [i],
      func: (i) => {
        const e = document.querySelector(`[data-formhand-pw="${i}"]`);
        e.scrollIntoView({ block: "center", behavior: "instant" });
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
    });
    await trusted(tabId, { action: "click", ...pt });
    await trusted(tabId, { action: "selectAll" });
    await trusted(tabId, { action: "type", text: password });
  }
  return { ok: true, filled: info.count, service, reused };
}

// ---------- Helpers ----------

async function resolveTab(tabId) {
  if (tabId) return tabId;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) throw new Error("No active tab.");
  return tab.id;
}

// Site adapters: adapters/registry.json maps a URL pattern (regex) to an adapter file.
// Read on every command, so a new adapter works without reloading the extension.
async function adapterFiles() {
  try {
    const res = await fetch(chrome.runtime.getURL("adapters/registry.json"), { cache: "no-store" });
    return await res.json();
  } catch { return []; }
}

async function inject(tabId) {
  // content.js guards against running twice in the same frame. It must run before the adapters.
  await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] }).catch(() => {});
  const list = await adapterFiles();
  for (const f of await chrome.webNavigation.getAllFrames({ tabId }) || []) {
    const files = list.filter((a) => new RegExp(a.match, "i").test(f.url)).map((a) => `adapters/${a.file}`);
    if (!files.length) continue;
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [f.frameId] }, files }).catch(() => {});
  }
}

async function frames(tabId) {
  const list = await chrome.webNavigation.getAllFrames({ tabId });
  return (list || []).map((f) => f.frameId).sort((a, b) => a - b);
}

function sendToFrame(tabId, frameId, msg) {
  return chrome.tabs.sendMessage(tabId, msg, { frameId });
}

// Field and button ids are "<frameId>:<n>".
function splitId(id) {
  const [f, n] = String(id).split(":");
  if (n === undefined) throw new Error(`Bad id "${id}". Use the ids from get_form, like "0:12".`);
  return { frameId: Number(f), localId: n };
}

function waitForLoad(tabId) {
  return new Promise((resolve) => {
    const done = (id, info) => {
      if (id === tabId && info.status === "complete") { chrome.tabs.onUpdated.removeListener(done); resolve(); }
    };
    chrome.tabs.onUpdated.addListener(done);
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(done); resolve(); }, 30000);
  });
}

// ---------- Commands ----------

async function handle(cmd, args) {
  if (cmd === "list_tabs") {
    const tabs = await chrome.tabs.query({});
    return tabs.map((t) => ({ id: t.id, title: t.title, url: t.url, active: t.active }));
  }

  if (cmd === "open_url") {
    // With tabId: load the URL in that tab (no new tab). Without: open a new tab.
    const tab = args.tabId
      ? await chrome.tabs.update(args.tabId, { url: args.url, active: true })
      : await chrome.tabs.create({ url: args.url, active: true });
    await waitForLoad(tab.id);
    const t = await chrome.tabs.get(tab.id);
    return { tabId: t.id, title: t.title, url: t.url };
  }

  if (cmd === "close_tabs") {
    const ids = (args.tabIds || []).filter((n) => Number.isInteger(n));
    if (ids.length) await chrome.tabs.remove(ids);
    return { closed: ids.length };
  }

  if (cmd === "reload_extension") {
    setTimeout(() => chrome.runtime.reload(), 200);
    return { ok: true, note: "Reloading. Reload the job page too (or call get_form again after a page change) so the new code runs there." };
  }

  const tabId = await resolveTab(args.tabId);
  await inject(tabId);

  if (cmd === "get_form") {
    const tab = await chrome.tabs.get(tabId);
    const out = { tabId, title: tab.title, url: tab.url, fields: [], buttons: [], errors: [] };
    // Captcha frames are never read or clicked (the user solves captchas).
    const frameList = await chrome.webNavigation.getAllFrames({ tabId }) || [];
    const captcha = new Set(frameList.filter((f) => /captcha|challenges\.cloudflare|arkoselabs/i.test(f.url)).map((f) => f.frameId));
    if (captcha.size) out.captcha = "A captcha is on this page. Never click it; ask the user to solve it if it shows a challenge.";
    for (const frameId of await frames(tabId)) {
      if (captcha.has(frameId)) continue;
      let r;
      try { r = await sendToFrame(tabId, frameId, { cmd: "scan", includeHidden: !!args.includeHidden }); } catch { continue; }
      if (!r) continue;
      for (const f of r.fields) out.fields.push({ ...f, id: `${frameId}:${f.id}` });
      for (const b of r.buttons) out.buttons.push({ ...b, id: `${frameId}:${b.id}` });
      out.errors.push(...r.errors);
      if (r.info && Object.keys(r.info).length) Object.assign((out.info ||= {}), r.info);
      for (const a of r.adapters || []) if (!(out.adapters ||= []).includes(a)) out.adapters.push(a);
      if (frameId !== 0 && (r.fields.length || r.buttons.length)) (out.frames ||= []).push({ frameId, url: r.url });
    }
    return out;
  }

  if (cmd === "fill_fields") {
    const results = [];
    for (const { id, value } of args.fields) {
      try {
        const { frameId, localId } = splitId(id);
        const r = await sendToFrame(tabId, frameId, { cmd: "fill", id: localId, value });
        results.push({ id, ...r });
      } catch (e) {
        results.push({ id, ok: false, error: String(e.message || e) });
      }
    }
    return results;
  }

  if (cmd === "upload_file") {
    const { frameId, localId } = splitId(args.id);
    return sendToFrame(tabId, frameId, { cmd: "upload", id: localId, name: args.name, mime: args.mime, data: args.data });
  }

  if (cmd === "click") {
    const { frameId, localId } = splitId(args.id);
    return sendToFrame(tabId, frameId, { cmd: "click", id: localId, confirmSubmit: !!args.confirmSubmit });
  }

  if (cmd === "inspect") {
    return sendToFrame(tabId, args.frameId || 0, { cmd: "inspect", selector: args.selector, limit: args.limit || 10, maxHtml: args.maxHtml || 600 });
  }

  if (cmd === "get_text") {
    return sendToFrame(tabId, 0, { cmd: "text", maxChars: args.maxChars || 20000 });
  }

  throw new Error(`Unknown command: ${cmd}`);
}
