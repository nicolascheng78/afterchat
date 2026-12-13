"use strict";
(() => {
  const route = document.getElementById("clay-tour");
  const scene = route?.querySelector(".viewport");
  if (!scene) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  function draw() {
    frame = 0;
    if (!route.hasAttribute("data-motion") || route.offsetHeight === 0) return;
    const rect = route.getBoundingClientRect();
    const track = Math.max(1,route.offsetHeight - scene.offsetHeight);
    const p = Math.max(0,Math.min(1,-rect.top / track));
    scene.style.setProperty("--z",(p * 2000).toFixed(2) + "px");
    scene.style.setProperty("--tilt",(-62 * Math.sin(Math.min(1,p*2.8)*Math.PI/2)).toFixed(2) + "deg");
  }
  function request() {
    if (!frame && route.hasAttribute("data-motion")) frame = requestAnimationFrame(draw);
  }
  function sync() {
    route.toggleAttribute("data-motion",!reduce.matches);
    request();
  }
  window.addEventListener("scroll",request,{passive:true});
  window.addEventListener("resize",request,{passive:true});
  reduce.addEventListener?.("change",sync);
  new MutationObserver(request).observe(document.getElementById("welcome"),{attributes:true,attributeFilter:["hidden"]});
  sync();
})();
