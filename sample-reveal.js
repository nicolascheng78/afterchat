"use strict";

(() => {
  const source = document.getElementById("sample-export");
  const reader = document.getElementById("sample-scroll");
  const toggle = document.getElementById("sample-reveal");
  const status = document.getElementById("sample-view");
  const modes = [document.getElementById("sample-search-open"), document.getElementById("sample-date-open")];
  if (!source || !reader || !toggle || !status || modes.some(x => !x)) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const whole = "polygon(0% 0%,100% 0%,100% 25%,100% 50%,100% 75%,100% 100%,0% 100%)";
  const mid = "polygon(0% 0%,53% 0%,38% 25%,54% 50%,44% 75%,59% 100%,0% 100%)";
  const gone = "polygon(0% 0%,0% 0%,0% 25%,0% 50%,0% 75%,0% 100%,0% 100%)";
  let isReader = false;
  let effect;
  let revision = 0;

  function accessibility(reading) {
    reader.inert = !reading;
    reader.tabIndex = reading ? 0 : -1;
    reader.toggleAttribute("aria-hidden", !reading);
    if (!reading) reader.setAttribute("aria-hidden", "true");
    source.inert = reading;
    source.toggleAttribute("aria-hidden", reading);
    if (reading) source.setAttribute("aria-hidden", "true");
    for (const mode of modes) mode.disabled = !reading;
    toggle.setAttribute("aria-expanded", String(reading));
    toggle.textContent = reading ? "Raw" : "Try sample";
    toggle.setAttribute("aria-label", reading ? "Show raw export" : "Try sample");
    source.closest(".archive-demo").dataset.sampleView = reading ? "reader" : "raw";
    status.textContent = reading ? "Chat view" : "Raw export";
  }

  function show(reading, animated) {
    const ticket = ++revision;
    effect?.cancel();
    if (!reading) {
      for (const mode of modes) if (mode.getAttribute("aria-expanded") === "true") mode.click();
      reader.scrollTop = 0;
    }
    isReader = reading;
    accessibility(reading);
    source.hidden = false;
    if (!animated || reduced.matches || !source.animate || !CSS.supports("clip-path", mid)) {
      source.hidden = reading;
      return;
    }
    const frames = (reading ? [whole, mid, gone] : [gone, mid, whole]).map(clipPath => ({clipPath}));
    effect = source.animate(frames, {duration: 610, easing: "cubic-bezier(.33,.05,.18,1)", fill: "both"});
    effect.finished.then(() => {
      if (ticket !== revision) return;
      source.hidden = reading;
      effect.cancel();
      effect = undefined;
    }).catch(() => {});
  }

  show(false, false);
  toggle.hidden = false;
  toggle.addEventListener("click", () => show(!isReader, true));
  reduced.addEventListener?.("change", () => show(isReader, false));
})();
