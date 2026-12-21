# Resume adapters

A resume adapter is a strategy file: it tells Claude how to tailor a resume to one job from the user's experience bank (`me/experience-bank.md`). Different jobs need different resumes (a software developer, a dentist and an accountant do not write the same resume), so each user can pick one, write their own, or ask Claude to write one for them.

Used only in **tailored** resume mode. In single resume mode, the user uploads their one resume and no adapter is used.

## Default

**The repo default is `tech-ats.md`.** A user's own pick, saved in their `me/profile.json` with `set_adapter`, wins over it. `get_profile` → `adapters.resume.inUse` says which one to follow.

Change the line above only when the repo owner decides on a new default for everyone. A user's own choice never goes here.

## Adapters

| File          | For                                     | Author          |
|---------------|-----------------------------------------|-----------------|
| `tech-ats.md` | Software and other tech jobs, ATS-first | vishalkumar1301 |

Private adapters live in `me/resume-adapters/` (not in git) and are not listed here.

## Write a new adapter

1. Ask the user how they want their resumes made, or offer to write one for their field. Ask about: their kind of job, what employers in that field look for, the sections and their order, the length, and anything to always or never do.
2. Copy the layout of `tech-ats.md`: a title `# Resume adapter: <name>`, then **For**, **In short** (one or two sentences to tell the user) and **Author** (the user's GitHub name, or "private"). Then the rules and steps.
3. **Keep the truth rules** from `tech-ats.md` ("Truth rules") in every adapter: pick, never invent; keep the role honest; exact numbers; never change titles, employers or dates.
4. Keep it general: no names, employers, numbers or other personal data in the file. Those come from the experience bank.
5. Ask the user: **share it with everyone, or keep it private?**
   - **Share:** save it here as `resume-adapters/<name>.md` and add its row to the table above. It goes up with the next pull request (see "Stay in sync with the shared repo" in the top `CLAUDE.md`). The repo owner reviews it, and may keep it or leave it out.
   - **Private:** save it as `me/resume-adapters/<name>.md`. It never leaves the user's computer.
6. Call `set_adapter` with `kind: "resume"` and the file's path, so it is used from now on.
