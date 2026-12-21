# Scoring adapters

A scoring adapter is a strategy file: it tells Claude how to score a job 0–100 for the user, so that poor matches are skipped before applying. What makes a good match differs by field (a developer's job post lists tools; a dentist's lists licences, procedures and hours), so each user can pick one, write their own, or ask Claude to write one for them.

## Default

**The repo default is `tech-terms.md`.** It uses the built-in `score_job` tool. A user's own pick, saved in their `me/profile.json` with `set_adapter`, wins over it. `get_profile` → `adapters.scoring.inUse` says which one to follow.

Change the line above only when the repo owner decides on a new default for everyone. A user's own choice never goes here.

## Adapters

| File            | For                                            | Author          |
|-----------------|------------------------------------------------|-----------------|
| `tech-terms.md` | Software and other tech jobs (`score_job` tool) | vishalkumar1301 |

Private adapters live in `me/scoring-adapters/` (not in git) and are not listed here.

## Write a new adapter

1. Ask the user what makes a job right or wrong for them, or offer to write one for their field. Ask about: the must-have qualifications (licences, certificates, degrees), skills, years, location and pay, the job types to avoid, and what matters most.
2. Copy the layout of `tech-terms.md`: a title `# Scoring adapter: <name>`, then **For**, **In short** (one or two sentences to tell the user) and **Author** (the user's GitHub name, or "private"). Then a "How to score" section:
   - the parts of the score and their weights, adding up to 100;
   - what counts as a match, read from the user's experience bank (or their resume in single resume mode);
   - deal-breakers that make the score 0 (for example a licence the user does not hold);
   - the threshold to apply (default 50).
3. A new adapter is scored by Claude, not by `score_job`: Claude reads the job and the bank and follows the adapter. Tell the user the score and its parts in one line.
4. Keep it general: no names, employers or other personal data in the file. Those come from the experience bank and the profile.
5. Ask the user: **share it with everyone, or keep it private?**
   - **Share:** save it here as `scoring-adapters/<name>.md` and add its row to the table above. It goes up with the next pull request (see "Stay in sync with the shared repo" in the top `AGENTS.md`). The repo owner reviews it, and may keep it or leave it out.
   - **Private:** save it as `me/scoring-adapters/<name>.md`. It never leaves the user's computer.
6. Call `set_adapter` with `kind: "scoring"` and the file's path, so it is used from now on.
