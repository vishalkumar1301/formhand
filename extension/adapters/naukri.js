// Formhand board adapter: Naukri (www.naukri.com), made 2026-12-12.
// Clicking "Apply" on a Naukri job often opens a recruiter chatbot drawer (.chatbot_Drawer) that asks one
// question at a time. The generic scan misses it: answer chips are hidden radio/checkbox inputs with labels,
// free text goes in a contenteditable div, and "Save" is a div. This adapter exposes the current question as
// one field (label = the last bot message; radio/checkbox options or text) and "Save" as a button.

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean, visible, pick, realClick, sleep } = fh.h;

  const drawer = () => [...document.querySelectorAll(".chatbot_Drawer")].find(visible);
  const lastQuestion = (d) => {
    const bots = [...d.querySelectorAll("li.botItem")];
    return clean(bots.length ? bots[bots.length - 1].innerText : "");
  };
  const optLabel = (input) => clean(input.closest("div")?.querySelector("label")?.innerText || input.value);

  fh.register({
    name: "naukri",
    kind: "board",

    fields() {
      const d = drawer();
      if (!d) return [];
      const q = lastQuestion(d);
      const radios = [...d.querySelectorAll('.chatbot_MessageContainer input[type="radio"]')];
      const checks = [...d.querySelectorAll('.chatbot_MessageContainer input[type="checkbox"]')];
      const text = d.querySelector(".chatbot_SendMessageContainer:not(.d-none) [contenteditable]");
      const footer = d.querySelector(".footerWrapper") || d;
      if (radios.length) {
        const c = radios.find((r) => r.checked);
        return [{ el: radios[0].closest(".chatbot_MessageContainer"), type: "radio", label: q, required: true, value: c ? optLabel(c) : "", options: radios.map(optLabel) }];
      }
      if (checks.length) {
        return [{ el: checks[0].closest(".chatbot_MessageContainer"), type: "checkboxes", label: q + " (fill with option texts separated by |)", required: true,
          value: checks.filter((c) => c.checked).map(optLabel).join(" | "), options: checks.map(optLabel) }];
      }
      if (text) return [{ el: footer, type: "text", label: q, required: true, value: clean(text.innerText) }];
      return [];
    },

    async fill(el, value) {
      const d = drawer();
      if (!d) return { ok: false, error: "The Naukri chatbot is closed." };
      const want = String(value);
      const radios = [...d.querySelectorAll('.chatbot_MessageContainer input[type="radio"]')];
      const checks = [...d.querySelectorAll('.chatbot_MessageContainer input[type="checkbox"]')];
      if (radios.length) {
        const r = pick(radios, want, optLabel);
        if (!r) return { ok: false, error: `No option "${want}". Options: ${radios.map(optLabel).join(" | ")}` };
        await realClick(r.closest("div")?.querySelector("label") || r);
        await sleep(150);
        return { ok: r.checked, value: optLabel(r) };
      }
      if (checks.length) {
        const wants = want.split("|").map((s) => s.trim()).filter(Boolean);
        for (const w of wants) {
          const c = pick(checks, w, optLabel);
          if (c && !c.checked) { await realClick(c.closest("div")?.querySelector("label") || c); await sleep(120); }
        }
        return { ok: true, value: checks.filter((c) => c.checked).map(optLabel).join(" | ") };
      }
      const box = d.querySelector(".chatbot_SendMessageContainer:not(.d-none) [contenteditable]");
      if (!box) return { ok: false, error: "No answer box is open." };
      box.focus();
      box.textContent = want;
      box.dispatchEvent(new InputEvent("input", { bubbles: true, data: want, inputType: "insertText" }));
      box.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "a" }));
      await sleep(150);
      return { ok: clean(box.innerText) === clean(want), value: clean(box.innerText) };
    },

    buttons() {
      const d = drawer();
      if (!d) return [];
      return [...d.querySelectorAll(".sendMsg")].filter(visible).map((el) => ({ el, text: "Save (chatbot answer)" }));
    },
  });
})();
