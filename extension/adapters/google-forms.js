// Formhand ATS adapter: Google Forms (docs.google.com/forms). Many small companies post jobs with a Google Form.
// Dropdown questions are a `div[role=listbox]` with `div[role=option][data-value]` children, which the generic
// scan does not list. This adapter gives each dropdown as one select field; fill with the option text.
// Opening the listbox and clicking the option need real clicks.
(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean, sleep, visible, pick, realClick, labelFor } = fh.h;

  const options = (lb) => [...lb.querySelectorAll('[role=option]')].filter((o) => o.getAttribute("data-value"));
  const selected = (lb) => lb.querySelector('[role=option][aria-selected="true"]')?.getAttribute("data-value") || "";
  const question = (lb) => {
    const item = lb.closest('[role=listitem]');
    const head = item?.querySelector('[role=heading]');
    return clean(head?.innerText || labelFor(lb) || "").replace(/\s*\*$/, "");
  };
  const isRequired = (lb) => !!lb.closest('[role=listitem]')?.querySelector('[aria-label="Required question"]') || /\*\s*$/.test(clean(lb.closest('[role=listitem]')?.querySelector('[role=heading]')?.innerText || ""));

  fh.register({
    name: "google-forms",
    kind: "ats",

    fields() {
      return [...document.querySelectorAll('div[role=listbox]')].filter(visible).map((lb) => ({
        el: lb,
        type: "select",
        label: question(lb),
        required: isRequired(lb),
        value: selected(lb),
        options: options(lb).map((o) => o.getAttribute("data-value")),
      }));
    },

    async fill(el, value) {
      const want = String(value);
      const opts = options(el);
      const target = pick(opts, want, (o) => o.getAttribute("data-value"));
      if (!target) return { ok: false, error: `No option "${want}". Options: ${opts.map((o) => o.getAttribute("data-value")).join(" | ")}` };
      const v = target.getAttribute("data-value");
      // Closed, the listbox box spans all hidden options: click the shown (selected) item to open it.
      const shownNow = el.querySelector('[role=option][aria-selected="true"]') || el;
      await realClick(shownNow);
      await sleep(600);
      // When open, the options show in a pop-up copy; click the visible one with the same value.
      const shown = [...document.querySelectorAll('[role=option]')].filter((o) => o.getAttribute("data-value") === v && visible(o));
      const o = shown[shown.length - 1] || target;
      await realClick(o);
      await sleep(400);
      return { ok: selected(el) === v, value: selected(el) };
    },
  });
})();
