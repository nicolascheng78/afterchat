"use strict";
(() => {
  const section = document.querySelector(".folio-hero");
  const figure = section?.querySelector(".folio-visual");
  if (!section || !figure) return;
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let pending = 0;
  function update() {
    pending = 0;
    if (preference.matches) {
      for (const key of ["--spread", "--fanning", "--lift", "--cover-tilt"]) figure.style.removeProperty(key);
      return;
    }
    if (!section.offsetHeight) return;
    const { top, height } = section.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, -top / Math.max(160, height * .48)));
    const opening = progress * (2 - progress);
    const small = innerWidth <= 650;
    figure.style.setProperty("--spread", (opening * (small ? 13 : 22)).toFixed(2) + "px");
    figure.style.setProperty("--fanning", (opening * 6).toFixed(2) + "deg");
    figure.style.setProperty("--lift", (opening * (small ? 24 : 35)).toFixed(2) + "px");
    figure.style.setProperty("--cover-tilt", (opening * -25).toFixed(2) + "deg");
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(update);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  preference.addEventListener?.("change", schedule);
  schedule();
})();
