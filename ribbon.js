"use strict";
(() => {
 const figure=document.querySelector("#videoRibbon");
 if(!figure)return;
 const track=figure.querySelector("#ribbonTrack"), play=figure.querySelector("#ribbonPlay");
 const cards=[...track.querySelectorAll(".ribbon-card")], videos=cards.map(c=>c.querySelector("video"));
 const buttons=[...figure.querySelectorAll("[data-pick]")];
 const narrow=matchMedia("(max-width: 720px)"), reduced=matchMedia("(prefers-reduced-motion: reduce)");
 let active=0, stopped=reduced.matches, shown=false, frame=0, until=0;
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 function sync(){
  const allow=shown&&!stopped&&!document.hidden;
  for(const [i,v] of videos.entries()){
   if(i!==active||!allow){v.pause();continue;}
   if(!v.getAttribute("src"))v.src=v.dataset.video;
   v.muted=true;v.play().catch(()=>{});
  }
 }
 function choose(next){
  active=next;
  buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===next)));
  sync();
 }
 function update(){
  frame=0;const rect=figure.getBoundingClientRect(), vh=window.innerHeight;
  shown=rect.top<vh-50&&rect.bottom>88;
  if(!narrow.matches&&!reduced.matches){
   const p=clamp((vh*.65-rect.top)/(vh*.47),0,1);
   figure.style.setProperty("--bend",String(+(1-p*p*(3-2*p)).toFixed(3)));
  }else figure.style.setProperty("--bend","0");
  if(narrow.matches&&performance.now()>=until){
   const bounds=track.getBoundingClientRect();
   const nearest=cards.reduce((best,c,i)=>Math.abs(c.getBoundingClientRect().left-bounds.left-14)<Math.abs(cards[best].getBoundingClientRect().left-bounds.left-14)?i:best,0);
   if(nearest!==active){choose(nearest);return;}
  }
  sync();
 }
 function queue(){if(!frame)frame=requestAnimationFrame(update);}
 function showPlay(){play.textContent=stopped?"Play preview":"Pause preview";sync();}
 buttons.forEach((button,i)=>button.addEventListener("click",()=>{
  choose(i);
  if(narrow.matches){
   until=performance.now()+500;
   track.scrollTo({left:track.scrollLeft+cards[i].getBoundingClientRect().left-track.getBoundingClientRect().left-14,behavior:reduced.matches?"instant":"smooth"});
   setTimeout(queue,520);
  }
 }));
 play.addEventListener("click",()=>{stopped=!stopped;showPlay();});
 reduced.addEventListener("change",()=>{stopped=reduced.matches;showPlay();queue();});
 narrow.addEventListener("change",queue);
 window.addEventListener("scroll",queue,{passive:true});
 window.addEventListener("resize",queue,{passive:true});
 track.addEventListener("scroll",queue,{passive:true});
 document.addEventListener("visibilitychange",sync);
 new MutationObserver(queue).observe(document.getElementById("welcome"),{attributes:true,attributeFilter:["hidden"]});
 showPlay();queue();
})();
