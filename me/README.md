# me/: your own data

Everything here stays on your computer. Git ignores this folder (except this README), so a `git push` never sends your data.

| Path                                    | What                                                                                           | Made by                                  |
|-----------------------------------------|------------------------------------------------------------------------------------------------|------------------------------------------|
| `profile.json`                          | Your basics, your search plan (job profiles, sites, how many per run: default 10), saved answers to form questions, your rules, the scoring setup, and the last resume mode | Onboarding, then each new form question  |
| `resume.txt`                            | The text of your one resume, which the job score reads in single resume mode                    | Claude, from your resume PDF             |
| `experience-bank.md`                    | Every point about every job you had: the single source for your resumes and the job score     | Claude with you (`guides/experience-bank.md`) |
| `resumes/<date>-<company>-<role>/`      | One tailored resume per job: `resume.tex`, and `<First>_<Last>_Resume.pdf` (the file sent)     | Claude (the resume adapter in use)       |
| `resume-adapters/`, `scoring-adapters/` | Your private resume and scoring strategies, if you keep any to yourself (shared ones are in the top folders of the same names) | Claude with you                          |
| `needs-account.md`                      | Good jobs skipped because the site needs an account, to do later                              | Claude, while applying                   |

To start over, delete this folder's files (keep this README) and say "set me up" to Claude.
