"use strict";
const importArea=document.getElementById("import-area");
document.getElementById("pickArchive").onclick=()=>document.getElementById("file").click();
let dragDepth=0;
function resetDrag(){
  dragDepth=0;importArea.classList.remove("is-drop-target");
}
importArea.addEventListener("dragenter",event=>{
  if(!event.dataTransfer?.types.includes("Files"))return;
  event.preventDefault();dragDepth++;importArea.classList.add("is-drop-target");
});
importArea.addEventListener("dragleave",()=>{
  if(--dragDepth<=0)resetDrag();
});
document.addEventListener("dragover",event=>{
  if(!event.dataTransfer?.types.includes("Files"))return;
  event.preventDefault();event.dataTransfer.dropEffect=importArea.contains(event.target)?"copy":"none";
});
document.addEventListener("drop",event=>{
  if(!event.dataTransfer?.types.includes("Files"))return;
  event.preventDefault();resetDrag();
  if(!importArea.contains(event.target))return;
  if(event.dataTransfer.files.length!==1){archiveStatus("Open one chat export at a time.");return;}
  void importLocal(event.dataTransfer.files[0]);
});
