"use strict";

(() => {
  const reader = document.getElementById("reader");
  const stage = reader?.querySelector(".scroll-stage");
  const gsap = window.gsap;
  if (!stage || !gsap) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let wasHidden = reader.hidden;
  let entrance;

  function finish() {
    entrance?.progress(1);
    entrance = undefined;
  }

  function syncReader() {
    const opening = wasHidden && !reader.hidden;
    wasHidden = reader.hidden;
    if (reader.hidden || reduceMotion.matches) finish();
    else if (opening) {
      entrance = gsap.fromTo(stage,
        { opacity: 0.75, y: 5 },
        { opacity: 1, y: 0, duration: 0.22, ease: "power2.out",
          clearProps: "opacity,transform", onComplete: () => { entrance = undefined; } });
    }
  }

  new MutationObserver(syncReader).observe(reader, { attributes: true, attributeFilter: ["hidden"] });
  reduceMotion.addEventListener?.("change", syncReader);
})();
