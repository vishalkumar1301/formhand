// Formhand MCP server.
// Claude Code <-> (stdio MCP) <-> this server <-> (WebSocket 127.0.0.1:8765) <-> Formhand Chrome extension.
// Never write to stdout: stdout is the MCP channel. Log with console.error.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WebSocketServer } from "ws";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { scoreJob } from "./score.js";
import { BASICS, profileSummary, saveBasics, saveAnswer, saveRule, saveScoring, saveSearchPlan, setResumeMode } from "./profile.js";

const PORT = Number(process.env.FORMHAND_PORT || 8765);
const TIMEOUT_MS = 120000; // real clicks take ~1-2 s each; long forms need time

// ---------- Bridge to the extension ----------

let ext = null; // the connected extension socket
let nextId = 1;
const pending = new Map(); // id -> { resolve, reject, timer }

// Only one server can hold the port. When a second Claude Code session starts its own Formhand server (or an old
// session is still running), the port is busy: keep retrying instead of giving up, so this server takes over as soon
// as the other one exits. Until then, tool calls say why they can't reach the extension.
let portBusy = false;
const RETRY_MS = 5000;
const EXTENSION_ORIGIN = "chrome-extension://akfihlgfglkifejhphkgdooinbkpagco";

function listen() {
  const wss = new WebSocketServer({
    host: "127.0.0.1",
    port: PORT,
    // Only the Formhand extension may connect: not web pages (they cannot fake the Origin header), and not
    // other Chrome extensions (they could read Fill password's Keychain items). The ID comes from "key" in
    // extension/manifest.json, so it is the same for everyone. Keep the two in step.
    verifyClient: ({ origin }) => origin === EXTENSION_ORIGIN,
  });
  wss.on("listening", () => {
    if (portBusy) console.error(`[formhand] port ${PORT} is free again: listening`);
    portBusy = false;
  });
  wss.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      if (!portBusy) console.error(`[formhand] port ${PORT} is in use (another Formhand server, e.g. another Claude Code session): retrying every ${RETRY_MS / 1000} s`);
      portBusy = true;
      try { wss.close(); } catch { /* not listening */ }
      setTimeout(listen, RETRY_MS);
      return;
    }
    console.error(`[formhand] WebSocket server error: ${err.message}`);
  });
  wss.on("connection", onConnection);
}

function onConnection(socket) {
  if (ext) ext.close();
  ext = socket;
  console.error("[formhand] extension connected");
  socket.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "pong") return;
    // Keychain requests from the extension's "Fill password" button. Never logged, never sent to MCP.
    if (msg.type === "get_password" || msg.type === "save_password") {
      keychain(msg).then((res) => socket.send(JSON.stringify({ type: "server_result", reqId: msg.reqId, ...res })));
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error));
    else p.resolve(msg.result);
  });
  socket.on("close", () => {
    if (ext === socket) ext = null;
    console.error("[formhand] extension disconnected");
  });
}

listen();

// macOS Keychain (generic passwords): service "Formhand – <host>", account = email.
function keychain(msg) {
  return new Promise((resolve) => {
    if (typeof msg.service !== "string" || !msg.service.startsWith("Formhand – ") || typeof msg.account !== "string" || !msg.account) {
      resolve({ ok: false, error: "Bad Keychain request." });
      return;
    }
    if (msg.type === "get_password") {
      execFile("security", ["find-generic-password", "-a", msg.account, "-s", msg.service, "-w"], (err, stdout) => {
        if (err) resolve(err.code === 44 ? { ok: true, password: null } : { ok: false, error: "Keychain read failed." });
        else resolve({ ok: true, password: stdout.replace(/\n$/, "") });
      });
    } else {
      if (typeof msg.password !== "string" || msg.password.length < 12) { resolve({ ok: false, error: "Bad password." }); return; }
      execFile("security", ["add-generic-password", "-a", msg.account, "-s", msg.service, "-w", msg.password, "-U"], (err) => {
        resolve(err ? { ok: false, error: "Keychain save failed." } : { ok: true });
      });
    }
  });
}

// Ping keeps the extension's service worker awake.
setInterval(() => {
  if (ext && ext.readyState === 1) ext.send(JSON.stringify({ type: "ping" }));
}, 20000);

function call(cmd, args = {}) {
  return new Promise((resolve, reject) => {
    if (!ext || ext.readyState !== 1) {
      reject(new Error(portBusy
        ? `The Formhand extension is not connected to this session: port ${PORT} is held by another Formhand server (another Claude Code session?). Close that session; this one takes over within ${RETRY_MS / 1000} s.`
        : "The Formhand extension is not connected. Check that Chrome is open and the extension is loaded and on."));
      return;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timed out after ${TIMEOUT_MS / 1000}s waiting for the extension (${cmd}).`));
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    ext.send(JSON.stringify({ id, cmd, args }));
  });
}

const ok = (data) => ({ content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 1) }] });
const fail = (err) => ({ isError: true, content: [{ type: "text", text: String(err.message || err) }] });
const run = (fn) => async (args) => { try { return ok(await fn(args)); } catch (e) { return fail(e); } };

// ---------- MCP tools ----------

// Sent to the client when it connects, so Claude knows how to onboard the user and how to apply.
const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const INSTRUCTIONS = fs.readFileSync(new URL("./instructions.md", import.meta.url), "utf8").replaceAll("{{ROOT}}", ROOT_DIR);

const server = new McpServer({ name: "formhand", version: "0.2.0" }, { instructions: INSTRUCTIONS });
const tabId = z.number().int().optional().describe("Chrome tab id from list_tabs. Default: the active tab.");

// ---------- The user's profile (me/profile.json): built step by step ----------

server.tool(
  "get_profile",
  "Call this first in every session. Returns whether onboarding is done, the basics still missing, the saved answers to form questions, the user's standing rules, and the scoring setup. Use the saved answers to fill forms; ask the user only for what is not there.",
  {},
  run(() => profileSummary()),
);

server.tool(
  "save_basics",
  `Save onboarding basics. Keys: ${Object.keys(BASICS).join(", ")}.`,
  { values: z.record(z.string()).describe("e.g. { \"firstName\": \"Sam\", \"email\": \"sam@example.com\" }") },
  run(({ values }) => saveBasics(values)),
);

server.tool(
  "save_answer",
  "Save the user's answer to a form question, so it is never asked again (e.g. \"Will you require visa sponsorship?\" → \"No\", \"Expected salary\" → \"120000\"). Use the question's general wording, not one company's. Saving the same question again replaces the answer.",
  { question: z.string(), answer: z.string(), note: z.string().optional().describe("When to use it, e.g. \"for roles in Canada\".") },
  run(({ question, answer, note }) => saveAnswer(question, answer, note)),
);

server.tool(
  "save_search_plan",
  "Save how the user wants to find jobs (onboarding, or whenever they want to change it). Only the parts given are replaced. profiles: the job profiles to search, e.g. [\"Senior Full Stack Developer\", \"Frontend Developer\"]. sources: where to look, in order, e.g. [{ \"name\": \"LinkedIn saved jobs\" }, { \"name\": \"LinkedIn search\", \"filters\": \"past 24 hours, Toronto + remote\" }, { \"name\": \"Indeed\", \"url\": \"https://ca.indeed.com\" }]. perSourcePerProfile: how many jobs to apply to per source and per profile in one run (default 10).",
  {
    profiles: z.array(z.string()).optional(),
    sources: z.array(z.object({
      name: z.string(),
      url: z.string().optional(),
      filters: z.string().optional().describe("e.g. \"past 24 hours, Easy Apply only, remote\""),
    })).optional(),
    perSourcePerProfile: z.number().int().min(1).optional(),
    notes: z.string().optional(),
  },
  run((plan) => saveSearchPlan(plan)),
);

server.tool(
  "save_rule",
  "Save a standing rule the user gives about applying, e.g. \"skip recruiting agencies\" or \"always ask before submitting\". Follow every saved rule.",
  { rule: z.string() },
  run(({ rule }) => saveRule(rule)),
);

server.tool(
  "save_scoring",
  "Save the settings score_job uses (after the experience bank is written). careerStart: first job's start date (YYYY-MM-DD). careerEnd: last day of the latest job, or empty if still working. myLanguages: the user's main languages from this list: C#, .NET, TypeScript, JavaScript, Node.js, Java, Spring, Python, Go, Ruby/Rails, Scala, Kotlin, C++, Rust, PHP. coreStack: two groups of score terms; a job naming terms from both gets full core marks (e.g. [[\"Python\"], [\"React\", \"TypeScript\"]]). localAreas: regex of acceptable job locations (e.g. \"remote|toronto|ontario|canada$\").",
  {
    careerStart: z.string().optional(),
    careerEnd: z.string().optional(),
    myLanguages: z.array(z.string()).optional(),
    coreStack: z.array(z.array(z.string())).length(2).optional(),
    localAreas: z.string().optional(),
  },
  run((s) => saveScoring(s)),
);

server.tool(
  "set_resume_mode",
  "Save the resume mode the user picks at the start of each session. \"tailored\": a new resume per job from the experience bank; score_job scores against the bank. \"single\": upload basics.resumePath to every job; score_job scores against that resume. For \"single\", pass resumeText (the resume PDF's full text, read by you) the first time and whenever the PDF changed; the tool says when it needs it.",
  {
    mode: z.enum(["tailored", "single"]),
    resumeText: z.string().optional(),
  },
  run(({ mode, resumeText }) => setResumeMode(mode, resumeText)),
);

server.tool(
  "list_tabs",
  "List the open Chrome tabs (id, title, url, active).",
  {},
  run(() => call("list_tabs")),
);

server.tool(
  "open_url",
  "Open a URL and wait for it to load. With tabId, load it in that tab (reuse one tab while browsing jobs); without, open a new tab. Returns the tab id.",
  { url: z.string().url(), tabId: z.number().int().optional() },
  run(({ url, tabId: t }) => call("open_url", { url, tabId: t })),
);

server.tool(
  "close_tabs",
  "Close Chrome tabs by id (from open_url or list_tabs). Close the job's tabs after applying or skipping it; never close tabs the user opened.",
  { tabIds: z.array(z.number().int()).min(1) },
  run(({ tabIds }) => call("close_tabs", { tabIds })),
);

server.tool(
  "get_form",
  "Read the form on the page, in all frames: each field (id, label, type, required, current value, options), the buttons, and the error messages. Use the field and button ids with fill_fields, upload_file and click. Ids stay the same until the page reloads.",
  { tabId, includeHidden: z.boolean().optional().describe("Also list hidden fields (file inputs are always listed).") },
  run((a) => call("get_form", a)),
);

server.tool(
  "fill_fields",
  "Fill fields by id. value is a string for text, textarea, select, radio group and combobox (the option's label), and true/false for a checkbox. Returns each field's value after the fill.",
  {
    tabId,
    fields: z.array(z.object({
      id: z.string().describe("Field id from get_form, e.g. \"0:12\"."),
      value: z.union([z.string(), z.boolean()]),
    })).min(1),
  },
  run((a) => call("fill_fields", a)),
);

server.tool(
  "upload_file",
  "Attach a local file (for example the resume PDF from the profile) to a file input from get_form.",
  {
    tabId,
    id: z.string().describe("Id of a field of type \"file\"."),
    path: z.string().describe("Absolute path of the local file."),
  },
  run(async ({ tabId: t, id, path: p }) => {
    const abs = path.resolve(p);
    const data = fs.readFileSync(abs).toString("base64");
    const ext = path.extname(abs).toLowerCase();
    const mime = { ".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".doc": "application/msword", ".txt": "text/plain" }[ext] || "application/octet-stream";
    return call("upload_file", { tabId: t, id, name: path.basename(abs), mime, data });
  }),
);

server.tool(
  "click",
  "Click a button or link by id from get_form. A button whose text says Submit is refused unless confirmSubmit is true: set it only when the instructions allow the submit (the user said yes, or every answer came from the profile and the user allowed auto-submit).",
  { tabId, id: z.string(), confirmSubmit: z.boolean().optional() },
  run((a) => call("click", a)),
);

server.tool(
  "get_text",
  "Read the visible text of the page (top frame), for example a job description. Long pages are cut at maxChars.",
  { tabId, maxChars: z.number().int().optional().describe("Default 20000.") },
  run((a) => call("get_text", a)),
);

server.tool(
  "inspect",
  "Look at the page's HTML structure, to write or fix a site adapter. Returns the elements matching a CSS selector: tag, key attributes (id, class, role, data-*, aria-*), text and the start of the HTML.",
  {
    tabId,
    selector: z.string().describe("CSS selector, e.g. \"li[data-occludable-job-id]\"."),
    frameId: z.number().int().optional().describe("Frame to look in. Default 0 (top frame)."),
    limit: z.number().int().optional().describe("Max elements. Default 10."),
    maxHtml: z.number().int().optional().describe("Max HTML characters per element. Default 600."),
  },
  run((a) => call("inspect", a)),
);

server.tool(
  "score_job",
  "Score a job 0–100 against the user's experience bank (me/experience-bank.md), or in single resume mode against their resume (me/resume.txt). Apply at 50+, skip below (unless the user's rules say another number). Give a tabId (the job page: a board adapter such as LinkedIn supplies the description) or pass title + description yourself. Returns the score, its parts, matched skills, gaps and flags.",
  {
    tabId,
    title: z.string().optional(),
    description: z.string().optional(),
    location: z.string().optional(),
  },
  run(async ({ tabId: t, title, description, location }) => {
    let job = { title, description, location };
    if (!description) {
      // The job description often loads a moment after the page: wait for it (up to about 6 s).
      let j = null;
      for (let i = 0; i < 4; i++) {
        const form = await call("get_form", { tabId: t });
        j = form.info && form.info.job;
        if (j && j.description && (j.description.length > 300 || j.description.startsWith("(sent earlier"))) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (j && j.description && !j.description.startsWith("(sent earlier")) job = { title: j.title, description: j.description, location: j.location || "" };
      else {
        const page = await call("get_text", { tabId: t, maxChars: 30000 });
        job = { title: page.title, description: page.text, location: "" };
      }
    }
    if (!job.description) throw new Error("No job description found on the page. Pass description yourself.");
    return { title: job.title, company: undefined, ...scoreJob(job) };
  }),
);

// Unsave jobs from LinkedIn's saved list (one call, not a page visit per job).
// Opens the saved list, and for each title: "More options for <title>" → "Unsave" (the menu items come from the
// linkedin adapter's buttons()). A title that appears more than once unsaves the first match per call.
const SAVED_URL = "https://www.linkedin.com/my-items/saved-jobs/";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function findButton(t, text, tries = 8) {
  const want = text.toLowerCase();
  for (let i = 0; i < tries; i++) {
    const form = await call("get_form", { tabId: t });
    const b = (form.buttons || []).find((x) => (x.text || "").toLowerCase() === want);
    if (b) return { b, form };
    await pause(400);
  }
  return { b: null };
}
server.tool(
  "linkedin_unsave",
  "Unsave jobs on LinkedIn from the saved-jobs list, by job title as the list shows it (e.g. \"Software Engineer, AI\"). Opens the list in its own tab (or uses tabId), unsaves each title, and closes the tab it opened. Returns each title's result and what is still saved.",
  { titles: z.array(z.string()).min(1), tabId: z.number().int().optional() },
  run(async ({ titles, tabId: given }) => {
    const opened = await call("open_url", given ? { url: SAVED_URL, tabId: given } : { url: SAVED_URL });
    const t = opened.tabId;
    const results = [];
    try {
      for (const title of titles) {
        const more = await findButton(t, `More options for ${title}`);
        if (!more.b) { results.push({ title, ok: false, error: "Not in the saved list" }); continue; }
        await call("click", { tabId: t, id: more.b.id });
        const un = await findButton(t, "Unsave");
        if (!un.b) { results.push({ title, ok: false, error: "The Unsave menu item did not appear" }); continue; }
        await call("click", { tabId: t, id: un.b.id });
        let done = false;
        for (let i = 0; i < 8 && !done; i++) {
          await pause(400);
          const f = await call("get_form", { tabId: t });
          done = !(f.buttons || []).some((x) => (x.text || "").toLowerCase() === `more options for ${title}`.toLowerCase());
        }
        results.push({ title, ok: done, ...(done ? {} : { error: "Still in the list after Unsave" }) });
      }
      const last = await call("get_form", { tabId: t });
      const stillSaved = (last.buttons || []).map((x) => x.text || "").filter((s) => s.startsWith("More options for ")).map((s) => s.slice(17));
      return { results, stillSaved };
    } finally {
      if (!given) await call("close_tabs", { tabIds: [t] }).catch(() => {});
    }
  }),
);

server.tool(
  "reload_extension",
  "Reload the Formhand extension after its code changed (content.js, background.js, manifest). New or edited adapter files and registry.json do not need this: they are injected on every command. The extension reconnects within a few seconds.",
  {},
  run(() => call("reload_extension")),
);

await server.connect(new StdioServerTransport());
console.error(`[formhand] MCP server running; waiting for the extension on ws://127.0.0.1:${PORT}`);
