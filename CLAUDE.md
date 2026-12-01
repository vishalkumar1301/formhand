# Formhand: notes for Claude

Formhand is a Chrome extension plus a local MCP server. Claude reads and fills job application forms with MCP tool calls, with no screenshots. It is shared between friends: **every new site adapter makes it better for everyone, so add adapters and send them back to the shared repo** (see "Share your adapter" below).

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

## Share your adapters (every 2–3 changes, always ask the user first)

Collect the changes, then share them together. A change is any new adapter, a fix to an adapter, a fix to the generic adapter (`content.js`), or a new row in `ADAPTERS.md`.

To know how many changes wait, run `git status` (uncommitted work) and `git log origin/main..` (local commits not yet pushed).

**After 2 or 3 changes**, at a natural pause such as after an application is submitted (not in the middle of a form), suggest:

> I've improved Formhand for <site A>, <site B> (and <site C>). I suggest we commit and push these to the shared Formhand repo, so everyone who uses Formhand gets them and it keeps growing. OK to push?

If they say yes:

1. **Check what will go up.** Run `git status` and `git diff`. Only Formhand code and `ADAPTERS.md` may go up. Never `me/`, never a resume, never personal answers, emails, phone numbers or tokens. If any of these are in the diff, take them out first.
2. **Branch, commit and push:**

   ```
   git checkout -b adapters/<short-name>        # e.g. adapters/workday-icims
   git add extension/ ADAPTERS.md               # only the changed Formhand files
   git commit -m "Adapters: <site A>, <site B>: <what each fixes>"
   git push -u origin adapters/<short-name>
   ```

3. **Open a pull request** with `gh pr create --fill` (or give the user the link that `git push` prints).
   - In the description, for each site, write what did not work and what the change does.
   - Do not merge it yourself. A repo owner reviews it.
4. **Go back to `main`** (`git checkout main`), and after the merge run `git pull`.

If they say no or "later", keep the changes local. Suggest it again after the next 2–3 changes.

At the start of a session, if the user has not pulled for a while, offer to run `git pull`. Other people's new adapters then arrive.
