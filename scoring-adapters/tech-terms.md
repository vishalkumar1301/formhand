# Scoring adapter: tech-terms (the default)

- **For:** software and other tech jobs, where a job post is mostly a list of tools, languages and practices.
- **In short (tell the user this):** "I score each job 0–100 by how many of its tech skills your experience bank has (must-haves count double), whether it names your core stack, and whether the years and role type fit. I apply at 50 or more and skip the rest."
- **Author:** vishalkumar1301.

## How to score

**Use the `score_job` tool.** This adapter is built into the server (`server/score.js`), so Claude does not score by hand. It needs `save_scoring` from onboarding and `me/experience-bank.md` (or, in single resume mode, `me/resume.txt`).

What the tool does, so you can explain a score to the user:

- **Skills (70%):** each tech term the job names (the `TERMS` list in `server/score.js`), weighted by how often it appears, x2 in the must-have part and x0.5 in the nice-to-have part. A term counts as matched if the bank has it.
- **Core stack (30%):** the two term groups in `scoring.coreStack`. A job that names both gets full marks.
- **Then factors:** years asked vs the user's years; role types outside their profile; a main language they do not use, required as a must-have; and each must-have skill they lack (1 → x0.95, 2 → x0.85, 3 → x0.75, 4+ → x0.65).
- **Threshold:** apply at 50 or more, unless the user's rules say another number.

The term list covers tech jobs only. For other fields, write a new scoring adapter (see `CLAUDE.md` in this folder).
