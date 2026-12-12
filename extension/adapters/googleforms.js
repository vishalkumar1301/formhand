// Formhand ATS adapter: Google Forms (docs.google.com/forms), made 2026-12-12.
// Google Forms draws dropdowns as `[role=listbox]` with `[role=option][data-value]` children, which the
// generic scan does not list. Each dropdown becomes one field (label = the question in its listitem);
// fill it with the option text: the adapter opens the list and clicks the option with real clicks.

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean, visible, pick, realClick, sleep } = fh.h;

  const question = (lb) => {
    const item = lb.closest("[role=listitem]");
    const h = item && item.querySelector("[role=heading]");
    return clean((h && h.innerText) || (item && item.innerText.split("\n")[0]) || "").replace(/\s*\*$/, "");
  };
  const options = (lb) => [...lb.querySelectorAll("[role=option]")].filter((o) => o.getAttribute("data-value"));
  const selected = (lb) => lb.querySelector('[role=option][aria-selected="true"]')?.getAttribute("data-value") || "";

  fh.register({
    name: "googleforms",
    kind: "ats",

    fields() {
      return [...document.querySelectorAll("[role=listitem] [role=listbox]")].filter(visible).map((lb) => ({
        el: lb,
        type: "select",
        label: question(lb),
        required: lb.getAttribute("aria-required") === "true",
        value: selected(lb),
        options: options(lb).map((o) => o.getAttribute("data-value")),
      }));
    },

    async fill(lb, value) {
      const want = String(value);
      const opts = options(lb);
      const o = opts.find((x) => x.getAttribute("data-value") === want) || pick(opts, want, (x) => x.getAttribute("data-value"));
      if (!o) return { ok: false, error: `No option "${want}". Options: ${opts.map((x) => x.getAttribute("data-value")).join(" | ")}` };
      const v = o.getAttribute("data-value");
      if (lb.getAttribute("aria-expanded") !== "true") {
        lb.scrollIntoView({ block: "center" });
        await sleep(200);
        await realClick(lb.querySelector('[role=option][aria-selected="true"]') || lb);
        for (let i = 0; i < 10 && lb.getAttribute("aria-expanded") !== "true"; i++) await sleep(150);
      }
      await sleep(300); // the list animates open
      // In the open list, the option sits in the popup; take the one with a real size on screen.
      const shown = [...lb.querySelectorAll("[role=option]")]
        .filter((x) => x.getAttribute("data-value") === v && visible(x))
        .sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0] || o;
      shown.scrollIntoView({ block: "nearest" });
      await sleep(150);
      await realClick(shown);
      for (let i = 0; i < 10 && selected(lb) !== v; i++) await sleep(150);
      return { ok: selected(lb) === v, value: selected(lb) };
    },
  });
})();
