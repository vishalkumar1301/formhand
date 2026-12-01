// Formhand ATS adapter: Greenhouse job boards (job-boards.greenhouse.io, boards.greenhouse.io), made 2026-11-28.
// Greenhouse dropdowns are react-select widgets: an <input role=combobox class=select__input> inside .select__control,
// plus a hidden <input aria-hidden=true required> used only for validation. This adapter gives each dropdown as one
// "select" field with its options, and fills it by opening the menu and clicking the option.
// Searchable dropdowns (Country, Location (City)) are typed into first; their options load as you type.

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean, sleep, visible, pick, realClick, realType, realKey } = fh.h;

  const container = (input) => input.closest(".select") || input.closest('[class*="select__container"]') || input.parentElement.closest("div");
  const control = (input) => input.closest(".select__control");

  function label(input) {
    const lb = input.getAttribute("aria-labelledby");
    const t = lb && clean(lb.split(/\s+/).map((i) => document.getElementById(i)?.innerText || "").join(" "));
    return t || clean(input.getAttribute("aria-label") || input.id);
  }

  function currentValue(input) {
    const c = container(input);
    const single = c && c.querySelector(".select__single-value");
    const multi = c ? [...c.querySelectorAll(".select__multi-value__label")].map((m) => clean(m.innerText)) : [];
    return single ? clean(single.innerText) : multi.join(", ");
  }

  function menuOptions(input) {
    const id = input.id;
    let opts = id ? [...document.querySelectorAll(`[id^="react-select-${CSS.escape(id)}-option"]`)] : [];
    if (!opts.length) opts = [...document.querySelectorAll(".select__option")];
    return opts.filter(visible);
  }

  // react-select ignores script events here, so open it with a real click (see realClick in content.js).
  async function openMenu(input) {
    if (menuOptions(input).length) return true;
    await realClick(control(input) || input);
    for (let i = 0; i < 10; i++) {
      await sleep(100);
      if (menuOptions(input).length) return true;
    }
    return false;
  }

  async function closeMenu() {
    await realKey("Escape");
  }

  // Searchable selects (Country, Location) show options only after typing.
  const isSearch = (input) => /^(country|location|school|discipline)/i.test(label(input)); // School / Discipline (education) lists load by search too

  // Options are read by opening each menu once and cached per input. Adapter files run again on every
  // command, so keep state on window.__formhand, not in this closure.
  const optionCache = (fh.state ||= {}).greenhouseOptions ||= new WeakMap();

  fh.register({
    name: "greenhouse",
    kind: "ats",

    // The hidden validation inputs that sit next to each react-select.
    ignore: 'input[aria-hidden="true"][tabindex="-1"]',

    fields() {
      const out = [];
      for (const input of document.querySelectorAll('input.select__input[role="combobox"]')) {
        if (!visible(input)) continue;
        const f = {
          el: input,
          type: isSearch(input) ? "search-select" : "select",
          label: label(input),
          required: input.getAttribute("aria-required") === "true",
          value: currentValue(input),
        };
        if (optionCache.has(input)) f.options = optionCache.get(input);
        if (f.type === "search-select") f.hint = "Type a value; the best matching option is chosen.";
        else if (!f.options) f.hint = "Options show after the first fill (or give a guess: the error lists them).";
        if (input.getAttribute("aria-invalid") === "true") f.invalid = true;
        out.push(f);
      }
      // File inputs: name them by their group (Resume/CV, Cover Letter) instead of "Attach".
      for (const file of document.querySelectorAll('input[type="file"]')) {
        const group = file.closest('[role="group"], fieldset, .file-upload, [class*="upload"]');
        const lbId = group && group.getAttribute("aria-labelledby");
        let name = file.id === "resume" ? "Resume/CV" : file.id === "cover_letter" ? "Cover Letter" : "";
        if (!name) name = (lbId && clean(document.getElementById(lbId)?.innerText)) || clean(group?.querySelector("legend, label, .label, [class*=label]")?.innerText) || file.id;
        out.push({
          el: file, type: "file", label: name, required: file.required || /\*/.test(name),
          value: clean(group?.querySelector('[class*="filename"], [class*="file-name"], .chip')?.innerText || [...(file.files || [])].map((x) => x.name).join(", ")),
          accept: file.accept,
        });
      }
      return out;
    },

    async fill(input, value) {
      const want = String(value);
      if (isSearch(input)) {
        await realClick(control(input) || input);
        await realType(want);
        for (let i = 0; i < 25; i++) {
          await sleep(200);
          const opts = menuOptions(input).filter((o) => !/no options|loading/i.test(o.innerText));
          if (opts.length) {
            const o = pick(opts, want, (x) => x.innerText) || opts[0];
            await realClick(o);
            await sleep(200);
            return { ok: !!currentValue(input), value: currentValue(input), options: opts.slice(0, 5).map((x) => clean(x.innerText)) };
          }
        }
        await closeMenu();
        return { ok: false, error: `No options appeared after typing "${want}".` };
      }
      if (!(await openMenu(input))) return { ok: false, error: "The dropdown did not open." };
      const opts = menuOptions(input);
      optionCache.set(input, opts.map((o) => clean(o.innerText)));
      const o = pick(opts, want, (x) => x.innerText);
      if (!o) { await closeMenu(); return { ok: false, error: `No option "${want}". Options: ${opts.map((x) => clean(x.innerText)).join(" | ")}` }; }
      await realClick(o);
      await sleep(200);
      return { ok: currentValue(input) !== "", value: currentValue(input) };
    },
  });
})();
