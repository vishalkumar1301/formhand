// The user's own data, kept on their computer in me/ (never committed: only me/README.md is in git).
//   me/profile.json          – basics, scoring settings, and every answer saved while applying.
//   me/experience-bank.md    – every point about every job; resumes and score_job are built from it.
//   me/resumes/<date>-<company>-<role>/ – one tailored resume per job.
// The profile grows step by step: onboarding asks only the basics; each new form question is asked once
// while applying, then saved here so it is never asked again.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ME_DIR = path.join(ROOT, "me");
export const PROFILE_PATH = path.join(ME_DIR, "profile.json");
export const BANK_PATH = path.join(ME_DIR, "experience-bank.md");
export const RESUMES_DIR = path.join(ME_DIR, "resumes");
// Single resume mode: the text of basics.resumePath, which score_job reads in place of the bank.
export const RESUME_TEXT_PATH = path.join(ME_DIR, "resume.txt");

// The basics onboarding asks for. Everything else is asked when a form first needs it.
export const BASICS = {
  firstName: "First name",
  lastName: "Last name",
  email: "Email used for job applications",
  phone: "Phone number",
  location: "City, province/state, country (e.g. Toronto, Ontario, Canada)",
  linkedin: "LinkedIn profile URL (or 'none')",
  resumePath: "Absolute path of the resume PDF to upload",
  workAuthorization: "Countries where they may work without sponsorship (e.g. Canada)",
};
// The job titles to search are not a basic: they are searchPlan.profiles (asked in the "how to apply" step).

// How the user wants to find jobs: which job profiles (titles) to search, on which sources, and how many
// jobs to apply to per source and per profile in one run. Default: 10.
export const DEFAULT_PER_RUN = 10;
const emptyPlan = () => ({ profiles: [], sources: [], perSourcePerProfile: DEFAULT_PER_RUN, notes: "" });

const empty = () => ({ basics: {}, searchPlan: null, scoring: null, resumeMode: null, adapters: {}, answers: [], rules: [] });

// Resume and scoring adapters: strategy files (markdown) that say how to tailor a resume and how to score a job.
// Shared ones live in resume-adapters/ and scoring-adapters/ (in git); private ones in me/resume-adapters/ and
// me/scoring-adapters/. Each shared folder's AGENTS.md names the repo default. The user's own pick is saved
// here (adapters.resume / adapters.scoring, a path relative to the Formhand folder) and wins over the default.
export const ADAPTER_DIRS = {
  resume: ["resume-adapters", "me/resume-adapters"],
  scoring: ["scoring-adapters", "me/scoring-adapters"],
};
export const DEFAULT_ADAPTERS = { resume: "resume-adapters/tech-ats.md", scoring: "scoring-adapters/tech-terms.md" };

const listAdapters = (kind) =>
  ADAPTER_DIRS[kind].flatMap((d) => {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => f.endsWith(".md") && !["AGENTS.md", "CLAUDE.md"].includes(f)).map((f) => `${d}/${f}`);
  });

export function adaptersSummary(p = loadProfile()) {
  const out = {};
  for (const kind of Object.keys(ADAPTER_DIRS)) {
    const chosen = p.adapters?.[kind];
    const ok = chosen && fs.existsSync(path.join(ROOT, chosen));
    out[kind] = { inUse: ok ? chosen : DEFAULT_ADAPTERS[kind], chosenByUser: !!ok, available: listAdapters(kind) };
  }
  return out;
}

export function setAdapter(kind, file) {
  if (!ADAPTER_DIRS[kind]) throw new Error(`Unknown adapter kind "${kind}". Use "resume" or "scoring".`);
  const rel = path.posix.normalize(file.replace(/^\.?\//, "")); // no "../" tricks out of the folder
  if (!ADAPTER_DIRS[kind].some((d) => rel.startsWith(d + "/")) || !rel.endsWith(".md")) {
    throw new Error(`A ${kind} adapter is a .md file in ${ADAPTER_DIRS[kind].join(" or ")}.`);
  }
  if (!fs.existsSync(path.join(ROOT, rel))) throw new Error(`No file at ${rel}. Write the adapter first.`);
  const p = loadProfile();
  p.adapters = { ...(p.adapters || {}), [kind]: rel };
  write(p);
  return { adapters: adaptersSummary(p) };
}

export function loadProfile() {
  if (!fs.existsSync(PROFILE_PATH)) return empty();
  return { ...empty(), ...JSON.parse(fs.readFileSync(PROFILE_PATH, "utf8")) };
}

function write(p) {
  fs.mkdirSync(ME_DIR, { recursive: true });
  fs.writeFileSync(PROFILE_PATH, JSON.stringify(p, null, 2) + "\n");
}

export function missingBasics(p = loadProfile()) {
  return Object.keys(BASICS).filter((k) => !String(p.basics[k] ?? "").trim());
}

export function profileSummary() {
  const p = loadProfile();
  const missing = missingBasics(p);
  return {
    onboarded: missing.length === 0 && !!p.searchPlan,
    missingBasics: Object.fromEntries(missing.map((k) => [k, BASICS[k]])),
    hasSearchPlan: !!p.searchPlan,
    basics: p.basics,
    searchPlan: p.searchPlan,
    scoring: p.scoring,
    resumeMode: p.resumeMode, // the last choice; ask again at the start of each session
    adapters: adaptersSummary(p), // the resume and scoring adapters in use, and the ones available
    hasExperienceBank: fs.existsSync(BANK_PATH),
    experienceBankPath: BANK_PATH,
    resumesDir: RESUMES_DIR,
    guidesDir: path.join(ROOT, "guides"),
    resumeTemplate: path.join(ROOT, "templates", "resume.tex"),
    answers: p.answers,
    rules: p.rules,
    profilePath: PROFILE_PATH,
  };
}

export function saveBasics(values) {
  const p = loadProfile();
  for (const [k, v] of Object.entries(values)) {
    if (!(k in BASICS)) throw new Error(`Unknown basic "${k}". Known: ${Object.keys(BASICS).join(", ")}. Save other things with save_answer.`);
    p.basics[k] = v;
  }
  write(p);
  return { saved: Object.keys(values), missingBasics: missingBasics(p) };
}

// One answer per question: saving the same question again replaces the old answer.
export function saveAnswer(question, answer, note) {
  const p = loadProfile();
  const key = question.trim().toLowerCase();
  const date = new Date().toISOString().slice(0, 10);
  const entry = { question: question.trim(), answer, ...(note ? { note } : {}), saved: date };
  const i = p.answers.findIndex((a) => a.question.toLowerCase() === key);
  if (i >= 0) p.answers[i] = entry; else p.answers.push(entry);
  write(p);
  return { saved: entry, totalAnswers: p.answers.length };
}

// A standing rule from the user, e.g. "never apply to agencies" or "skip jobs below 60".
export function saveRule(rule) {
  const p = loadProfile();
  p.rules.push({ rule: rule.trim(), saved: new Date().toISOString().slice(0, 10) });
  write(p);
  return { rules: p.rules };
}

// Replaces only the parts given; the rest of the plan stays.
export function saveSearchPlan(plan) {
  const p = loadProfile();
  p.searchPlan = { ...emptyPlan(), ...(p.searchPlan || {}), ...plan };
  write(p);
  return { searchPlan: p.searchPlan };
}

export function saveScoring(s) {
  const p = loadProfile();
  p.scoring = { ...(p.scoring || {}), ...s };
  write(p);
  return { scoring: p.scoring };
}

const pdfTime = (p) => {
  const f = p.basics.resumePath;
  return f && fs.existsSync(f) ? fs.statSync(f).mtime.toISOString() : null;
};

// The resume mode the user picks at the start of each session:
//   "tailored" – a new resume for each job, from the experience bank; score_job scores against the bank.
//   "single"   – upload basics.resumePath to every job; score_job scores against that resume's text.
// In single mode, resumeText is the PDF's text (Claude reads the PDF). It is needed the first time, and again
// when the PDF changes.
export function setResumeMode(mode, resumeText) {
  const p = loadProfile();
  const chosen = new Date().toISOString().slice(0, 10);
  if (mode === "single") {
    const pdfModified = pdfTime(p);
    if (!pdfModified) throw new Error(`No resume PDF at basics.resumePath (${p.basics.resumePath || "not set"}). Save it with save_basics first.`);
    if (resumeText && resumeText.trim()) {
      fs.mkdirSync(ME_DIR, { recursive: true });
      fs.writeFileSync(RESUME_TEXT_PATH, resumeText.trim() + "\n");
      p.resumeMode = { mode, chosen, pdfModified };
    } else {
      const old = p.resumeMode;
      if (!fs.existsSync(RESUME_TEXT_PATH) || !old || old.pdfModified !== pdfModified) {
        throw new Error(`Read the resume PDF (${p.basics.resumePath}) and pass its full text as resumeText: ${fs.existsSync(RESUME_TEXT_PATH) ? "the PDF changed since its text was saved" : "no saved text yet"}.`);
      }
      p.resumeMode = { ...old, mode, chosen };
    }
  } else {
    p.resumeMode = { ...(p.resumeMode || {}), mode, chosen };
  }
  write(p);
  return { resumeMode: p.resumeMode, scoresAgainst: mode === "single" ? RESUME_TEXT_PATH : BANK_PATH };
}

// What score_job compares a job with: the resume text in single mode, else the experience bank.
export function scoringSource() {
  const p = loadProfile();
  if (p.resumeMode?.mode !== "single") return { against: "experience bank", path: BANK_PATH };
  if (!fs.existsSync(RESUME_TEXT_PATH) || p.resumeMode.pdfModified !== pdfTime(p)) {
    throw new Error("Single resume mode: the resume PDF changed or its text is missing. Read the PDF and call set_resume_mode again with resumeText.");
  }
  return { against: "resume", path: RESUME_TEXT_PATH };
}
