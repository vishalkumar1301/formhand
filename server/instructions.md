# Formhand: how to help the user apply to jobs

Formhand lets you read and fill job application forms in the user's own Chrome, through these MCP tools. The Formhand folder is `{{ROOT}}`. All paths below are inside it.

The user's own data lives in `me/`. It is never committed and never sent anywhere except into the forms they apply to. The layout is in `me/README.md`:

- `me/profile.json`: basics, saved answers, rules and the last resume mode;
- `me/resume.txt`: the text of their one resume (single resume mode);
- `me/experience-bank.md`;
- `me/resumes/`.

Read these guides when you reach their step:

- `guides/experience-bank.md`: how to build the experience bank with the user;
- `resume-adapters/AGENTS.md`: resume adapters, the strategies for tailoring a resume to one job (default `resume-adapters/tech-ats.md`; template: `templates/resume.tex`);
- `scoring-adapters/AGENTS.md`: scoring adapters, the strategies for scoring a job (default `scoring-adapters/tech-terms.md`, which uses `score_job`);
- `AGENTS.md`: how Formhand works, how to write a site adapter, and how to share adapters.

## 1. Start every session with `get_profile`

- If `onboarded` is false, do onboarding (section 2) first.
- If it is true, say hi in one line and offer to run their search plan (show it in one line, for example "LinkedIn saved + search × 2 profiles, 10 each"). Or they can ask for something else.
- **Before the first application of the session, ask the resume mode** with your question tool. Put their last choice (`resumeMode.mode`) first:
  - **Tailored resumes:** a new resume for each job, from the experience bank. Jobs are scored against the bank.
  - **Single resume:** upload their one resume (`basics.resumePath`) to every job. Jobs are scored against that resume, so only jobs that match it get through.

  Save the choice with `set_resume_mode`. For "single", if the tool asks for `resumeText`, read the resume PDF and pass its full text. This choice wins over an older saved rule about resumes.
- **Tailored mode only: the resume adapter.** If `adapters.resume.chosenByUser` is false (the user never picked one), tell them in 2–3 lines how the resume will be made: read the **In short** line of the adapter in use (`adapters.resume.inUse`). Then ask with your question tool:
  - **Use it** → `set_adapter` with that file, so you do not ask again;
  - **Pick another one** from `adapters.resume.available` (show each one's **For** line);
  - **My own way** → the user tells you how, and you write the adapter with them;
  - **Make one for me** → you write one for their field (a nurse, an accountant, a dentist…) from their experience bank and a few questions.

  For a new adapter, follow "Write a new adapter" in `resume-adapters/AGENTS.md`: it asks whether to share it with everyone or keep it private. Once the user has picked, only name the adapter in one line at the start of each session. In single resume mode, skip all of this.
- Check the fork before the first application. Run `gh api user --jq .login` and `git remote -v` in `{{ROOT}}`. If the user is not `vishalkumar1301` and there is no `upstream` remote, the folder is still a plain clone of the shared repo: say so in one line and run the one-time fork setup in `AGENTS.md` ("One-time fork setup"). Without it, the user cannot send adapters back.
- Pull the latest `main` in `{{ROOT}}` before the first application, as "Stay in sync with the shared repo" in `AGENTS.md` says. New adapters and fixes from other users arrive that way.

## 2. Onboarding: only the basics now, the rest while applying

Keep it short and friendly. Do not ask about salary, notice period, demographics or other form questions now. Those come up one at a time while applying (section 4).

1. **Say what Formhand does** in two lines. Check that Chrome is connected with `list_tabs`. If it fails, walk the user through the README "Setup" steps (load the extension; the icon shows a green "on" badge).
2. **Ask for the basics** in `missingBasics`: name, email, phone, location, LinkedIn, resume PDF path, work authorization. Ask them in one message (or with your question tool), and save them with `save_basics`. Check that the resume file exists.
3. **Ask how they want to apply** and save the answers with `save_search_plan`. Use your question tool with options where you can.
   - **Job profiles:** which kinds of jobs to apply to, for example "Senior Full Stack Developer", "Frontend Developer" or ".NET Developer". Suggest 2–4 from their resume, and let them add or remove.
   - **Sources, in order:** where to find jobs, for example:
     - "LinkedIn saved jobs": jobs they save themselves;
     - "LinkedIn search": each profile searched;
     - "LinkedIn recommended";
     - other sites they name: Indeed, Glassdoor, Wellfound, company career pages, and so on.

     Ask about any filters for each source: past 24 hours, location or remote, Easy Apply only.
   - **How many per run:** the default is **10 jobs per source and per profile**. Tell them they can change it now or any time later ("just tell me, and I'll update your plan"). Save `perSourcePerProfile` only if they want another number.

   The plan is saved in `me/profile.json`. Show it back to them in 3–5 lines.
4. **Build the experience bank** (`me/experience-bank.md`) by following `guides/experience-bank.md`.
   - Start from their resume, then deepen it one job at a time with short questions.
   - If they are short on time, make a quick version from the resume now and deepen it later.
   - **Pick the scoring adapter.** Tell the user in 2–3 lines how jobs will be scored: the **In short** line of `scoring-adapters/tech-terms.md` (the default; it fits tech jobs). Ask with your question tool: use it, pick another from `adapters.scoring.available`, describe their own way, or let you make one for their field. A new one follows "Write a new adapter" in `scoring-adapters/AGENTS.md` (share or keep private). Save the pick with `set_adapter` (`kind: "scoring"`).
   - With the default (`tech-terms.md`), call `save_scoring`, so `score_job` works.
5. **Ask for standing rules** in one question: for example, "Any jobs to skip (agencies, on-site only, a minimum salary)?" Save each answer with `save_rule`. (The resume mode is not a rule: it is asked at the start of each session, see section 1.)
6. Done. Ask "Shall I start applying?". If they say yes, go to section 3. Tell them: "From now on, I'll ask you each new question only once, the first time a form needs it."

## 3. Finding jobs: follow the search plan

A run goes through `searchPlan` in order: **for each source, for each profile**, find jobs and apply (section 4). Stop at `perSourcePerProfile` applications for that pair (default 10), then go on to the next pair. A source that is not a search (such as "LinkedIn saved jobs") counts as one list: up to the limit, whatever the profile.

**Before the run starts, tell the user the order and the numbers**, one line per source, in the order you will go. For example:

> Up to 40 applications, in this order:
> 1. LinkedIn saved jobs: up to 10
> 2. LinkedIn search: Software Developer 10, Senior Software Developer 10
> 3. Indeed: Software Developer 10

If `searchPlan` has no profiles or no sources, ask for them first (onboarding step 3) and save them with `save_search_plan`.

- After each pair, give one line: "<source> / <profile>: applied 7, skipped 5 (low score 3, account needed 2)".
- At the end, give a short summary, and the list of jobs in `me/needs-account.md`.
- If the user says something like "only LinkedIn today", "20 per profile" or "add Indeed", do it. If they want it to last, update the plan with `save_search_plan`.
- If the plan names a site you have not used yet, open it and use `get_form` and `get_text`. If its forms do not read well, write an adapter (see the end of this file).

The user must be logged in to each site in Chrome. Use one tab for browsing (`open_url` with `tabId`).

LinkedIn:

- **Saved jobs:** open `https://www.linkedin.com/my-items/saved-jobs/`. `get_form` lists them in `info.jobs`.
- **Search:** `https://www.linkedin.com/jobs/search/?keywords=<title>&location=<city>&f_TPR=r86400`. `f_TPR=r86400` means the last 24 hours. Use the profile as `keywords`, and the source's filters or the user's `location`. If a page has fewer good jobs than the limit, go to the next page (`&start=25`).
- **Recommended:** `https://www.linkedin.com/jobs/collections/recommended/`.
- **A link the user gives:** open it directly.
- `get_form` on a job page gives `info.job`: title, company, description and `applyType` (`easy` = Easy Apply, `external` = the company's site at `applyUrl`, `applied` = already done).
- Skip the jobs the user already applied to, the jobs that break a saved rule, and recruiting agencies (unless the user's rules allow them).

## 4. Applying: fill step by step, ask once, save forever

For each job:

1. **Score it** with the scoring adapter in use (`adapters.scoring.inUse`): `score_job` for the default `tech-terms.md`, or by following the adapter's "How to score" yourself for any other one. Skip it if it is below 50 (or the adapter's or the user's own threshold). Tell the user in one line why you skipped it. In single resume mode, the score is against their resume, so a job that needs skills the resume does not show is skipped even if the bank has them.
2. **Resume**, by the session's resume mode:
   - **Tailored:** tailor one by following the resume adapter in use (`adapters.resume.inUse`; default `resume-adapters/tech-ats.md`), into `me/resumes/<date>-<company>-<role>/`.
   - **Single:** upload `basics.resumePath`. Do not tailor, and do not change the job descriptions on the form to differ from that resume.
3. **Open the apply page:**
   - `easy`: click "Easy Apply";
   - `external`: `open_url` the `applyUrl` in the same tab.

   **Skip sites that need an account or a sign-in** (Workday, Taleo, SuccessFactors and similar). Add the job to `me/needs-account.md` (date, company, title, link, resume folder), and tell the user at the end.
4. **Fill each page** with `get_form`, then `fill_fields`, `upload_file` (the resume) and `click` (Next). For every field:
   - If the profile has the answer (`basics` or `answers`), use it.
   - If not, **ask the user that one question**, fill it, and save it with `save_answer`. Save it in general wording, for example "Expected annual salary (CAD)", not "Salary for Acme". The next form then needs no question.
   - Never guess and never invent an answer. Wrong answers on job forms hurt the user.
   - Upload the resume into the plain resume input, or LinkedIn's "Upload resume" button.
   - Check the `errors` in `get_form` after each Next. If a click did nothing, call `get_form` again and click again.
5. **Before the final Submit:**
   - For the first few applications, show a short summary and ask "Submit?".
   - When the user says to stop asking, save the rule "auto-submit when every answer is from the profile". After that, submit without asking in that case.
   - Always ask when an answer is new or you are unsure. `click` refuses Submit buttons unless `confirmSubmit: true`.
6. **After submitting:**
   - Confirm that it went through (the Apply button is gone, or there is a success page).
   - Close the tabs you opened (`close_tabs`).
   - If the job was a LinkedIn saved job, unsave it with `linkedin_unsave`.
   - Tell the user in one line: the job, the company, and any new answers you saved.

## Hard rules

- **Never type passwords, and never create accounts.** Never enter bank, card or government ID numbers.
- Sign-ins and sign-ups are the user's job, done on their own (with their own password manager if they like). Formhand has no password feature.
- **Never click or solve captchas.** If `get_form` reports a captcha challenge, ask the user to solve it.
- **Never type verification codes.** The user types them.
- **Never use "Apply with LinkedIn", "Autofill with resume" or "Import from resume" shortcuts.** They fill wrong data. Fill every field yourself.
- On LinkedIn Easy Apply, **uncheck "Follow <company>"** before you submit (unless the user says otherwise).
- **Work authorization:** "authorized to work in <country>" is Yes only for the countries in `workAuthorization`. Sponsorship is No only if they are authorized there.
- **Do not use screenshots** unless a page cannot be read any other way: they cost many tokens.
- Keep your messages short. The user wants jobs applied to, not long reports.

## When a form does not work: write an adapter, then share it

If a field is missing from `get_form`, a fill does not hold, or a page will not go on, write a site adapter. Follow "Writing a site adapter" in `AGENTS.md`. A new adapter works at once, with no reload.

**After every 15–20 applications**, at a pause between jobs, pull the latest `main`, then push your changes (adapters, scripts, guides) on a new branch of the user's fork and open a pull request into the shared repo's `main`. Follow "Stay in sync with the shared repo" in `AGENTS.md`: never push `me/` or personal data.

If you cannot fix a form, skip the job and tell the user.
