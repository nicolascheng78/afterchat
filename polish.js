"use strict";
let activeArchive=null, archiveBusy=false, savedItems=[], removeCandidate=null, dbPromise, refreshTicket=0;
function archiveDb(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open("afterchat-vault",2);
    req.onupgradeneeded=()=>{
      const db=req.result, tx=req.transaction;
      const archives=db.objectStoreNames.contains("archives")?tx.objectStore("archives"):db.createObjectStore("archives");
      const list=db.createObjectStore("archive-list");
      const legacy=archives.get("recent");
      legacy.onsuccess=()=>{
        const record=legacy.result;
        if(record?.blob instanceof Blob)list.put({id:"recent",name:record.name,savedAt:0},"recent");
      };
    };
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null;};resolve(db);};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Close other Afterchat windows and reload to update local storage."));
  }).catch(e=>{dbPromise=null;throw e;});
  return dbPromise;
}
async function archiveStore(action,id,record){
  const db=await archiveDb();
  const write=["add","settings","delete"].includes(action);
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(["archives","archive-list"],write?"readwrite":"readonly");
    const archives=tx.objectStore("archives"), list=tx.objectStore("archive-list");
    let req;
    if(action==="list")req=list.getAll();
    if(action==="get")req=archives.get(id);
    if(action==="add"){req=archives.add(record,id);list.add({id,name:record.name,savedAt:record.savedAt,summary:record.summary},id);}
    if(action==="settings"){
      req=archives.get(id);
      req.onsuccess=()=>{if(req.result)archives.put({...req.result,...record},id);};
    }
    if(action==="delete"){req=archives.delete(id);list.delete(id);}
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||req.error||new Error("Storage is unavailable."));
  });
}
function archiveLabel(name){
  return name.replace(/\.(zip|txt)$/i,"").replace(/^WhatsApp Chat\s*(?:with\s*|[-–]\s*)?/i,"").trim()||"Saved chat";
}
function syncSaved(){
  const panel=$("savedPanel"), list=$("savedList");
  const previousScroll=list.scrollTop;
  const focused=document.activeElement?.dataset.archiveId;
  panel.hidden=!savedItems.length;document.body.classList.toggle("has-archives",savedItems.length>0);
  $("readingEmpty").hidden=!savedItems.length;
  $("savedCount").textContent=String(savedItems.length);list.replaceChildren();
  for(const item of savedItems){
    const label=archiveLabel(item.name), row=make("li","saved-row");
    const open=make("button","saved-open"), name=make("strong","",label), arrow=make("span","archive-arrow","›");
    const initial=make("span","archive-avatar",[...label][0]?.toUpperCase()||"·");
    initial.setAttribute("aria-hidden","true");
    const copy=make("span","archive-copy");
    const fallback=item.savedAt?"Saved "+dateFormatter.format(item.savedAt):"Saved on this device";
    copy.append(name,make("small","",item.summary||fallback));
    open.dataset.archiveId=item.id;
    if(activeArchive===item.id)open.setAttribute("aria-current","true");
    open.type="button";arrow.setAttribute("aria-hidden","true");open.title=item.name;
    open.append(initial,copy,arrow);open.disabled=archiveBusy;open.onclick=()=>void openSaved(item.id);
    const removing=removeCandidate===item.id, remove=make("button","saved-remove",removing?"Confirm":"Remove");
    remove.type="button";remove.disabled=archiveBusy;
    remove.setAttribute("aria-label",(removing?"Confirm removing ":"Remove ")+label);
    remove.onclick=()=>{
      if(removing){void removeSaved(item.id);return;}
      removeCandidate=item.id;syncSaved();list.querySelector(".saved-confirm")?.focus();
    };
    if(removing)remove.classList.add("saved-confirm");
    row.append(open,remove);
    if(removing){
      const note=make("small","saved-remove-note","Remove the local copy? Your original file stays.");
      const cancel=make("button","saved-cancel","Cancel");cancel.type="button";cancel.disabled=archiveBusy;
      cancel.onclick=()=>{removeCandidate=null;syncSaved();};
      row.append(note,cancel);
    }
    list.append(row);
  }
  list.scrollTop=previousScroll;
  if(focused&&!archiveBusy&&!$("welcome").hidden)
    [...list.querySelectorAll("[data-archive-id]")].find(node=>node.dataset.archiveId===focused)?.focus({preventScroll:true});
}
async function refreshSaved(){
  const ticket=++refreshTicket, entries=await archiveStore("list");
  if(ticket!==refreshTicket)return;
  savedItems=entries.sort((a,b)=>b.savedAt-a.savedAt||a.name.localeCompare(b.name));syncSaved();
}
function archiveStatus(text="",kind=""){
  $("status").textContent=text;$("status").dataset.kind=kind;
}
function setArchiveBusy(busy){
  archiveBusy=busy;$("demo").disabled=busy;$("pickArchive").disabled=busy;syncSaved();
}
function archiveSettings(){
  return {person:$("person").value,order:$("dateOrder").value,theme:$("appearance").value,hideOmitted:$("hideOmitted").checked};
}
async function openLocal(blob,name,record=null){
  const ticket=++run;archiveStatus("Opening on this device…","notice");
  await openArchive(blob,name,record?.person,record?.order,record?.hideOmitted);
  if(ticket!==run)return false;
  if(record?.theme){$("appearance").value=record.theme;$("appearance").onchange();}
  archiveStatus();return true;
}
function archiveSummary(){
  let earliest=Infinity, latest=-Infinity;
  for(const row of allRows){
    if(!row.name)continue;
    const date=rowDate(row);
    if(date){earliest=Math.min(earliest,+date);latest=Math.max(latest,+date);}
  }
  if(earliest===Infinity)return "";
  return dateFormatter.format(earliest)+(latest===earliest?"":" – "+dateFormatter.format(latest));
}
async function importLocal(f){
  const remember=$("remember").checked;
  if(!f||archiveBusy)return;
  if(!/\.(zip|txt)$/i.test(f.name)){archiveStatus("Choose a WhatsApp ZIP or TXT export.");return;}
  setArchiveBusy(true);activeArchive=null;
  try{
    if(!await openLocal(f,f.name))return;
    returnControl="pickArchive";
    if(!remember)return;
    const id=crypto.randomUUID(), record={blob:f.slice(),name:f.name,savedAt:Date.now(),summary:archiveSummary(),...archiveSettings()};
    activeArchive=id;
    try{await archiveStore("add",id,record);}
    catch{
      if(activeArchive===id)activeArchive=null;
      archiveStatus("Chat opened, but this browser couldn’t save a copy. Existing saved chats are unchanged.");return;
    }
    await refreshSaved();
  }catch(e){archiveStatus(e.message);}
  finally{setArchiveBusy(false);}
}
$("file").addEventListener("change",event=>{
  const f=event.target.files[0];event.target.value="";void importLocal(f);
});
async function openSaved(id){
  if(archiveBusy)return;
  removeCandidate=null;setArchiveBusy(true);activeArchive=null;
  try{
    const record=await archiveStore("get",id);
    if(!record?.blob){await refreshSaved();archiveStatus("This saved copy is no longer on this device.");return;}
    if(await openLocal(record.blob,record.name,record)){activeArchive=id;returnControl=id;}
  }catch(e){archiveStatus(e.message);}
  finally{setArchiveBusy(false);}
}
async function removeSaved(id){
  if(archiveBusy)return;
  removeCandidate=null;setArchiveBusy(true);
  try{
    await archiveStore("delete",id);
    if(activeArchive===id)activeArchive=null;
    await refreshSaved();archiveStatus("Saved copy removed. Your original file was not changed.","notice");
  }catch{archiveStatus("Couldn’t remove the saved copy. Try again.");}
  finally{setArchiveBusy(false);}
}
$("demo").addEventListener("click",()=>{
  activeArchive=null;
  $("savedList").querySelector("[aria-current]")?.removeAttribute("aria-current");
});
$("close").addEventListener("click",()=>{
  activeArchive=null;
  $("savedList").querySelector("[aria-current]")?.removeAttribute("aria-current");
});
for(const key of ["person","dateOrder","appearance","hideOmitted"])$(key).addEventListener("change",()=>{
  if(!activeArchive)return;
  archiveStore("settings",activeArchive,archiveSettings()).catch(()=>archiveStatus("Couldn’t save your chat settings on this device."));
});
refreshSaved().catch(e=>archiveStatus(e.message));

/* An optical layer: resample the backdrop with barrel/rim displacement
   and separate RGB offsets. Text/icons are rendered above the lens. */
const prism=$("prismCanvas"), sample=document.createElement("canvas"), wall=new Image();
const src=sample.getContext("2d",{willReadFrequently:true}), dst=prism.getContext("2d");
let paintPending=0, visualFailure=false, transformMap, prismWidth=0, prismHeight=0;
const reduceTransparency=matchMedia("(prefers-reduced-transparency: reduce)");
function queuePrism(){
  if(!paintPending&&!visualFailure&&!reduceTransparency.matches)paintPending=requestAnimationFrame(()=>{
    paintPending=0;
    try{paintPrism();}
    catch{visualFailure=true;$("reader").classList.remove("prism-ready");}
  });
}
function paintPrism(){
  const reader=$("reader"), pane=$("messages");
  if(reader.hidden||!wall.complete||!wall.naturalWidth||!src||!dst)return;
  const shell=reader.getBoundingClientRect(), header=($("findbar").hidden?reader.querySelector(".bar"):$("findbar")).getBoundingClientRect();
  const scale=Math.min(1,560/header.width), w=Math.max(1,Math.round(header.width*scale)), h=Math.max(1,Math.round(header.height*scale));
  if(w<8||h<8)return;
  if(w!==prismWidth||h!==prismHeight){
    prismWidth=w;prismHeight=h;sample.width=prism.width=w;sample.height=prism.height=h;
    transformMap=new Uint32Array(w*h*3);
    const pixel=(x,y)=>(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4;
    for(let y=0;y<h;y++){
      const v=y/(h-1)*2-1;
      for(let x=0;x<w;x++){
        const u=x/(w-1)*2-1, rim=Math.pow(Math.min(1,Math.abs(v)*.87+Math.abs(u)*.3),3);
        const lx=x-u*rim*10*scale+Math.sin(v*3.4+u*2.1)*3*rim*scale;
        const ly=y-v*rim*15*scale+Math.sin(u*4)*4*rim*scale;
        const split=1+Math.round(rim*2*scale), xx=Math.round(lx), yy=Math.round(ly);
        const k=(y*w+x)*3;
        transformMap[k]=pixel(xx-split,yy);
        transformMap[k+1]=pixel(xx,yy)+1;
        transformMap[k+2]=pixel(xx+split,yy)+2;
      }
    }
  }
  if(prism.style.height!==header.height+"px")prism.style.height=header.height+"px";
  const light=reader.dataset.theme==="light";
  const cover=Math.max(shell.width/wall.naturalWidth,shell.height/wall.naturalHeight), dw=wall.naturalWidth*cover, dh=wall.naturalHeight*cover;
  src.setTransform(scale,0,0,scale,0,0);
  src.clearRect(0,0,header.width,header.height);
  src.drawImage(wall,(shell.width-dw)/2,(shell.height-dh)/2,dw,dh);
  const top=pane.scrollTop, bottom=top+header.height+18;
  const near=pane.querySelectorAll(".bubble,.day");
  // Read only messages crossing the lens. Keep text out of the sampled layer.
  let lo=0,hi=near.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(near[mid].offsetTop+near[mid].offsetHeight<top-8)lo=mid+1;else hi=mid;}
  for(let index=lo;index<near.length;index++){
    const el=near[index];
    if(el.offsetTop>bottom)break;
    const x=el.offsetLeft,y=el.offsetTop-top;
    src.fillStyle=light?(el.classList.contains("mine")?"#b5d9af":"#ecefe8"):(el.classList.contains("mine")?"#516b53":"#242d27");
    if(src.roundRect){src.beginPath();src.roundRect(x,y,el.offsetWidth,el.offsetHeight,Math.min(16,el.offsetHeight/2));src.fill();}
    else src.fillRect(x,y,el.offsetWidth,el.offsetHeight);
  }
  const data=src.getImageData(0,0,w,h).data, out=dst.createImageData(w,h), to=out.data;
  for(let k=0,i=0;i<to.length;i+=4,k+=3){
    to[i]=data[transformMap[k]];to[i+1]=data[transformMap[k+1]];to[i+2]=data[transformMap[k+2]];to[i+3]=255;
  }
  dst.putImageData(out,0,0);reader.classList.add("prism-ready");
}
wall.addEventListener("load",queuePrism);wall.src="terraces.svg";
$("messages").addEventListener("scroll",queuePrism,{passive:true});
new MutationObserver(queuePrism).observe($("messages"),{childList:true});
new MutationObserver(queuePrism).observe($("reader"),{attributes:true,attributeFilter:["hidden","data-theme"]});
new MutationObserver(queuePrism).observe($("findbar"),{attributes:true,attributeFilter:["hidden"]});
if(typeof ResizeObserver==="function")new ResizeObserver(queuePrism).observe($("reader"));
