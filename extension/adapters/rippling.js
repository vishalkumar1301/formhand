// Formhand ATS adapter: Rippling (ats.rippling.com), made 2026-11-28 on InfoTrack Canada.
// Real (debugger) clicks do not land on this site: the "Apply now" and "Apply" buttons and the
// Location suggestions ignore them. Script clicks work, so the click tool uses el.click() here.
// The Location typeahead is picked by content.js's fallback (script mouse events on the option).

(() => {
  const fh = window.__formhand;
  if (!fh || !fh.register) return;
  fh.register({ name: "rippling", kind: "ats", scriptClicks: true });
})();
