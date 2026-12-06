"use strict";
document.getElementById("pickArchive").onclick=()=>document.getElementById("file").click();
const still=matchMedia("(prefers-reduced-motion: reduce)");
const preview=document.getElementById("readerMock");
const previewButtons=Array.from(document.querySelectorAll("[data-preview-mode]"));
for(const button of previewButtons)button.addEventListener("click",()=>{
  preview.dataset.preview=button.dataset.previewMode;
  for(const option of previewButtons)option.setAttribute("aria-pressed",String(option===button));
});
if(!still.matches&&typeof IntersectionObserver==="function"){
  const reveals=new IntersectionObserver(entries=>{
    for(const item of entries)if(item.isIntersecting){
      item.target.classList.add("revealed");reveals.unobserve(item.target);
    }
  },{threshold:.12});
  document.querySelectorAll("[data-reveal]").forEach(section=>{
    section.classList.add("reveal-ready");reveals.observe(section);
  });
}
