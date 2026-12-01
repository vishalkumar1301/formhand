// Formhand page script (runs in every frame). The generic adapter: reads and fills plain HTML forms
// and common ARIA widgets. Site adapters (Workday, LinkedIn, iCIMS...) will go in adapters/ later.

(() => {
  // Run once per frame. After an extension reload the old copy is cut off (chrome.runtime.id is gone): replace it.
  if (window.__formhand && window.__formhand.alive && window.__formhand.alive()) return;

  const ATTR = "data-formhand-id";
  // Continue after ids an earlier copy already put on the page.
  let counter = Math.max(0, ...[...document.querySelectorAll("[data-formhand-id]")].map((e) => Number(e.getAttribute("data-formhand-id")) || 0));

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function idOf(el) {
    let id = el.getAttribute(ATTR);
    if (!id) { id = String(++counter); el.setAttribute(ATTR, id); }
    return id;
  }

  function byId(id) {
    const el = document.querySelector(`[${ATTR}="${CSS.escape(id)}"]`);
    if (!el) throw new Error(`No element with id ${id}. The page may have changed: call get_form again.`);
    return el;
  }

  function visible(el) {
    if (!el.isConnected) return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none") return false;
    return el.getClientRects().length > 0;
  }

  // ---------- Labels ----------

  function textOfIds(ids) {
    return clean(ids.split(/\s+/).map((i) => document.getElementById(i)?.innerText || "").join(" "));
  }

  // Text of an element without the text of form controls inside it.
  function ownText(node) {
    const copy = node.cloneNode(true);
    copy.querySelectorAll("select, option, input, textarea, script, style, [role=listbox]").forEach((n) => n.remove());
    return clean(copy.innerText ?? copy.textContent);
  }

  function labelFor(el) {
    const lb = el.getAttribute("aria-labelledby");
    if (lb) { const t = textOfIds(lb); if (t) return t; }
    if (el.labels && el.labels.length) {
      const t = clean([...el.labels].map((l) => ownText(l)).join(" "));
      if (t) return t;
    }
    const al = el.getAttribute("aria-label");
    if (al) return clean(al);
    // Walk up a few levels and take the first short text that is not just this field.
    let node = el.parentElement;
    for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
      const t = ownText(node);
      if (t && t.length <= 250) return t;
      if (t.length > 250) break;
    }
    return clean(el.getAttribute("placeholder") || el.getAttribute("name") || el.id || "");
  }

  function describedBy(el) {
    const d = el.getAttribute("aria-describedby");
    return d ? textOfIds(d) : "";
  }

  function isRequired(el) {
    return el.required || el.getAttribute("aria-required") === "true";
  }

  // ---------- Scan ----------

  function groupLabel(radios) {
    const first = radios[0];
    const rg = first.closest("[role=radiogroup], [role=group]");
    if (rg) {
      const lb = rg.getAttribute("aria-labelledby");
      if (lb && textOfIds(lb)) return textOfIds(lb);
      if (rg.getAttribute("aria-label")) return clean(rg.getAttribute("aria-label"));
    }
    const fs = first.closest("fieldset");
    if (fs) { const lg = fs.querySelector("legend"); if (lg && clean(lg.innerText)) return clean(lg.innerText); }
    // All radios share one aria-label: that is the question (LinkedIn Easy Apply).
    const al = first.getAttribute("aria-label");
    if (al && radios.length > 1 && radios.every((r) => r.getAttribute("aria-label") === al)) return clean(al);
    // Nearest ancestor holding all radios, minus the option labels.
    let node = first.parentElement;
    while (node && !radios.every((r) => node.contains(r))) node = node.parentElement;
    for (let i = 0; i < 3 && node; i++, node = node.parentElement) {
      const copy = node.cloneNode(true);
      copy.querySelectorAll("input, label").forEach((n) => n.remove());
      const t = clean(copy.innerText ?? copy.textContent);
      if (t && t.length <= 300) return t;
    }
    return first.name || "";
  }

  function optionLabel(input) {
    const lt = input.labels && input.labels.length ? clean([...input.labels].map((l) => l.innerText).join(" ")) : "";
    if (lt) return lt;
    // Smallest ancestor that holds only this radio and has text (the option text sits next to an empty label).
    let n = input.parentElement;
    for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
      if (n.querySelectorAll('input[type="radio"]').length > 1) break;
      const t = clean(n.innerText);
      if (t) return t;
    }
    const al = input.getAttribute("aria-label");
    if (al) return clean(al);
    return input.value;
  }

  // ---------- Site adapters ----------
  // An adapter file (adapters/<site>.js) calls window.__formhand.register({ ... }) with:
  //   name:     "workday"
  //   fields(): [{ el, type, label, required, value, options, ... }]  widgets the generic scan reads badly.
  //             The generic scan skips every element inside an adapter field's el.
  //   fill(el, value): async; fills one of its own fields; returns { ok, value } like the generic fill.
  //   buttons(): optional [{ el, text }] extra buttons (for example job cards on a search page).
  //   scope():   optional; the element(s) the generic scan reads. Everything outside is left out.
  //   ignore:    optional CSS selector; the generic scan leaves out anything inside a match.
  //   info():    optional object added to get_form's result (for example the open job's title and company).
  // Helpers for adapters: window.__formhand.h (clean, sleep, visible, labelFor, ownText, setNativeValue, pick, chooseAriaOption).
  const adapters = new Map();
  const AD = "data-formhand-adapter";

  function adapterFields() {
    const out = [];
    for (const a of adapters.values()) {
      if (!a.fields) continue;
      let list = [];
      try { list = a.fields() || []; } catch (e) { console.warn(`[formhand] adapter ${a.name}.fields failed`, e); }
      for (const { el, ...f } of list) {
        if (!el) continue;
        el.setAttribute(AD, a.name);
        out.push({ id: idOf(el), adapter: a.name, ...f });
      }
    }
    return out;
  }

  function adapterScope() {
    let roots = [document];
    const ignores = [];
    for (const a of adapters.values()) {
      try {
        if (a.scope) { const r = [].concat(a.scope() || []).filter(Boolean); if (r.length) roots = r; }
      } catch {}
      if (a.ignore) ignores.push(a.ignore);
    }
    return { roots, ignore: ignores.join(", ") };
  }

  function scan(includeHidden) {
    const fields = adapterFields();
    const owned = [...document.querySelectorAll(`[${AD}]`)];
    const { roots, ignore } = adapterScope();
    const left = (el) => owned.some((o) => o.contains(el)) || (ignore && el.closest(ignore));
    const all = (sel) => [...new Set(roots.flatMap((r) => [...r.querySelectorAll(sel)]))];
    const seenRadioGroups = new Set();
    const els = all("input, select, textarea, [contenteditable=true], [role=combobox], [role=checkbox], [role=switch], [role=radiogroup]");

    for (const el of els) {
      if (left(el)) continue;
      const tag = el.tagName.toLowerCase();
      const type = tag === "input" ? (el.type || "text").toLowerCase() : tag;
      if (["hidden", "submit", "button", "reset", "image"].includes(type)) continue;
      if (el.closest(`[${ATTR}-skip]`)) continue;
      const isFile = type === "file";
      if (!isFile && !includeHidden && !visible(el)) continue;
      if (el.disabled) continue;

      // Native radio group: one field per name.
      if (type === "radio") {
        const name = el.name || idOf(el);
        if (seenRadioGroups.has(name)) continue;
        seenRadioGroups.add(name);
        const radios = el.name
          ? [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)].filter((r) => includeHidden || visible(r) || visible(r.parentElement))
          : [el];
        const checked = radios.find((r) => r.checked);
        fields.push({
          id: idOf(el), type: "radio", label: groupLabel(radios), required: radios.some(isRequired),
          value: checked ? optionLabel(checked) : "", options: radios.map(optionLabel),
        });
        continue;
      }

      // ARIA radio group (custom radios).
      const role = el.getAttribute("role");
      // A role=radiogroup around native radios: the radios are listed as their own group, so skip the wrapper.
      if (role === "radiogroup" && el.querySelector('input[type="radio"]')) continue;
      if (role === "radiogroup") {
        const opts = [...el.querySelectorAll("[role=radio]")];
        const checked = opts.find((o) => o.getAttribute("aria-checked") === "true");
        fields.push({
          id: idOf(el), type: "radio", label: labelFor(el), required: isRequired(el),
          value: checked ? clean(checked.innerText || checked.getAttribute("aria-label")) : "",
          options: opts.map((o) => clean(o.innerText || o.getAttribute("aria-label"))),
        });
        continue;
      }

      const f = { id: idOf(el), type, label: labelFor(el), required: isRequired(el) };
      // Bot traps ("This input is for robots only, do not enter if you're human"): never list them.
      if (/robots only|if you('|’)?re human|leave (this )?(field )?(blank|empty)/i.test(f.label)) continue;
      const hint = describedBy(el);
      if (hint && hint !== f.label) f.hint = hint;

      if (type === "checkbox" || role === "checkbox" || role === "switch") {
        f.type = "checkbox";
        f.value = type === "checkbox" ? el.checked : el.getAttribute("aria-checked") === "true";
      } else if (tag === "select") {
        f.value = el.selectedIndex >= 0 ? clean(el.options[el.selectedIndex].text) : "";
        const opts = [...el.options].map((o) => clean(o.text)).filter(Boolean);
        // Long lists (countries, phone codes) cost many tokens: give the count; fill_fields matches by text.
        if (opts.length > 30) f.optionsCount = opts.length; else f.options = opts;
        if (el.multiple) f.multiple = true;
      } else if (isFile) {
        f.value = [...(el.files || [])].map((x) => x.name).join(", ");
        if (el.accept) f.accept = el.accept;
        if (!visible(el)) f.hidden = true;
      } else if (role === "combobox" && tag !== "input") {
        f.type = "combobox";
        f.value = clean(el.innerText || el.getAttribute("aria-valuetext") || "");
      } else if (el.isContentEditable && tag !== "input" && tag !== "textarea") {
        f.type = "richtext";
        f.value = clean(el.innerText);
      } else {
        if (role === "combobox") f.type = "combobox";
        // Never return a password: only whether the box is filled.
        f.value = type === "password" ? (el.value ? "(filled, hidden)" : "") : el.value;
        if (el.maxLength > 0) f.maxLength = el.maxLength;
      }
      if (el.getAttribute("aria-invalid") === "true") f.invalid = true;
      fields.push(f);
    }

    // Buttons and button-like links.
    const buttons = [];
    for (const a of adapters.values()) {
      if (!a.buttons) continue;
      try { for (const b of a.buttons() || []) if (b.el) buttons.push({ id: idOf(b.el), text: b.text, adapter: a.name }); } catch {}
    }
    for (const b of all("button, input[type=submit], input[type=button], [role=button], a[href]")) {
      if (!visible(b) || b.disabled || b.closest("[role=listbox]")) continue;
      if (b.hasAttribute(ATTR) && buttons.some((x) => x.id === b.getAttribute(ATTR))) continue;
      if (left(b)) continue;
      // Skip ordinary navigation links; keep links that look like actions.
      const text = clean(b.innerText || b.value || b.getAttribute("aria-label") || "");
      if (!text) continue;
      if (b.tagName === "A" && !/apply|next|continue|submit|upload|back|review|save|add|start|sign in|log in|autofill/i.test(text)) continue;
      if (text.length > 80) continue;
      buttons.push({ id: idOf(b), text, ...(b.type === "submit" ? { submit: true } : {}) });
    }

    // Error messages.
    const errors = [];
    for (const e of document.querySelectorAll("[role=alert], [aria-live=assertive], .error, .errors, [class*=error-message], [class*=errorMessage], [data-automation-id*=error]")) {
      const t = clean(e.innerText);
      if (t && visible(e) && t.length < 300 && !errors.includes(t)) errors.push(t);
    }

    const info = {};
    for (const a of adapters.values()) { try { if (a.info) Object.assign(info, a.info() || {}); } catch {} }
    return { url: location.href, adapters: [...adapters.keys()], info, fields, buttons, errors };
  }

  // ---------- Inspect (for writing adapters) ----------

  function inspect(selector, limit, maxHtml) {
    const els = [...document.querySelectorAll(selector)].slice(0, limit);
    return {
      url: location.href,
      count: document.querySelectorAll(selector).length,
      elements: els.map((el) => {
        // Work on a copy with every password value removed (React copies values into the HTML).
        const copy = el.cloneNode(true);
        const pw = (n) => n.tagName === "INPUT" && (n.getAttribute("type") || "").toLowerCase() === "password";
        for (const n of [copy, ...copy.querySelectorAll("input")]) if (pw(n)) n.removeAttribute("value");
        const attrs = {};
        for (const a of copy.attributes) {
          if (/^(id|class|role|name|type|href|for|data-|aria-|placeholder|value)/.test(a.name)) attrs[a.name] = a.value.slice(0, 150);
        }
        return {
          tag: el.tagName.toLowerCase(), attrs, visible: visible(el),
          text: clean(el.innerText || el.textContent).slice(0, 200),
          html: copy.outerHTML.replace(/\s+/g, " ").slice(0, maxHtml),
        };
      }),
    };
  }

  // ---------- Fill ----------

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const norm = (s) => clean(s).toLowerCase();

  // Best option match: exact, then starts-with, then whole-word, then contains
  // (whole-word first so "Asian" does not pick "Caucasian").
  function pick(options, wanted, textOf) {
    const w = norm(wanted);
    const word = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`, "i");
    return options.find((o) => norm(textOf(o)) === w)
      || options.find((o) => norm(textOf(o)).startsWith(w))
      || options.find((o) => word.test(norm(textOf(o))))
      || options.find((o) => norm(textOf(o)).includes(w));
  }

  async function chooseAriaOption(value) {
    for (let i = 0; i < 10; i++) {
      await sleep(150);
      const opts = [...document.querySelectorAll("[role=option]")].filter(visible);
      const o = opts.length && pick(opts, value, (x) => x.innerText || x.getAttribute("aria-label"));
      if (o) { o.scrollIntoView({ block: "nearest" }); o.click(); return true; }
    }
    return false;
  }

  async function fill(id, value) {
    const el = byId(id);
    const a = adapters.get(el.getAttribute(AD));
    if (a && a.fill) return a.fill(el, value);
    const tag = el.tagName.toLowerCase();
    const type = tag === "input" ? (el.type || "text").toLowerCase() : tag;
    const role = el.getAttribute("role");
    el.scrollIntoView({ block: "center" });

    if (type === "radio") {
      const radios = el.name ? [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)] : [el];
      const r = pick(radios, String(value), optionLabel);
      if (!r) return { ok: false, error: `No option "${value}". Options: ${radios.map(optionLabel).join(" | ")}` };
      r.click();
      return { ok: r.checked, value: optionLabel(r) };
    }

    if (role === "radiogroup") {
      const opts = [...el.querySelectorAll("[role=radio]")];
      const o = pick(opts, String(value), (x) => x.innerText || x.getAttribute("aria-label"));
      if (!o) return { ok: false, error: `No option "${value}".` };
      o.click();
      return { ok: true, value: clean(o.innerText) };
    }

    if (type === "checkbox" || role === "checkbox" || role === "switch") {
      const want = value === true || /^(true|yes|on|1)$/i.test(String(value));
      const now = type === "checkbox" ? el.checked : el.getAttribute("aria-checked") === "true";
      if (now !== want) el.click();
      const after = type === "checkbox" ? el.checked : el.getAttribute("aria-checked") === "true";
      return { ok: after === want, value: after };
    }

    if (tag === "select") {
      const o = pick([...el.options], String(value), (x) => x.text);
      if (!o) return { ok: false, error: `No option "${value}". Options: ${[...el.options].map((x) => clean(x.text)).join(" | ")}` };
      setNativeValue(el, o.value);
      return { ok: true, value: clean(o.text) };
    }

    if (role === "combobox" && tag !== "input") {
      el.click();
      const done = await chooseAriaOption(String(value));
      return done ? { ok: true, value: clean(el.innerText) } : { ok: false, error: `Opened the list but found no option "${value}".` };
    }

    if (el.isContentEditable && tag !== "input" && tag !== "textarea") {
      el.focus();
      document.execCommand("selectAll", false);
      document.execCommand("insertText", false, String(value));
      return { ok: true, value: clean(el.innerText) };
    }

    if (type === "password") {
      return { ok: false, error: "Formhand never fills passwords through MCP. Ask the user to click the Formhand icon → Fill password." };
    }

    // Text-like input or textarea (also typeahead inputs with role=combobox).
    // Typeahead / select inputs (role=combobox): in the top frame use real input — click, select all, type,
    // then click the matching option — because many widgets (Eightfold, react-select) ignore script-set values.
    if ((role === "combobox" || el.getAttribute("aria-autocomplete")) && window === window.top) {
      const want = String(value);
      const listId = el.getAttribute("aria-controls") || el.getAttribute("aria-owns");
      const options = () => {
        const list = listId && document.getElementById(listId);
        // role=option (most), role=gridcell (Oracle HCM cx-select, aria-haspopup="grid").
        return [...(list || document).querySelectorAll('[role="option"], [role="gridcell"]')].filter(visible);
      };
      const findOption = async (tries) => {
        for (let i = 0; i < tries; i++) {
          await sleep(150);
          const opts = options();
          const o = opts.length && pick(opts, want, (x) => x.innerText || x.getAttribute("aria-label"));
          if (o) return o;
        }
        return null;
      };
      // 1) Open the list and click the option if it is there (plain select-style dropdowns).
      await realClick(el);
      let o = await findOption(5);
      // 2) Otherwise type to search (typeaheads such as City or School).
      if (!o) {
        await realSelectAll(); await realKey("Backspace"); // clear first, so retyping the same text still fires a search
        await realType(want);
        o = await findOption(15);
      }
      if (o) {
        const before = el.value;
        await realClick(o);
        await sleep(150);
        // The click can miss the option (Rippling): if the list is still open and nothing changed, use the keyboard.
        // The list may re-render, so find the option again by its text.
        const label = clean(o.innerText);
        if (el.value === before && el.matches("input") && options().length) {
          const idx = options().findIndex((x) => clean(x.innerText) === label);
          if (idx >= 0) {
            el.focus();
            for (let i = 0; i <= idx; i++) await realKey("ArrowDown");
            await realKey("Enter");
            await sleep(200);
          }
          // Last try: script mouse events on the option.
          const again = options().find((x) => clean(x.innerText) === label);
          if (el.value === before && again) {
            for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
              again.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
            }
            await sleep(200);
          }
        }
        // Close a list that stays open, so it cannot catch the next click.
        if (el.getAttribute("aria-expanded") === "true") await realKey("Escape");
        return { ok: true, value: el.value || clean(o.innerText), pickedOption: true };
      }
      await realKey("Escape");
      return { ok: false, value: el.value, pickedOption: false, error: `No option matching "${want}". Visible options: ${options().slice(0, 10).map((x) => clean(x.innerText)).join(" | ")}` };
    }

    el.focus();
    setNativeValue(el, String(value));
    if (role === "combobox" || el.getAttribute("aria-autocomplete")) {
      const chosen = await chooseAriaOption(String(value));
      el.blur();
      return { ok: true, value: el.value, pickedOption: chosen };
    }
    el.blur();
    if (el.value === String(value) || window !== window.top) return { ok: el.value === String(value), value: el.value };

    // The page threw the script value away (custom autocompletes such as Lever's location): type it for real,
    // then pick a matching suggestion if a list appears next to the box.
    await realClick(el);
    await realSelectAll(); await realKey("Backspace"); // clear first, so retyping the same text still fires a search
    await realType(String(value));
    const near = el.closest("li, .application-question, .field, div") || el.parentElement;
    for (let i = 0; i < 15; i++) {
      await sleep(200);
      const opts = [...(near.parentElement || near).querySelectorAll('[role="option"], [class*="result" i] > *, [class*="suggest" i] > *, [class*="dropdown" i] [class*="item" i]')]
        .filter((o) => visible(o) && clean(o.innerText) && !/no .*found|loading/i.test(o.innerText));
      const o = opts.length && pick(opts, String(value).split(",")[0], (x) => x.innerText);
      if (o) { await realClick(o); await sleep(200); return { ok: true, value: el.value, pickedOption: true, typed: true }; }
    }
    return { ok: !!el.value, value: el.value, typed: true };
  }

  function setFile(input, name, mime, data) {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], name, { type: mime }));
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return [...input.files].map((f) => f.name).join(", ");
  }

  // id may be a file input, or an "Upload" button that makes the page open a file picker
  // (LinkedIn Easy Apply). For a button: catch the file input the page clicks, so no picker opens, and fill it.
  async function upload(id, name, mime, data) {
    const el = byId(id);
    if (el.tagName === "INPUT" && el.type === "file") return { ok: true, value: setFile(el, name, mime, data) };

    // The page's own JS world gets the file: a file input's click()/showPicker() or showOpenFilePicker() receives it.
    const html = document.documentElement;
    html.removeAttribute("data-formhand-caught");
    const before = new Set(document.querySelectorAll('input[type="file"]'));
    await chrome.runtime.sendMessage({ formhandFileCatch: true, on: true, file: { name, mime, data } });
    try {
      await realClick(el);
      for (let i = 0; i < 30; i++) {
        await sleep(100);
        if (html.hasAttribute("data-formhand-caught")) return { ok: true, value: name, via: "upload button" };
        const input = [...document.querySelectorAll('input[type="file"]')].find((x) => !before.has(x));
        if (input) return { ok: true, value: setFile(input, name, mime, data), via: "upload button (new input)" };
      }
      return { ok: false, error: "Clicked the button but the page asked for no file." };
    } finally {
      await chrome.runtime.sendMessage({ formhandFileCatch: true, on: false });
    }
  }

  // A real click (trusted, through background.js) in the top frame, because many sites (Workday) ignore el.click().
  // In iframes, or if the real click fails, fall back to el.click().
  async function click(id, confirmSubmit) {
    const el = byId(id);
    const text = clean(el.innerText || el.value || el.getAttribute("aria-label") || "");
    if (/submit/i.test(text) && !confirmSubmit) {
      return { ok: false, blocked: true, error: `"${text}" looks like the final submit. Ask the user first (or follow their auto-submit rule), then call click with confirmSubmit: true.` };
    }
    // An adapter can set scriptClicks: true for sites where real clicks do not land (Rippling).
    const scriptOnly = [...adapters.values()].some((a) => a.scriptClicks);
    if (window === window.top && !scriptOnly) {
      try {
        // Watch the page: if the real click changes nothing (it can miss, e.g. when Chrome is in the
        // background), fall back to a script click below.
        let changed = false;
        const mo = new MutationObserver(() => { changed = true; });
        mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
        const url = location.href;
        const r = await realClick(el);
        await sleep(500);
        mo.disconnect();
        if (r && r.ok && (changed || location.href !== url || !el.isConnected)) return { ok: true, clicked: text, real: true };
      } catch {}
    }
    el.scrollIntoView({ block: "center" });
    el.click();
    return { ok: true, clicked: text, real: false };
  }

  // ---------- Real (trusted) input, through background.js ----------
  // Works in the top frame only for now (coordinates are not offset for iframes).

  const trusted = (msg) => chrome.runtime.sendMessage({ formhandTrusted: true, ...msg });

  async function realClick(el) {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    // Wait until the element stops moving (smooth scrolling, layout shifts).
    let r = el.getBoundingClientRect();
    for (let i = 0; i < 20; i++) {
      await sleep(50);
      const n = el.getBoundingClientRect();
      if (Math.abs(n.top - r.top) < 1 && Math.abs(n.left - r.left) < 1) break;
      r = n;
    }
    const res = await trusted({ action: "click", x: r.left + r.width / 2, y: r.top + r.height / 2 });
    // A text box must have the focus before real typing; if the click landed elsewhere (Rippling), focus it here.
    if (el.matches("input, textarea") && document.activeElement !== el) el.focus();
    return res;
  }
  const realType = (text) => trusted({ action: "type", text });
  const realKey = (key) => trusted({ action: "key", key });
  const realSelectAll = () => trusted({ action: "selectAll" });

  window.__formhand = {
    alive: () => { try { return !!chrome.runtime.id; } catch { return false; } },
    register(adapter) { adapters.set(adapter.name, adapter); },
    h: { clean, sleep, visible, labelFor, ownText, setNativeValue, pick, chooseAriaOption, realClick, realType, realKey, realSelectAll },
  };

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    (async () => {
      try {
        if (msg.cmd === "scan") return reply(scan(msg.includeHidden));
        if (msg.cmd === "fill") return reply(await fill(msg.id, msg.value));
        if (msg.cmd === "upload") return reply(await upload(msg.id, msg.name, msg.mime, msg.data));
        if (msg.cmd === "click") return reply(await click(msg.id, msg.confirmSubmit));
        if (msg.cmd === "inspect") return reply(inspect(msg.selector, msg.limit, msg.maxHtml));
        if (msg.cmd === "text") {
          const t = document.body ? document.body.innerText : "";
          return reply({ url: location.href, title: document.title, text: t.slice(0, msg.maxChars), truncated: t.length > msg.maxChars });
        }
        reply({ ok: false, error: `Unknown command ${msg.cmd}` });
      } catch (e) {
        reply({ ok: false, error: String(e.message || e) });
      }
    })();
    return true; // async reply
  });
})();
