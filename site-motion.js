"use strict";

(() => {
  const art = document.getElementById("stage-art");
  const hero = art?.closest(".stage-hero");
  const light = art?.querySelector(".stage-plane-light");
  if (!art || !hero || !light) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const nav = hero.querySelector(".stage-bottom a");
  let pending = 0;
  let entrance;

  function draw() {
    pending = 0;
    if (reduced.matches || hero.offsetHeight === 0) return;
    const bounds = hero.getBoundingClientRect();
    if (bounds.bottom < 0) return;
    const p = Math.min(1, Math.max(0, -bounds.top / Math.max(1,bounds.height)));
    art.style.setProperty("--stage-drift", (p * 90).toFixed(2) + "px");
    art.style.setProperty("--stage-zoom", (1 + p * .12).toFixed(3));
  }
  function schedule() {
    if (!pending && !reduced.matches) pending = requestAnimationFrame(draw);
  }
  function sync() {
    entrance?.cancel();
    if (reduced.matches) {
      art.style.removeProperty("--stage-drift");
      art.style.removeProperty("--stage-zoom");
      return;
    }
    schedule();
  }

  if (!reduced.matches && light.animate && CSS.supports("clip-path","polygon(0 0,100% 0,100% 100%,0 100%)")) {
    entrance = light.animate([
      {clipPath: "polygon(94% 0,100% 0,100% 100%,97% 100%,91% 63%,98% 38%)"},
      {clipPath: "polygon(39% 0,100% 0,100% 100%,29% 100%,48% 63%,31% 38%)"},
      {clipPath: "polygon(4% 0,100% 0,100% 100%,0 100%,8% 63%,3% 38%)"}
    ], {duration: 980, easing: "cubic-bezier(.22,.64,.28,1)"});
  }

  window.addEventListener("scroll", schedule, {passive:true});
  window.addEventListener("resize", schedule, {passive:true});
  reduced.addEventListener?.("change", sync);
  nav?.addEventListener("click", (event) => {
    if (reduced.matches || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = document.getElementById("sample-section");
    if (!target) return;
    event.preventDefault();
    target.focus({preventScroll:true});
    target.scrollIntoView({behavior:"smooth",block:"start"});
    if (location.hash !== "#sample-section") history.pushState(null,"","#sample-section");
  });
  schedule();
})();
