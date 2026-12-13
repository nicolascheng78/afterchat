"use strict";

(() => {
 const run = document.getElementById("fold-run");
 const deck = document.getElementById("fold-deck");
 const sticky = document.getElementById("fold-sticky");
 if (!run || !deck || !sticky) return;
 const reduced = matchMedia("(prefers-reduced-motion: reduce)");
 let pending = 0;
 const vars = ["--fold-down","--fold-angle","--fold-scale","--fold-low","--fold-high","--fold-low-scale","--fold-high-scale"];

 function paint() {
   pending = 0;
   if (!run.classList.contains("fold-motion") || run.offsetHeight === 0) return;
   const rect = run.getBoundingClientRect();
   if (rect.bottom <= 0) return;
   const track = Math.max(160,run.offsetHeight - sticky.offsetHeight);
   const t = Math.max(0,Math.min(1,(15-rect.top)/track));
   const f = t*t*(3-2*t);
   const values = [f*34+"px",(-37*f)+"deg",1-.115*f,13+f*44+"px",6+f*29+"px",.973-.034*f,.988-.052*f];
   for (let i=0;i<vars.length;i++) deck.style.setProperty(vars[i],String(values[i]));
 }
 function schedule() {
   if (!pending && !reduced.matches) pending = requestAnimationFrame(paint);
 }
 function reset() {
   run.classList.toggle("fold-motion",!reduced.matches);
   if (reduced.matches) vars.forEach(v=>deck.style.removeProperty(v));
   else schedule();
 }
 const sample = document.getElementById("sample-section");
 document.getElementById("view-sample")?.addEventListener("click",(event)=>{
   if (!sample || reduced.matches || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
   event.preventDefault();
   sample.focus({preventScroll:true});
   sample.scrollIntoView({behavior:"smooth"});
   if (location.hash !== "#sample-section") history.pushState(null,"","#sample-section");
 });
 window.addEventListener("scroll",schedule,{passive:true});
 window.addEventListener("resize",schedule,{passive:true});
 reduced.addEventListener?.("change",reset);
 reset();
})();
