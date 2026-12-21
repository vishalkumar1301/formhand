# Formhand

**An open-source alternative to job application autofill extensions like Simplify**, driven by Claude Code: free, local, and you can read and change every line. (Formhand is not affiliated with Simplify.)

Claude applies to jobs for you, in your own Chrome. Formhand is a Chrome extension plus a local MCP server. Claude Code reads each application form as data and fills it field by field, with no screenshots and no autofill guesswork.

- **You onboard in a few minutes.** Claude asks only the basics (name, contact, resume, work authorization) and how you want to apply (job profiles, sites, how many per run).
- **It learns as you apply.** When a form asks something new (salary, notice period, "how did you hear about us"), Claude asks you once, fills it, and saves the answer. The next form needs no question.
- **It builds your experience bank** with you: every true point about every job, in `me/experience-bank.md`.
- **It tailors a resume to each job** from that bank (never inventing anything), and scores jobs against it (0–100) to skip poor matches.
- **Or it uses your one resume (single resume mode).** At the start of each session, Claude asks which mode you want. In single resume mode, it uploads the same resume to every job and applies only to jobs that score 50 or more against that resume.
- **It gets better for everyone.** When Claude meets a site it cannot fill well, it writes an adapter for that site. Every few adapters, it suggests that you share them back to this repo.

Your data stays on your computer, in `me/`. That folder is never committed.

## Setup (once, about 5 minutes)

You need Chrome, [Node.js](https://nodejs.org) 18 or newer, [Claude Code](https://claude.com/claude-code) 2.1.277 or newer (it reads the `AGENTS.md` files), a GitHub account and the [GitHub CLI](https://cli.github.com) (`brew install gh`, then `gh auth login`). For tailored resumes you also need [tectonic](https://tectonic-typesetting.github.io) (`brew install tectonic` on macOS).

1. **Fork the repo, get the code and install.** Your fork is your own copy on GitHub: you use Formhand from it, and you send your new adapters back from it.

   ```
   gh repo fork vishalkumar1301/formhand --clone
   cd formhand/server && npm install
   ```

   This makes your fork, downloads it into a `formhand` folder, and links it to the shared repo as `upstream`, so you get everyone's new adapters with `git pull upstream main`.

2. **Load the extension:**
   1. In Chrome, open `chrome://extensions`.
   2. Turn on **Developer mode**.
   3. Click **Load unpacked** and choose the `formhand/extension/` folder.
   4. Check that its ID is `akfihlgfglkifejhphkgdooinbkpagco`. The server talks only to that ID, so other extensions cannot reach it.

3. **Add the MCP server to Claude Code.** Run this from the `formhand` folder:

   ```
   claude mcp add formhand --scope user -- node "$(pwd)/server/index.js"
   ```

4. **Start Claude Code in the `formhand` folder** and approve the `formhand` server. The extension icon shows a green **on** badge when it is connected. Starting in this folder is best: Claude then also reads `AGENTS.md`, which tells it how to write site adapters.

5. **Say "set me up"** (or just "apply to jobs"). Claude reads Formhand's instructions and starts onboarding.

### Already using Formhand from a clone of the shared repo?

From 2026-12-19, only the repo owner can push to the shared repo. To keep using Formhand and keep sharing adapters, switch your folder to a fork once. Your `me/` data stays as it is. In your `formhand` folder:

```
gh repo fork --remote
git remote -v
```

`origin` must now be your fork, and `upstream` must be `vishalkumar1301/formhand`. Nothing else changes: use Formhand as before.

**After the 2026-12-19 pull, load the extension again once.** The extension now has a fixed ID, and the server accepts only that ID. In `chrome://extensions`, click **Remove** on Formhand, then **Load unpacked** the `formhand/extension/` folder again, and restart Claude Code. Or just tell Claude "switch Formhand to my fork": the steps are in `AGENTS.md`.

## Using it

During onboarding, Claude asks how you want to apply:

- your job profiles (for example "Senior Full Stack Developer");
- your sources (LinkedIn saved jobs, LinkedIn search, other sites);
- how many jobs per source and per profile in each run (default 10).

It saves this as your search plan. Change it any time: "make it 20 per profile", "add Indeed".

Log in to those sites in Chrome, then tell Claude what to do:

- "Run my plan."
- "Apply to my LinkedIn saved jobs."
- "Search LinkedIn for Senior Full Stack Developer jobs in Toronto from the last 24 hours, and apply to the good ones."
- "Apply to this job: <link>"

Claude will:

- ask you each new question once;
- ask before each final Submit, until you tell it that it can submit on its own;
- skip sites that need an account (Workday and similar) and list them for you.

## Things Claude never does

- Sign in, sign up, type passwords or create accounts. You do those yourself (your own password manager works as usual). Claude skips jobs whose site needs an account and lists them for you; once you are signed in, Claude can fill the application.
- Solve captchas or type verification codes. You do those.
- Use "Apply with LinkedIn" or "Autofill from resume" shortcuts.

## Sharing improvements

`ADAPTERS.md` lists the sites that work. When Claude writes or fixes an adapter, it pushes the change to your fork of this repo and opens a pull request. The repo owner reviews and merges it, so everyone gets the new sites after the next `git pull`. Only the owner merges into `main`. Claude sets up your fork once with `gh repo fork --remote`. See `AGENTS.md` for how adapters work and how sharing works.

## Use at your own risk

Some job sites (LinkedIn especially) do not allow automated tools in their terms of use, and may limit or close accounts that use them. You decide where to use Formhand, and you review every application before it is sent. Formhand comes with no warranty (see `LICENSE`).

## License

MIT. See `LICENSE`.

## Files

| Path                     | What                                                                  |
|--------------------------|-----------------------------------------------------------------------|
| `server/`                | MCP server: tools, onboarding instructions, profile, job score        |
| `extension/`             | Chrome extension: reads and fills forms; `adapters/` per site         |
| `AGENTS.md`              | Notes for Claude: architecture, writing adapters, sharing them        |
| `ADAPTERS.md`            | Every site tried, its status and tips                                 |
| `guides/`                | How Claude builds your experience bank                                |
| `resume-adapters/`       | Strategies for tailoring a resume to a job (default: tech jobs). Pick one, or have Claude write one for your field |
| `scoring-adapters/`      | Strategies for scoring a job before applying (default: tech jobs). Same idea |
| `templates/resume.tex`   | The resume layout                                                     |
| `LICENSE`                | MIT license                                                           |
| `me/`                    | Your profile, saved answers, experience bank and resumes. Never committed (see `me/README.md`) |
