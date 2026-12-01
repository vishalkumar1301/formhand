// Formhand board adapter: LinkedIn (made 2026-11-28).
// LinkedIn's class names are generated and change; use componentkey, id, aria-label and role only.
//
// get_form on LinkedIn returns:
//   info.jobs:    the job cards on a search or collection page: jobId, title, company, location, status, url.
//   info.job:     the open job: jobId, title, company, applyType ("external" | "easy" | "applied" | "none"),
//                 applyUrl (the company's own page, for external apply), description (About the job).
//   fields/buttons: only the main content, without the nav, filters, Premium and "similar jobs" blocks.
//                 When a dialog is open (Easy Apply), only the dialog.

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean } = fh.h;

  const CARD = '[componentkey^="job-card-component-ref-"]';

  function jobIdFromUrl() {
    const u = new URL(location.href);
    return u.searchParams.get("currentJobId") || (u.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1] || null;
  }

  function cardLines(card) {
    return (card.innerText || "").split("\n").map(clean)
      .filter((l) => l && l !== "·" && !/^Selected, /.test(l) && !/\(Verified job\)$/.test(l))
      .filter((l, i, a) => l !== a[i - 1]); // some cards repeat the title on two lines
  }

  function jobs() {
    const seen = new Set();
    const out = [];
    for (const card of document.querySelectorAll(`[role=button]${CARD}, ${CARD}`)) {
      const jobId = card.getAttribute("componentkey").replace("job-card-component-ref-", "");
      if (seen.has(jobId)) continue;
      seen.add(jobId);
      const lines = cardLines(card);
      const status = lines.find((l) => /^(Viewed|Saved|Applied|Promoted|Easy Apply|Be an early applicant)$/.test(l) || /^Posted /.test(l)) || "";
      out.push({
        jobId, title: lines[0] || "", company: lines[1] || "", location: lines[2] || "",
        status, easyApply: lines.includes("Easy Apply"),
        url: `https://www.linkedin.com/jobs/view/${jobId}/`,
      });
    }
    return out;
  }

  function openJob() {
    const jobId = jobIdFromUrl();
    if (!jobId) return null;
    const [title, company] = document.title.replace(/^\(\d+\)\s*/, "").split(" | ");
    const job = { jobId, title: clean(title), company: clean(company), url: `https://www.linkedin.com/jobs/view/${jobId}/` };

    const ext = document.querySelector('a[aria-label="Apply on company website"], a[aria-label*="Apply on company"]');
    const easy = [...document.querySelectorAll("button, a")].find((b) => /easy apply/i.test(b.getAttribute("aria-label") || b.innerText || ""));
    if (ext) {
      job.applyType = "external";
      try {
        const u = new URL(ext.href);
        job.applyUrl = u.pathname.startsWith("/safety/go") ? u.searchParams.get("url") : ext.href;
      } catch { job.applyUrl = ext.href; }
      // Ad trackers (doubleclick) wrap the real link after a "?": keep only the real link.
      const inner = job.applyUrl && job.applyUrl.match(/^https?:\/\/[^?]*(?:doubleclick|trackclk)[^?]*\?(https?:\/\/.+)$/i);
      if (inner) job.applyUrl = inner[1];
    } else if (easy) {
      job.applyType = "easy";
    } else if (/Applied \d|Application submitted|Application status/i.test(document.body.innerText.slice(0, 20000))) {
      job.applyType = "applied";
    } else {
      job.applyType = "none";
    }

    // The full description is sent once per job and page (it is long); later calls say where to get it.
    const about = document.querySelector(`[componentkey="JobDetails_AboutTheJob_${jobId}"]`) || document.querySelector('[componentkey^="JobDetails_AboutTheJob_"]');
    // LinkedIn fills "About the job" only when it scrolls into view: scroll to it so the next read has it.
    if (about && !clean(about.innerText)) about.scrollIntoView({ block: "center" });
    const text = about ? clean(about.innerText).replace(/^About the job\s*/, "").slice(0, 8000) : "";
    const shown = (fh.state ||= {}).linkedinDescShown ||= new Set();
    if (text.length > 300 && shown.has(jobId)) job.description = "(sent earlier; call get_text for it again)";
    else { job.description = text; if (text.length > 300) shown.add(jobId); }
    return job;
  }

  function dialog() {
    // The new Easy Apply form is not a role=dialog: find its screen and take the block that also holds the footer buttons.
    const ea = document.querySelector('[data-sdui-screen*="easyapply" i]');
    if (ea && ea.getClientRects().length > 0) {
      // Walk up until the block also holds the footer (Next / Review / Submit application).
      const footer = (n) => [...n.querySelectorAll("button")].some((b) => /^(next|review|submit application|continue)$/i.test(clean(b.innerText)));
      let node = ea;
      for (let i = 0; i < 20 && node && node !== document.body && !footer(node); i++) node = node.parentElement;
      return node && footer(node) ? node : ea;
    }
    return [...document.querySelectorAll('[role=dialog], [role=alertdialog]')].find((d) => d.getClientRects().length > 0 && !/vjs-/.test(d.className));
  }

  fh.register({
    name: "linkedin",
    kind: "board",

    scope() {
      if (location.pathname.startsWith("/preload")) return document.createElement("div"); // hidden helper frame: read nothing
      const d = dialog();
      if (d) return d;
      return document.querySelector("main") || document.body;
    },

    // Left out of the generic scan. Job cards are given in info.jobs instead.
    ignore: [
      CARD,
      "#JobsSearchFilters",
      // No plain "header"/"footer": the Easy Apply form keeps its Next/Submit buttons in a <footer>.
      "nav", "aside",
      '[componentkey^="JobDetailsSimilarJobsSlot"]',
      '[componentkey^="JobDetailsPeopleWhoCanHelpSlot"]',
      '[componentkey*="Premium"]',
      '[componentkey^="JobDetails_CourseRecommendations"]',
      '[componentkey^="JobDetails_AboutTheCompany"]',
      '[componentkey^="JobDetails_JobAlertToggle"]',
      '[componentkey^="JobDetails_ResumeReview"]',
      '[componentkey^="JobDetails_AboutTheJob"]',
    ].join(", "),

    // Open pop-up menus (e.g. the job tracker's "More options": Change stage, Archive, Unsave, Delete) sit outside
    // main and are role=menuitem divs, so the generic scan misses them (2026-11-30).
    buttons() {
      return [...document.querySelectorAll('[role="menuitem"]')]
        .filter((m) => m.getClientRects().length && (m.innerText || "").trim()) // not offsetParent: the menu is position:fixed
        .map((m) => ({ el: m, text: m.innerText.trim().slice(0, 80) }));
    },

    info() {
      if (dialog()) return { dialogOpen: true };
      const out = {};
      const list = jobs();
      if (list.length) out.jobs = list;
      const job = openJob();
      if (job) out.job = job;
      return out;
    },
  });
})();
