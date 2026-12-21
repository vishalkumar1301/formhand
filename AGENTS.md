# Formhand: notes for Claude

Formhand is a Chrome extension plus a local MCP server. Claude reads and fills job application forms with MCP tool calls, with no screenshots. It is open source and shared by everyone who uses it: **every new site adapter makes it better for everyone, so add adapters and send them back to the shared repo** (see "Stay in sync with the shared repo" below).

How to onboard the user and how to apply: `server/instructions.md`. The MCP server also sends this file to Claude when it connects.

## How it works

Claude Code → (stdio MCP) → `server/index.js` → (WebSocket `127.0.0.1:8765`) → `extension/background.js` → `extension/content.js` in each frame of the page.

- The server accepts connections only from a `chrome-extension://` origin, so web pages cannot connect to it.
- `content.js` is the **generic adapter**. It reads and fills inputs, selects, textareas, radios, checkboxes, ARIA comboboxes and file inputs in every frame, iframes too.
- Field and button ids look like `"<frameId>:<n>"`. They stay the same until the page reloads.
- `click` refuses a Submit button unless it gets `confirmSubmit: true`.
- Real input (`realClick`, `realType`, `realKey`) goes through `chrome.debugger`. Many widgets ignore script events: react-select, Workday and most typeaheads. Chrome shows a "debugging" bar while real input runs. It works in the top frame only.

| Path                       | What                                                                                       |
|----------------------------|--------------------------------------------------------------------------------------------|
| `server/index.js`          | MCP server and its tools                                                                   |
| `server/instructions.md`   | Onboarding and applying instructions, sent to Claude on connect                            |
| `server/profile.js`        | The user's profile (`me/profile.json`): basics, saved answers, rules, scoring setup        |
| `server/score.js`          | `score_job`: the term list (`TERMS`) and the weights                                       |
| `extension/content.js`     | The generic adapter, and the adapter API (comment at "Site adapters")                      |
| `extension/background.js`  | Service worker: routes commands to tabs and frames, real input, captcha guard              |
| `extension/adapters/`      | Site adapters, and `registry.json` (URL regex → adapter file)                              |
| `ADAPTERS.md`              | Every site tried, with its status and notes                                                |
| `guides/`                  | `experience-bank.md` (build the user's bank)                                               |
| `resume-adapters/`         | Resume adapters: strategies for tailoring a resume to one job. Default `tech-ats.md`; see its `AGENTS.md` |
| `scoring-adapters/`        | Scoring adapters: strategies for scoring a job. Default `tech-terms.md` (`score_job`); see its `AGENTS.md` |
| `templates/resume.tex`     | The resume layout (LaTeX; build with tectonic)                                             |
| `me/`                      | The user's own data: profile, experience bank, resumes. **Never commit it** (only `me/README.md` is in git). |

## Writing a site adapter

Write one when a site's form does not work through the generic adapter:

- a field is missing from `get_form`;
- a fill does not hold;
- a dropdown will not pick;
- the page will not go on.

1. **Find out why.**
   - Call `inspect` with a CSS selector around the field. It shows the tag, role, aria-* and data-* attributes, and the start of the HTML.
   - Look for the site's stable hooks: ids, `name`, `role`, `aria-*`, `data-*`. **Never use generated class names** (such as `css-1x2y3z` or `_a8f3`). They change with each deploy.
2. **Make the file** `extension/adapters/<site>.js`:

   ```js
   // Formhand ATS adapter: <Site> (<url pattern>). What it fixes and why, in 2–4 lines.
   (() => {
     const fh = window.__formhand;
     if (!fh || !fh.register) return;
     const { clean, sleep } = fh.h;
     fh.register({
       name: "<site>",
       kind: "ats",              // "ats" = where applications are filled; "board" = where jobs are found
       // Use only the parts you need:
       // fields(): [{ el, type, label, required, value, options }]  widgets the generic scan reads badly
       // fill(el, value): async → { ok, value }                       fills one of your own fields
       // buttons(): [{ el, text }]                                   buttons the generic scan misses
       // scope(): element                                            the part of the page to read
       // ignore: "css selector"                                      parts to leave out
       // info(): { ... }                                             extra data in get_form's result
       // scriptClicks: true                                          when real clicks do not land on this site
     });
   })();
   ```

   - The full API is in the comment at "Site adapters" in `extension/content.js`.
   - Look at the existing adapters for patterns:
     - `greenhouse.js`: react-select dropdowns;
     - `ashby.js`: Yes/No button pairs and radio groups;
     - `linkedin.js`: a job board with `info()`, `scope()` and pop-up menus;
     - `rippling.js`: `scriptClicks`.
3. **Register it** in `extension/adapters/registry.json`:

   ```json
   { "match": "^https://<host regex>/", "file": "<site>.js", "kind": "ats" }
   ```

4. **Test it right away.** Adapters and `registry.json` are injected on every command, so you do not need to reload. Call `get_form` again and finish the application with it.
   - Edits to `content.js`, `background.js` or the manifest are different. They need `reload_extension`, and then a page reload.
   - Adapter files run again on every command. Keep state on `window.__formhand.state`, not in the file's closure.
5. **Update `ADAPTERS.md`.** Add or update the site's row: its status (works / partly / fails), the adapter, what it handles, and any tips (for example "Location: type the full option text").

Keep adapters general. An adapter must work for every company on that site. Do not put the user's own answers, names or company-specific values in an adapter: those belong in `me/profile.json`.

## Stay in sync with the shared repo (per the repo owner)

Formhand is open source (MIT) at `github.com/vishalkumar1301/formhand`. Each person's Claude makes it better: new adapters, adapter fixes, script fixes. Pull other people's changes often, and send yours back.

**Only the repo owner (`vishalkumar1301`) pushes to or merges into `main`.** No one else has write access. Everyone else works in their own fork and opens a pull request; the owner reviews and merges it. Never merge, and never force-push. Check who the user is with `gh api user --jq .login`. If `gh` is not logged in, ask the user to run `gh auth login`.

### One-time fork setup (everyone except the owner)

A user who set up with `gh repo fork vishalkumar1301/formhand --clone` (README "Setup") already has this. A user who cloned the shared repo directly (older setup) runs this once in the `formhand` folder; `me/` is not touched:

```
gh repo fork --remote
```

It makes the user's fork on GitHub, renames the original remote to `upstream`, and points `origin` at the fork. Check with `git remote -v`: `upstream` must be `vishalkumar1301/formhand`, `origin` the user's fork. The owner has no fork: for the owner, `origin` is the shared repo, so read `upstream` as `origin` below.

### Pull often

Pull the latest `main` from the shared repo:

- at the start of every session, before the first application;
- after every 15–20 applications, at a pause between jobs (never in the middle of a form).

```
git checkout main
git pull --rebase --autostash upstream main
```

`--autostash` keeps your own uncommitted changes. If the pull has a conflict, stop, tell the user, and fix it with them. After a pull that changed `extension/content.js`, `extension/background.js` or the manifest, call `reload_extension`. After a pull that changed `server/`, tell the user to restart Claude Code so the MCP server loads the new code.

### Send your changes every 15–20 applications

A change is anything in Formhand's shared files: a new or fixed adapter (`extension/adapters/`), `registry.json`, the generic adapter (`content.js`), `background.js`, the server scripts (`server/`), the guides, the template, or `ADAPTERS.md`. To see what waits, run `git status` and `git log upstream/main..`.

**After every 15–20 applications**, at a pause between jobs, if there are changes, push them to the fork on a new branch and open a pull request into the shared repo's `main`. Tell the user in one line what you sent and give the pull request link.

1. **Check what will go up.** Run `git status` and `git diff`. Only Formhand code, guides, templates, shared resume and scoring adapters, and `ADAPTERS.md` may go up. Never `me/`, never a resume, never personal answers, names, emails, phone numbers or tokens. If any of these are in the diff, take them out first. If you are not sure, ask the user before you push. The repo is public: anything pushed can be seen by anyone.
2. **Pull first** (see "Pull often"), so the branch starts from the latest `main`.
3. **Branch, commit and push to the fork:**

   ```
   git checkout -b <short-name>                             # e.g. workday-icims
   git add extension/ server/ guides/ templates/ resume-adapters/ scoring-adapters/ ADAPTERS.md   # only the changed Formhand files
   git commit -m "<Area>: <what changed and why>"           # e.g. "Adapters: Workday, iCIMS: dropdowns pick"
   git push -u origin <short-name>
   ```

4. **Open a pull request into the shared repo's `main`** with `gh pr create --repo vishalkumar1301/formhand --base main --fill`.
   - In the description, for each change, write what did not work and what the change does.
   - Do not merge it. The repo owner reviews and merges it.
5. **Go back to `main`** (`git checkout main`). Your changes come back with the next pull, after the merge.

If there are no changes, push nothing.

### Reviewing a pull request (the owner only)

To keep a pull request but leave out one file (for example a resume or scoring adapter not to keep): GitHub cannot drop a single file, so remove it on the contributor's branch, then merge.

```
gh pr checkout <number>
git rm <file>            # or git checkout main -- <file> to undo their change to a file that was already there
git commit -m "Leave out <file>"
git push                 # goes to the contributor's fork branch ("Allow edits by maintainers" is on by default)
gh pr merge <number> --merge
git checkout main && git pull
```

If the push is refused (the contributor turned off maintainer edits), ask them to remove the file, or merge and delete it in a follow-up commit. Tell the contributor in a comment why the file was left out.
