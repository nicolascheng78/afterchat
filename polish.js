"use strict";
let diskRecord=null, activeRecord=null, opening=false;
const storeKey="recent";
let dbPromise;
function archiveDb(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open("afterchat-vault",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("archives");
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null;};resolve(db);};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Another Afterchat window is blocking storage."));
  }).catch(e=>{dbPromise=null;throw e;});
  return dbPromise;
}
async function archiveStore(method,value){
  const db=await archiveDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("archives",method==="get"?"readonly":"readwrite"), store=tx.objectStore("archives");
    const req=method==="put"?store.put(value,storeKey):store[method](storeKey);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||req.error||new Error("Storage is unavailable."));
  });
}
function syncSaved(){
  $("savedPanel").hidden=!diskRecord;
  $("savedName").textContent=diskRecord?.name??"";
}
function archiveStatus(text="",kind=""){
  $("status").textContent=text;$("status").dataset.kind=kind;
}
async function openLocal(blob,name,record=null){
  if(opening)return false;
  opening=true;const ticket=++run;archiveStatus("Opening on this device…","notice");
  $("demo").disabled=true;$("openSaved").disabled=true;$("removeSaved").disabled=true;
  try{
    await openArchive(blob,name,record?.person,record?.order,record?.hideOmitted);
    if(ticket!==run)return false;
    if(record?.theme){
      $("appearance").value=record.theme;$("appearance").onchange();
    }
    activeRecord=record;
    archiveStatus();return true;
  }catch(e){archiveStatus(e.message);return false;}
  finally{opening=false;$("demo").disabled=false;$("openSaved").disabled=false;$("removeSaved").disabled=false;}
}
$("file").addEventListener("change",async event=>{
  const f=event.target.files[0], remember=$("remember").checked;event.target.value="";
  if(!f||opening)return;
  const opened=await openLocal(f,f.name);
  if(opened&&remember){
    const current={blob:f.slice(),name:f.name,person:$("person").value,order:$("dateOrder").value,theme:$("appearance").value,hideOmitted:$("hideOmitted").checked};
    activeRecord=current;
    try{
      await archiveStore("put",current);
      diskRecord=current;syncSaved();
    }catch{
      if(activeRecord===current)activeRecord=null;
      archiveStatus("Chat opened, but this browser couldn't save the ZIP. Keep the original file.");
    }
  }
});
$("openSaved").onclick=()=>{
  const saved=diskRecord;
  if(saved)void openLocal(saved.blob,saved.name,saved);
};
$("removeSaved").onclick=async()=>{
  if(opening)return;
  $("removeSaved").disabled=true;
  try{
    await archiveStore("delete");diskRecord=null;activeRecord=null;syncSaved();archiveStatus("Saved copy removed. Your original file was not changed.","notice");
  }catch{archiveStatus("Couldn't remove the saved copy. Try again.");}
  finally{$("removeSaved").disabled=false;}
};
$("demo").addEventListener("click",()=>{activeRecord=null;});
$("close").addEventListener("click",()=>{activeRecord=null;});
for(const key of ["person","dateOrder","appearance","hideOmitted"])$(key).addEventListener("change",()=>{
  if(!activeRecord)return;
  Object.assign(activeRecord,{person:$("person").value,order:$("dateOrder").value,theme:$("appearance").value,hideOmitted:$("hideOmitted").checked});
  archiveStore("put",activeRecord).catch(()=>archiveStatus("Couldn't save your chat settings on this device."));
});
archiveStore("get").then(saved=>{diskRecord=saved?.blob instanceof Blob?saved:null;syncSaved();}).catch(()=>{});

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
