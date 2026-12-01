// Formhand ATS adapter: Ashby (jobs.ashbyhq.com), made 2026-11-28.
// Ashby questions sit in `.ashby-application-form-field-entry` blocks with the question in
// `.ashby-application-form-question-title`. Two widgets the generic reader gets wrong:
//   - Yes/No questions: two buttons `.ashby-application-form-input-yesno-option` (data-option="yes|no", aria-pressed).
//   - Radio groups: `fieldset.ashby-application-form-input-radio-group` with the question in its title label.
// This adapter gives each as one field with the question as its label; fill with "Yes"/"No" or the option text.

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  const { clean, visible, pick, realClick, sleep } = fh.h;

  const title = (block) => clean(block.querySelector(".ashby-application-form-question-title")?.innerText || "").replace(/\*$/, "");
  const required = (block) => !!block.querySelector(".ashby-application-form-question-title[class*='required']");

  function yesNoBlocks() {
    return [...document.querySelectorAll(".ashby-application-form-field-entry")]
      .filter((b) => visible(b) && b.querySelector(".ashby-application-form-input-yesno-option"));
  }

  function radioBlocks() {
    return [...document.querySelectorAll("fieldset.ashby-application-form-input-radio-group")].filter(visible);
  }

  const radioText = (input) => clean(input.closest("label")?.innerText || document.querySelector(`label[for="${CSS.escape(input.id)}"]`)?.innerText || input.value);

  fh.register({
    name: "ashby",
    kind: "ats",

    fields() {
      const out = [];
      for (const b of yesNoBlocks()) {
        const pressed = b.querySelector('.ashby-application-form-input-yesno-option[aria-pressed="true"]');
        out.push({ el: b, type: "yesno", label: title(b), required: required(b), value: pressed ? clean(pressed.innerText) : "", options: ["Yes", "No"] });
      }
      for (const f of radioBlocks()) {
        const inputs = [...f.querySelectorAll('input[type="radio"]')];
        const checked = inputs.find((i) => i.checked);
        out.push({ el: f, type: "radio", label: title(f), required: required(f), value: checked ? radioText(checked) : "", options: inputs.map(radioText) });
      }
      return out;
    },

    async fill(el, value) {
      const want = String(value);
      if (el.matches("fieldset")) {
        const inputs = [...el.querySelectorAll('input[type="radio"]')];
        const i = pick(inputs, want, radioText);
        if (!i) return { ok: false, error: `No option "${want}". Options: ${inputs.map(radioText).join(" | ")}` };
        await realClick(i.closest("label") || i);
        await sleep(100);
        return { ok: i.checked, value: radioText(i) };
      }
      const btns = [...el.querySelectorAll(".ashby-application-form-input-yesno-option")];
      const b = btns.find((x) => (x.getAttribute("data-option") || "").toLowerCase() === want.toLowerCase()) || pick(btns, want, (x) => x.innerText);
      if (!b) return { ok: false, error: `No option "${want}". Options: Yes | No` };
      await realClick(b);
      await sleep(100);
      return { ok: b.getAttribute("aria-pressed") === "true", value: clean(b.innerText) };
    },
  });
})();
