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

const empty = () => ({ basics: {}, searchPlan: null, scoring: null, answers: [], rules: [] });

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
