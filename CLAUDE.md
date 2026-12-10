# Formhand: notes for Claude

Formhand is a Chrome extension plus a local MCP server. Claude reads and fills job application forms with MCP tool calls, with no screenshots. It is shared between friends: **every new site adapter makes it better for everyone, so add adapters and send them back to the shared repo** (see "Stay in sync with the shared repo" below).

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
| `guides/`                  | `experience-bank.md` (build the user's bank), `tailor-resume.md` (one resume per job)      |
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

Several people use Formhand. Each person's Claude makes it better: new adapters, adapter fixes, script fixes. Pull theirs often, and send yours back.

**Only the repo owner (`vishalkumar1301`) pushes to `main`.** Everyone else never pushes to `main`, never merges, and never force-pushes: send every change as a pull request into `main`. Check who the user is with `gh api user --jq .login`.

### One-time setup: your fork

If the user is not the repo owner, set up a fork once, so your branches go to your own copy and the pull requests go to the shared repo:

```
gh repo fork vishalkumar1301/formhand --remote --remote-name fork   # makes <your-github-name>/formhand and adds it as the "fork" remote
git remote -v                                                      # origin = shared repo (pull), fork = your copy (push)
```

If `gh` is not logged in, ask the user to run `gh auth login`. Run the setup only once: if `git remote -v` already shows `fork`, skip it.

### Pull often

Pull the latest `main` from the shared repo:

- at the start of every session, before the first application;
- after every 15–20 applications, at a pause between jobs (never in the middle of a form).

```
git checkout main
git pull --rebase --autostash origin main
```

`--autostash` keeps your own uncommitted changes. If the pull has a conflict, stop, tell the user, and fix it with them. After a pull that changed `extension/content.js`, `extension/background.js` or the manifest, call `reload_extension`. After a pull that changed `server/`, tell the user to restart Claude Code so the MCP server loads the new code.

### Push your changes every 15–20 applications

A change is anything in Formhand's shared files: a new or fixed adapter (`extension/adapters/`), `registry.json`, the generic adapter (`content.js`), `background.js`, the server scripts (`server/`), the guides, the template, or `ADAPTERS.md`. To see what waits, run `git status` and `git log origin/main..`.

**After every 15–20 applications**, at a pause between jobs, if there are changes, push them on a new branch and open a pull request into `main`. Tell the user in one line what you pushed and give the pull request link.

1. **Check what will go up.** Run `git status` and `git diff`. Only Formhand code, guides, templates and `ADAPTERS.md` may go up. Never `me/`, never a resume, never personal answers, names, emails, phone numbers or tokens. If any of these are in the diff, take them out first. If you are not sure, ask the user before you push.
2. **Pull first** (see "Pull often"), so the branch starts from the latest `main`.
3. **Branch, commit and push:**

   ```
   git checkout -b <your-github-name>/<short-name>   # e.g. rohn17/workday-icims
   git add extension/ server/ guides/ templates/ ADAPTERS.md   # only the changed Formhand files
   git commit -m "<Area>: <what changed and why>"           # e.g. "Adapters: Workday, iCIMS: dropdowns pick"
   git push -u fork <your-github-name>/<short-name>        # the repo owner pushes to origin instead
   ```

4. **Open a pull request into the shared `main`:** `gh pr create --repo vishalkumar1301/formhand --base main --head <your-github-name>:<your-github-name>/<short-name> --fill` (or give the user the link that `git push` prints).
   - In the description, for each change, write what did not work and what the change does.
   - Do not merge it yourself. A repo owner reviews it.
5. **Go back to `main`** (`git checkout main`). Your changes come back with the next pull, after the merge.

If there are no changes, push nothing.
