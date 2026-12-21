# Resume adapter: tech-ats (the default)

- **For:** software and other tech jobs that go through an ATS.
- **In short (tell the user this):** "I pick only true points from your experience bank, use the job post's own keywords and spelling, put the best match first in each job, and keep it to 1–2 plain pages that pass the ATS, a recruiter's 10-second skim, a hiring manager's read and the interviews."
- **Author:** vishalkumar1301.

Build a resume for one job from `me/experience-bank.md`. It must pass four tests:

- the ATS (the software filter);
- a recruiter's 10-second skim;
- a hiring manager's deep read;
- the technical interviews.

Make one for each job the user applies to (unless they say to use their normal resume).

Needs [tectonic](https://tectonic-typesetting.github.io) to build the PDF: `brew install tectonic` on macOS. If it is missing, ask the user to install it, or upload their normal resume for now.

## Truth rules (most important)

The resume must survive a background check and a technical interview. Break none of these:

1. **Pick, do not invent.** Use only points that are in the bank. Never add a tool, number, customer, scope or result that the bank does not have.
2. **Keep the role honest.** Keep the bank's verbs. "Worked on the team that…" stays that way. Never upgrade "worked on" to "built", "led", "owned", "designed" or "architected".
3. **Keep the numbers exact.** Use a number only as the bank gives it. Never round up, and never combine numbers.
4. **Keep tools in their job.** A tool may appear under a job only if the bank lists it for that job. A tool that is only in the Technical Skills section goes in the skills section.
5. **Allowed edits:** shorten a point, merge two points about the same work, reorder points, and use the job post's spelling for the same thing ("PostgreSQL" vs "Postgres"). The meaning must not change.
6. **Gaps stay gaps.** If the job asks for something the bank does not have, leave it out. Do not hint at it.
7. **When unsure, ask the user.**
8. **Never change** job titles, employers or dates to match a job post.

## Steps

1. **Read the job.** Write down:
   - the exact title;
   - the must-haves and nice-to-haves, in the post's own words;
   - every keyword (tools, languages, practices), in the post's spelling. Repeated words matter most;
   - the main need: the one or two problems this team is hiring to solve;
   - the years asked.
2. **Match the bank.** For each must-have, find the bank points that prove it: strong (with a result or a number), some, or gap.
3. **Write the resume.** Use 1–2 pages, with these plain headings in this order:
   1. **Header:** name; city · phone · email; LinkedIn · GitHub (from the profile basics).
   2. **Summary (2–3 lines):** years of experience, the job's core stack in the post's order, and 1–2 of the strongest matching points with numbers. Use the job's title words where they are true. No buzzwords.
   3. **Technical Skills:** plain "Label: list" lines. Put the job's keywords first, and only skills that are in the bank.
   4. **Experience:** newest first, with titles, employers, dates and locations exactly as in the bank.
      - Make the strongest match for this job the **first bullet** of each role.
      - Give more bullets to recent and relevant jobs, and fewer to old ones.
   5. **Side Projects:** only if they match the job.
   6. **Education:** one line per degree.

   Write each bullet as action verb + what and how + result, in past tense for past jobs. Do not use "leveraged", "utilized", "seamlessly", "robust", "spearheaded" or "cutting-edge".
4. **Check it:**
   - **ATS:** every must-have keyword that the bank supports appears, in the post's spelling. One column, no tables, standard headings.
   - **10-second skim:** the top third of page 1 shows the role type, the years, the core stack and one big number.
   - **Deep read:** every bullet shows action, how and result. No two bullets say the same thing.
   - **Interviews:** the user can explain every bullet for 2 minutes. Cut or soften any bullet they could not defend.
5. **Build the files.**
   1. Make the folder `me/resumes/<YYYY-MM-DD>-<company>-<role>/` (lower case, hyphens).
   2. Copy `templates/resume.tex` into it as `resume.tex`.
   3. Replace only the content between the markers. Escape the LaTeX characters: `#` → `\#`, `%` → `\%`, `&` → `\&`, `$` → `\$`, `_` → `\_`.
   4. Build it: `cd <folder> && tectonic -X compile resume.tex`.
   5. Check the page count. Read the PDF once to check the layout.
   6. Copy `resume.pdf` to `<First>_<Last>_Resume.pdf`, and upload that file. The file name shows to recruiters.
6. **Show the user** the first one or two resumes before you upload them. When they say it is fine, stop showing them. Still ask if a point might overstate their work.
7. **After the application is sent,** keep only `<First>_<Last>_Resume.pdf` in the folder.
