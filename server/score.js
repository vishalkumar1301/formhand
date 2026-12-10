// Formhand job score: scores a job description 0–100 against your experience bank (a text or markdown
// file with your skills and work history), or in single resume mode against your one resume's text:
//   skills (70%)     – each tech term the job names, weighted by how often it appears and whether it is in the
//                      must-have part (x2) or the nice-to-have part (x0.5); matched if the bank has it.
//   core stack (30%) – the two term groups in config.coreStack; a job that names both = full marks.
//   then x years factor (years asked vs your years), x role factor (role types outside your profile),
//   and x must-have factor (each must-have skill you lack).
// Apply at 50 or more; skip below 50.
//
// Settings come from the "scoring" part of me/profile.json (set during onboarding with save_scoring),
// and the bank is me/experience-bank.md. See profile.js.

import fs from "node:fs";
import { loadProfile, scoringSource } from "./profile.js";

function loadConfig() {
  const c = loadProfile().scoring;
  if (!c || !c.careerStart) {
    throw new Error("Scoring is not set up yet. Run the scoring step of onboarding (save_scoring and me/experience-bank.md), or skip score_job and judge the job with the user.");
  }
  const src = scoringSource();
  if (!fs.existsSync(src.path)) throw new Error(`No experience bank at ${src.path}. Build it with the user first (guides/experience-bank.md).`);
  return {
    against: src.against,
    bankPath: src.path,
    careerStart: new Date(c.careerStart),
    careerEnd: c.careerEnd ? new Date(c.careerEnd) : new Date(), // empty = still working: count to today
    coreStack: c.coreStack || [[], []],
    myLanguages: c.myLanguages || [],
    localAreas: new RegExp(c.localAreas || "remote", "i"),
  };
}

// One regex per term, tested against both the job and the bank. A term the bank does not match is a gap.
const TERMS = {
  "C#": /c#|\bc sharp\b/i,
  ".NET": /\.net\b|\bdotnet\b/i,
  "ASP.NET": /asp\.net/i,
  "Entity Framework": /entity framework|\bef core\b/i,
  "LINQ": /\blinq\b/i,
  "Blazor": /\bblazor\b/i,
  "Dapper": /\bdapper\b/i,
  "TypeScript": /\btypescript\b/i,
  "JavaScript": /\bjavascript\b/i,
  "Node.js": /\bnode(\.js|js)?\b/i,
  "React": /\breact(\.js|js)?\b/i,
  "Next.js": /\bnext\.js\b|\bnextjs\b/i,
  "Angular": /\bangular\b/i,
  "Vue.js": /\bvue(\.js|js)?\b/i,
  "HTML/CSS": /\bhtml5?\b|\bcss3?\b/i,
  "Tailwind": /\btailwind\b/i,
  "SQL": /\bsql\b/i,
  "SQL Server": /sql server|\bmssql\b|t-sql/i,
  "PostgreSQL": /\bpostgres(ql)?\b/i,
  "MySQL": /\bmysql\b/i,
  "MongoDB": /\bmongo(db)?\b/i,
  "Redis": /\bredis\b/i,
  "REST APIs": /\brest(ful)?\b/i,
  "GraphQL": /\bgraphql\b/i,
  "Microservices": /micro-?services?/i,
  "NServiceBus / messaging": /nservicebus|message[- ]based|message (queue|broker)s?|service bus/i,
  "RabbitMQ": /\brabbitmq\b/i,
  "Kafka": /\bkafka\b/i,
  "Event sourcing / CQRS / DDD": /event[- ]sourc|\bcqrs\b|domain[- ]driven|\bddd\b/i,
  "AWS": /\baws\b|amazon web services/i,
  "Azure": /\bazure\b/i,
  "GCP": /\bgcp\b|google cloud/i,
  "Docker": /\bdocker\b|containeri[sz]/i,
  "Kubernetes": /\bkubernetes\b|\bk8s\b/i,
  "Terraform": /\bterraform\b/i,
  "CI/CD": /ci\/cd|continuous (integration|delivery|deployment)|pipelines?\b/i,
  "Git": /\bgit\b|github|gitlab|bitbucket/i,
  "Unit testing": /unit test|automated test|\bjest\b|\bnunit\b|\bxunit\b|test[- ]driven|\btdd\b/i,
  "Agile/Scrum": /\bagile\b|\bscrum\b/i,
  "OAuth": /\boauth/i,
  "JWT": /\bjwt\b/i,
  "Feature flags": /feature flag/i,
  "Monitoring/observability": /grafana|observability|monitoring|dashboards?/i,
  "Splunk": /\bsplunk\b/i,
  "ServiceNow": /\bservicenow\b/i,
  "Java": /\bjava\b(?!script)/i,
  "Spring": /\bspring( boot)?\b/i,
  "Hibernate/JPA": /\bhibernate\b|\bjpa\b/i,
  "Python": /\bpython\b/i,
  "Go": /\bgolang\b/i,
  "Ruby/Rails": /\bruby\b|\brails\b/i,
  "PHP": /\bphp\b/i,
  "C++": /c\+\+/i,
  "Rust": /\brust\b/i,
  "Scala": /\bscala\b/i,
  "Kotlin": /\bkotlin\b/i,
  "Swift/iOS": /\bswift\b|\bios\b/i,
  "Android": /\bandroid\b/i,
  "Snowflake": /\bsnowflake\b/i,
  "Spark/Databricks": /\bspark\b|databricks/i,
  "ML frameworks": /pytorch|tensorflow|scikit|machine learning|\bml\b/i,
  "LLMs / GenAI": /\bllms?\b|generative ai|\bgenai\b|large language model|\bagents?\b|\brag\b/i,
  "AI-assisted coding": /copilot|claude|cursor|ai[- ]assisted|ai coding|ai tools|ai-powered/i,
  "Search engines (Elasticsearch, OpenSearch, Solr)": /elasticsearch|opensearch|\bsolr\b|\blucene\b|algolia/i,
  "Search relevance (BM25, ranking)": /\bbm25\b|relevance tuning|ranking systems?|search relevance/i,
  "Embeddings / vector search": /embeddings?|vector (search|retrieval|database|db)|semantic search|pinecone|pgvector/i,
  "Data pipelines (ETL)": /\betl\b|data pipelines?|airflow|\bdbt\b/i,
  "Serverless (Lambda)": /serverless|\blambda\b/i,
  "Infrastructure as Code": /infrastructure as code|\biac\b|cloudformation|\bcdk\b|pulumi/i,
  "Figma": /\bfigma\b/i,
  "BigQuery": /\bbigquery\b/i,
};


const MUST_START = /(requirements|(?<!not )required\b|what you('|’)ll bring|qualifications|must[- ]haves?|what you('|’)ll need|what you need|what we('|’)re looking for|you have|you bring|about you|skills and experience|minimum)/i;
const NICE_START = /(nice[- ]to[- ]haves?|bonus|preferred|assets?\b|plus\b|stand out|would be great|good to have|help you succeed|not required)/i;
// Stack lists ("technologies we work with", "our stack") describe the team, not requirements: count them as "other".
const END_START = /(benefits|what we offer|perks|compensation|salary|about us|why join|equal opportunity|technologies we (commonly )?(work|use)|our (tech )?stack|tech stack)/i;

function sections(text) {
  // Split into must / nice / other by the first heading-like match of each kind, in order of appearance.
  const marks = [];
  for (const [kind, re] of [["must", MUST_START], ["nice", NICE_START], ["end", END_START]]) {
    const g = new RegExp(re.source, "gi");
    let m;
    while ((m = g.exec(text))) marks.push({ kind, at: m.index });
  }
  marks.sort((a, b) => a.at - b.at);
  const out = { must: "", nice: "", other: "" };
  let kind = "other", from = 0;
  for (const mk of marks) {
    const chunk = text.slice(from, mk.at);
    out[kind === "end" ? "other" : kind] += chunk;
    kind = mk.kind; from = mk.at;
  }
  out[kind === "end" ? "other" : kind] += text.slice(from);
  return out;
}

const count = (re, s) => (s.match(new RegExp(re.source, "gi")) || []).length;

function yearsAsked(text) {
  const nums = [...text.matchAll(/(\d{1,2})\s*\+?\s*(?:or more\s*|plus\s*)?years?/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n <= 25);
  return nums.length ? Math.max(...nums) : null;
}

export function scoreJob({ title = "", description = "", location = "" }, config = loadConfig()) {
  const bankText = fs.readFileSync(config.bankPath, "utf8");
  const text = `${title}\n${description}`;
  const sec = sections(description);
  const matched = [], missing = [];
  let have = 0, total = 0;

  // When the must-have part names one of your languages, other languages there are alternatives
  // ("Java, C#, Python or Go"): treat them as nice-to-have, not must-have.
  const ALL_LANGS = ["C#", ".NET", "TypeScript", "JavaScript", "Node.js", "Java", "Spring", "Hibernate/JPA", "Python", "Go", "Ruby/Rails", "Scala", "Kotlin", "C++", "Rust", "PHP"];
  const OTHER_LANGS = new Set(ALL_LANGS.filter((n) => !config.myLanguages.includes(n)));
  const hisLangInMust = config.myLanguages.some((n) => TERMS[n] && TERMS[n].test(sec.must));
  // A language asked for strongly ("strong proficiency in core Java", "7+ years of Java") stays a must-have.
  // The window stops at "." "," ";" so a language inside a list ("..., .NET Core (C#), Python") does not count.
  const strong = (re) => new RegExp(`((strong|deep|expert|proficien)\\w*[^.,;]{0,30}|\\bcore\\s+|\\d+\\+?\\s*years?[^.,;]{0,25})(${re.source})`, "i").test(sec.must);

  for (const [name, re] of Object.entries(TERMS)) {
    const c = { must: count(re, sec.must), nice: count(re, sec.nice), other: count(re, sec.other) + count(re, title) };
    if (hisLangInMust && OTHER_LANGS.has(name) && !strong(re)) { c.nice += c.must; c.must = 0; }
    if (!c.must && !c.nice && !c.other) continue;
    const w = 2 * Math.min(c.must, 3) + 0.5 * Math.min(c.nice, 3) + Math.min(c.other, 3);
    total += w;
    const inBank = re.test(bankText);
    if (inBank) { have += w; matched.push(name); } else missing.push(c.must ? `${name} (must-have)` : name);
  }
  // With few known terms the share is not reliable: pull it toward 0.5 (as if 4 more weight units were half matched).
  const skill = (have + 2) / (total + 4);

  const mentions = (names) => names.some((n) => TERMS[n] && TERMS[n].test(text));
  const [coreA, coreB] = config.coreStack.map(mentions);
  const core = coreA && coreB ? 1 : coreA || coreB ? 0.75 : 0.3;

  const myYears = Math.round(((config.careerEnd - config.careerStart) / (365.25 * 24 * 3600 * 1000)) * 10) / 10;
  const asked = yearsAsked(description);
  const yearsFactor = asked == null || asked <= myYears + 1 ? 1 : asked <= myYears + 3 ? 0.8 : asked <= myYears + 5 ? 0.6 : 0.4;

  const flags = [];
  let roleFactor = 1;
  if (/\b(manager|director|head of|vp)\b/i.test(title)) { roleFactor *= 0.5; flags.push("management role"); }
  if (/\b(principal|staff|architect)\b/i.test(title)) { roleFactor *= 0.85; flags.push("principal/staff level"); }
  if (/android|\bios\b|mobile|embedded|firmware|devops|\bsre\b|site reliability|data (engineer|scientist)|machine learning|\bml\b|\bqa\b|test automation|security|network/i.test(title)) {
    roleFactor *= 0.6; flags.push("role type outside your profile");
  }
  const titleLang = ["Java", "Python", "Go", "Ruby/Rails", "Scala", "Kotlin", "C++"].find((l) => !config.myLanguages.includes(l) && TERMS[l].test(title));
  if (titleLang) { roleFactor *= 0.5; flags.push(`title names a language you do not use (${titleLang})`); }
  if (/(bilingual|french)[^.]{0,40}(required|mandatory|must)|(required|mandatory|must)[^.]{0,40}(bilingual|french)|fluent in french/i.test(text)) { roleFactor *= 0.7; flags.push("French required"); }
  else if (/bilingual|french/i.test(text)) flags.push("French preferred");
  if (location && !config.localAreas.test(location)) flags.push(`location: ${location}`);

  // A main language you do not use, required in the must-have part (for example "strong proficiency in core Java").
  const LANGS = ["Java", "Python", "Go", "Ruby/Rails", "Scala", "Kotlin", "C++", "Rust"].filter((l) => !config.myLanguages.includes(l));
  // Only when the must-have part names none of your languages: "C#, Python" is fine.
  const bankJobs = bankText.split("## Side Projects")[0];
  const langGap = LANGS.find((l) => TERMS[l].test(sec.must) && !TERMS[l].test(bankJobs) && (!hisLangInMust || strong(TERMS[l])));
  if (langGap) { roleFactor *= 0.6; flags.push(`requires ${langGap}`); }

  // Each must-have you lack costs more than its share of words: 1 → x0.95, 2 → x0.85, 3 → x0.75, 4+ → x0.65.
  const mustGaps = missing.filter((m) => m.endsWith("(must-have)")).length;
  const mustFactor = [1, 0.95, 0.85, 0.75][mustGaps] ?? 0.65;

  const score = Math.round(100 * (0.7 * skill + 0.3 * core) * yearsFactor * roleFactor * mustFactor);
  return {
    score, apply: score >= 50, scoredAgainst: config.against,
    parts: { skills: Math.round(skill * 100), coreStack: core, yearsAsked: asked, hisYears: myYears, yearsFactor, roleFactor, mustGaps, mustFactor },
    matched, missing, flags,
  };
}
