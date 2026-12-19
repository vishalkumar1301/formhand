# Formhand

Claude applies to jobs for you, in your own Chrome. Formhand is a Chrome extension plus a local MCP server. Claude Code reads each application form as data and fills it field by field, with no screenshots and no autofill guesswork.

- **You onboard in a few minutes.** Claude asks only the basics (name, contact, resume, work authorization) and how you want to apply (job profiles, sites, how many per run).
- **It learns as you apply.** When a form asks something new (salary, notice period, "how did you hear about us"), Claude asks you once, fills it, and saves the answer. The next form needs no question.
- **It builds your experience bank** with you: every true point about every job, in `me/experience-bank.md`.
- **It tailors a resume to each job** from that bank (never inventing anything), and scores jobs against it (0–100) to skip poor matches.
- **Or it uses your one resume (single resume mode).** At the start of each session, Claude asks which mode you want. In single resume mode, it uploads the same resume to every job and applies only to jobs that score 50 or more against that resume.
- **It gets better for everyone.** When Claude meets a site it cannot fill well, it writes an adapter for that site. Every few adapters, it suggests that you share them back to this repo.

Your data stays on your computer, in `me/`. That folder is never committed.

## Setup (once, about 5 minutes)

You need Chrome, [Node.js](https://nodejs.org) 18 or newer, and [Claude Code](https://claude.com/claude-code). For tailored resumes you also need [tectonic](https://tectonic-typesetting.github.io) (`brew install tectonic` on macOS).

1. **Get the code and install:**

   ```
   git clone https://github.com/vishalkumar1301/formhand.git formhand
   cd formhand/server && npm install
   ```

2. **Load the extension:**
   1. In Chrome, open `chrome://extensions`.
   2. Turn on **Developer mode**.
   3. Click **Load unpacked** and choose the `formhand/extension/` folder.

3. **Add the MCP server to Claude Code.** Run this from the `formhand` folder:

   ```
   claude mcp add formhand --scope user -- node "$(pwd)/server/index.js"
   ```

4. **Start Claude Code in the `formhand` folder** and approve the `formhand` server. The extension icon shows a green **on** badge when it is connected. Starting in this folder is best: Claude then also reads `CLAUDE.md`, which tells it how to write site adapters.

5. **Say "set me up"** (or just "apply to jobs"). Claude reads Formhand's instructions and starts onboarding.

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

- Type passwords or create accounts. On a site that needs a password, click the Formhand toolbar icon, then **Fill password**. This works on macOS only and uses your Keychain. Claude never sees the password.
- Solve captchas or type verification codes. You do those.
- Use "Apply with LinkedIn" or "Autofill from resume" shortcuts.

## Sharing improvements

`ADAPTERS.md` lists the sites that work. When Claude writes or fixes an adapter, it pushes the change to your fork of this repo and opens a pull request. The repo owner reviews and merges it, so everyone gets the new sites after the next `git pull`. Only the owner merges into `main`. Claude sets up your fork once with `gh repo fork --remote`. See `CLAUDE.md` for how adapters work and how sharing works.

## Use at your own risk

Some job sites (LinkedIn especially) do not allow automated tools in their terms of use, and may limit or close accounts that use them. You decide where to use Formhand, and you review every application before it is sent. Formhand comes with no warranty (see `LICENSE`).

## License

MIT. See `LICENSE`.

## Files

| Path                     | What                                                                  |
|--------------------------|-----------------------------------------------------------------------|
| `server/`                | MCP server: tools, onboarding instructions, profile, job score        |
| `extension/`             | Chrome extension: reads and fills forms; `adapters/` per site         |
| `CLAUDE.md`              | Notes for Claude: architecture, writing adapters, sharing them        |
| `ADAPTERS.md`            | Every site tried, its status and tips                                 |
| `guides/`                | How Claude builds your experience bank and tailors a resume per job   |
| `templates/resume.tex`   | The resume layout                                                     |
| `LICENSE`                | MIT license                                                           |
| `me/`                    | Your profile, saved answers, experience bank and resumes. Never committed (see `me/README.md`) |
