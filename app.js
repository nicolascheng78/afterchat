"use strict";
const $=id=>document.getElementById(id), dec=new TextDecoder(), mb=1024**2, page=240;
let rows=[], allRows=[], archive=new Map(), urls=[], observer, run=0, limit=page, names=[], fileTitle="", messageCount=0, nativeFull=false;
let viewEnd=0, matchRows=[], matchAt=-1, queryText="", firstChoosing=false;
const dateFormatter=new Intl.DateTimeFormat("en",{dateStyle:"medium"});
const base=s=>s.split(/[\\/]/).pop();
const ext=s=>s.split(".").pop().toLowerCase();
function zipError(){return new Error("This ZIP is incomplete or not supported. Try exporting the chat again.");}
async function zip(file){
  const view=async (start,end)=>new DataView(await file.slice(start,end).arrayBuffer());
  const tailStart=Math.max(0,file.size-65557), tail=await view(tailStart,file.size);
  let at=tail.byteLength-22;
  while(at>=0&&(tail.getUint32(at,true)!==0x06054b50||at+22+tail.getUint16(at+20,true)!==tail.byteLength)) at--;
  if(at<0)throw zipError();
  const n=tail.getUint16(at+10,true), size=tail.getUint32(at+12,true), offset=tail.getUint32(at+16,true);
  if(tail.getUint16(at+4,true)||tail.getUint16(at+6,true)||tail.getUint16(at+8,true)!==n||n===65535||size>16*mb||offset+size>tailStart+at)throw zipError();
  const cd=await view(offset,offset+size), files=new Map();
  let pos=0;
  for(let i=0;i<n;i++){
    if(pos+46>size||cd.getUint32(pos,true)!==0x02014b50)throw zipError();
    const flags=cd.getUint16(pos+8,true), method=cd.getUint16(pos+10,true), packed=cd.getUint32(pos+20,true), length=cd.getUint32(pos+24,true), nameSize=cd.getUint16(pos+28,true), start=cd.getUint32(pos+42,true);
    const next=pos+46+nameSize+cd.getUint16(pos+30,true)+cd.getUint16(pos+32,true);
    if(next>size)throw zipError();
    const path=dec.decode(new Uint8Array(cd.buffer,pos+46,nameSize)), name=base(path).normalize("NFC");
    if(name&&!path.startsWith("__MACOSX/")&&!name.startsWith("._")&&!files.has(name)) files.set(name,{length,async read(max){
      if(length>max)throw new Error("This file is too large for the viewer.");
      if(flags&1||start+30>offset||![0,8].includes(method))throw zipError();
      const h=await view(start,start+30);
      if(h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==method)throw zipError();
      const begin=start+30+h.getUint16(26,true)+h.getUint16(28,true);
      if(begin+packed>offset||(method===0&&packed!==length))throw zipError();
      const bytes=file.slice(begin,begin+packed);
      if(method===0)return bytes;
      let stream;
      try{stream=bytes.stream().pipeThrough(new DecompressionStream("deflate-raw"));}
      catch{throw new Error("This browser can't unzip the file. Try a newer browser, or open the extracted TXT.");}
      const reader=stream.getReader(), chunks=[];let total=0;
      try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>length||total>max){await reader.cancel();throw zipError();}chunks.push(value);}}
      finally{reader.releaseLock();}
      if(total!==length)throw zipError();
      return new Blob(chunks);
    }});
    pos=next;
  }
  return files;
}
const datePattern="(\\d{1,4})[./-](\\d{1,2})[./-](\\d{1,4})";
const clock="(\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\.?)?)";
const ios=new RegExp("^\\["+datePattern+",?\\s+"+clock+"\\]\\s*(.*)$","i");
const android=new RegExp("^"+datePattern+",?\\s+"+clock+"\\s+[-–]\\s+(.*)$","i");
function parse(raw){
  const messages=[];
  for(const line of raw.replace(/\r\n?/g,"\n").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").split("\n")){
    const m=line.match(ios)||line.match(android);
    if(!m){if(messages.length) messages.at(-1).body+="\n"+line;continue;}
    const body=m[5], colon=body.indexOf(": ");
    const name=colon>0&&colon<150?body.slice(0,colon):"";
    messages.push({a:m[1],b:m[2],c:m[3],time:m[4],name,body:name?body.slice(colon+2):body});
  }
  messages.forEach(x=>x.body=x.body.trimEnd());
  return messages;
}
function rowDate(r){
  const iso=r.a.length===4, md=$("dateOrder").value==="mdy";
  let y=+(iso?r.a:r.c), m=+(iso?r.b:md?r.a:r.b), d=+(iso?r.c:md?r.b:r.a);
  if(y<100)y+=y>=70?1900:2000;
  const value=new Date(y,m-1,d);
  return value.getMonth()===m-1&&value.getDate()===d?value:null;
}
function dateString(r){const d=rowDate(r);return d?dateFormatter.format(d):[r.a,r.b,r.c].join("/");}
function make(tag,cls,value){const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;}
const types={pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",avif:"image/avif",opus:"audio/ogg; codecs=opus",ogg:"audio/ogg",m4a:"audio/mp4",mp3:"audio/mpeg",wav:"audio/wav",aac:"audio/aac",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
function attachment(body){
  const m=body.match(/<attached:\s*([^>]+)>/i)||body.match(/(?:^|\n)([^\n]+?)\s*\((?:file attached|archivo adjunto|document joint|datei angehängt|file terlampir)\)/i);
  if(m)return {name:base(m[1].trim()).normalize("NFC"),caption:body.replace(m[0],"").trim()};
  const first=body.split("\n")[0].trim().normalize("NFC");
  return archive.has(first)?{name:first,caption:body.slice(first.length).trim()}:null;
}
const photoSheet=$("photoSheet"), photoStage=$("photoStage"), fullPhoto=$("fullPhoto");
let magnification=1, photoX=0, photoY=0, pinch=null, tap=null;
const fingers=new Map();
function positionPhoto(scale,x=0,y=0){
  magnification=Math.max(1,Math.min(5,scale));
  const edgeX=Math.max(0,(fullPhoto.offsetWidth*magnification-photoStage.clientWidth)/2);
  const edgeY=Math.max(0,(fullPhoto.offsetHeight*magnification-photoStage.clientHeight)/2);
  photoX=Math.min(edgeX,Math.max(-edgeX,x)); photoY=Math.min(edgeY,Math.max(-edgeY,y));
  fullPhoto.style.transform=`translate3d(${photoX}px,${photoY}px,0) scale(${magnification})`;
  $("photoMinus").disabled=magnification<=1;
  $("photoPlus").disabled=magnification>=5;
}
function zoomPhoto(scale,x=0,y=0){
  const ratio=Math.max(1,Math.min(5,scale))/magnification;
  positionPhoto(scale,x-(x-photoX)*ratio,y-(y-photoY)*ratio);
}
function stagePoint(e){
  const rect=photoStage.getBoundingClientRect();
  return {x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2};
}
function pinchPoint(){
  const [a,b]=[...fingers.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}
function openPhoto(url,name,label){
  fingers.clear();pinch=tap=null;
  fullPhoto.alt=label;fullPhoto.src=url;
  $("photoSave").href=url;$("photoSave").download=name;
  if(!photoSheet.open)photoSheet.showModal();
  positionPhoto(1);
}
$("photoClose").onclick=()=>photoSheet.close();
$("photoPlus").onclick=()=>zoomPhoto(magnification*1.5);
$("photoMinus").onclick=()=>zoomPhoto(magnification/1.5);
photoSheet.addEventListener("close",()=>{if(!photoSheet.open){
  fullPhoto.removeAttribute("src");$("photoSave").removeAttribute("href");
  fingers.clear();pinch=tap=null;
}});
fullPhoto.onload=()=>positionPhoto(magnification,photoX,photoY);
window.addEventListener("resize",()=>{if(photoSheet.open)positionPhoto(magnification,photoX,photoY);});
photoStage.addEventListener("pointerdown",e=>{
  if(e.button!==0||fingers.size>=2)return;
  const p=stagePoint(e);fingers.set(e.pointerId,{...p,startX:p.x,startY:p.y,time:e.timeStamp,moved:false});
  photoStage.setPointerCapture(e.pointerId);
  if(fingers.size===2){
    for(const current of fingers.values())current.moved=true;
    pinch={...pinchPoint(),scale:magnification,photoX,photoY};tap=null;
  }
});
photoStage.addEventListener("pointermove",e=>{
  const previous=fingers.get(e.pointerId);if(!previous)return;
  const p=stagePoint(e);
  fingers.set(e.pointerId,{...previous,...p,moved:previous.moved||Math.hypot(p.x-previous.startX,p.y-previous.startY)>8});
  if(pinch&&fingers.size===2){
    const mid=pinchPoint(),scale=Math.max(1,Math.min(5,pinch.scale*mid.d/pinch.d)),ratio=scale/pinch.scale;
    positionPhoto(scale,mid.x-(pinch.x-pinch.photoX)*ratio,mid.y-(pinch.y-pinch.photoY)*ratio);
  }else if(fingers.size===1&&magnification>1){
    positionPhoto(magnification,photoX+p.x-previous.x,photoY+p.y-previous.y);
  }
});
function endPhotoPointer(e){
  const p=fingers.get(e.pointerId);if(!p)return;
  fingers.delete(e.pointerId);pinch=null;
  if(e.type==="pointerup"&&!p.moved&&e.timeStamp-p.time<280){
    if(tap&&e.timeStamp-tap.time<325&&Math.hypot(p.x-tap.x,p.y-tap.y)<35){
      zoomPhoto(magnification>1?1:2.5,p.x,p.y);tap=null;
    }else tap={...p,time:e.timeStamp};
  }
}
for(const event of ["pointerup","pointercancel","lostpointercapture"])photoStage.addEventListener(event,endPhotoPointer);
function isSticker(name){
  return /(?:^|[\W_])(?:stk|sticker)(?=$|[\W_])/i.test(name);
}
const pdfUrls=new Set();
function releaseAttachment(url){
  if(pdfUrls.delete(url))setTimeout(()=>URL.revokeObjectURL(url),90000);
  else URL.revokeObjectURL(url);
}
function startPdfPreview(){
  let tab=null;
  try{
    tab=window.open("about:blank","_blank");
    if(tab){tab.opener=null;if(tab.document.body)tab.document.body.textContent="Opening local PDF…";}
  }catch{}
  return tab;
}
function media(box, info, token){
  const entry=archive.get(info.name), type=types[ext(info.name)]||"application/octet-stream";
  const mediaType=type.split("/")[0], sticker=mediaType==="image"&&isSticker(info.name);
  if(!entry){box.append(make("p","",info.name+" · not included in this export"));return;}
  if(sticker)box.classList.add("sticker-bubble");
  const pdf=type==="application/pdf", label=sticker?"Sticker":"Photo";
  const b=make("button",pdf?"pdf-open":"",pdf?"Open PDF":mediaType==="image"?"Open "+label.toLowerCase():"Open "+info.name);
  if(pdf){b.type="button";b.setAttribute("aria-label","Open PDF: "+info.name);}
  box.append(b);
  b.loadMedia=async(open=false)=>{
    if(b.disabled)return;
    b.disabled=true;
    const pdfTab=pdf&&open?startPdfPreview():null;
    try{
      const raw=await entry.read(32*mb);
      if(token!==run||!b.isConnected){pdfTab?.close();return;}
      const url=URL.createObjectURL(raw.slice(0,raw.size,type));
      urls.push(url);
      if(pdf){
        pdfUrls.add(url);
        const actions=make("div","pdf-actions");
        const preview=make("a","pdf-open","Open PDF");preview.href=url;preview.target="_blank";preview.rel="noopener noreferrer";
        preview.setAttribute("aria-label","Open PDF: "+info.name);
        const save=make("a","attachment-save","Save");save.href=url;save.download=info.name;
        actions.append(preview,save);b.replaceWith(actions);
        try{if(pdfTab&&!pdfTab.closed)pdfTab.location.replace(url);}catch{pdfTab?.close();}
      }else if(mediaType==="image"){
        const thumb=make("button","image-thumb"+(sticker?" sticker-thumb":""));
        thumb.type="button";thumb.setAttribute("aria-label","View "+label.toLowerCase());
        const img=make("img");img.alt="";img.draggable=false;img.src=url;thumb.append(img);
        thumb.onclick=()=>openPhoto(url,info.name,label);
        b.replaceWith(thumb);
        if(open)thumb.onclick();
      }else{
        const link=make("a","attachment-save","Save attachment");link.href=url;link.download=info.name;
        if(["audio","video"].includes(mediaType)){
          const node=make(mediaType);node.controls=true;node.preload="metadata";node.src=url;b.replaceWith(node,link);
        }else b.replaceWith(link);
      }
    }catch(e){pdfTab?.close();if(b.isConnected){b.textContent=e.message;b.disabled=false;}}
  };
  b.onclick=()=>b.loadMedia(true);
  if(mediaType==="image"&&entry.length<2*mb)observer?.observe(b);
}
function prettyTime(value){
  const parts=value.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?m\.?)?$/i);
  if(!parts)return value;
  const h=+parts[1], am=parts[3]?parts[3].toUpperCase():h<12?"A":"P";
  return (h%12||12)+":"+parts[2]+" "+am+"M";
}
function setPanel(id,toggle,show){$(id).hidden=!show;$(toggle).setAttribute("aria-expanded",String(show));}
function setFocus(on){
  const pane=$("messages"), bottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<28, pos=pane.scrollTop;
  document.body.classList.toggle("focused",on);
  $("fullscreen").setAttribute("aria-pressed",String(on));
  $("fullscreen").setAttribute("aria-label",on?"Exit full screen":"Full screen");
  $("fullscreen").title=on?"Exit full screen":"Full screen";
  pane.scrollTop=bottom?pane.scrollHeight:pos;
}
function header(){
  const me=$("person").value;
  const title=me&&names.length===2?names.find(n=>n!==me)||fileTitle:fileTitle;
  $("title").textContent=title;
  $("avatar").textContent=[...title.trim()].slice(0,1).join("").toUpperCase()||"·";
  $("infoAvatar").textContent=$("avatar").textContent; $("infoName").textContent=title;
}
function isOmitted(body){
  return /^<?\s*(?:media|image|photo|video|audio|sticker|document|gif|voice message|contact) omitted\s*>?$/i.test(body.trim());
}
function chooseVisibleRows(){
  rows=$("hideOmitted").checked?allRows.filter(r=>!isOmitted(r.body)):allRows;
  messageCount=rows.reduce((n,r)=>n+Boolean(r.name),0);
}
function render(mode="bottom"){
  if(photoSheet.open)photoSheet.close();
  observer?.disconnect();
  for(const u of urls)releaseAttachment(u);urls=[];
  const pane=$("messages"), old=pane.scrollHeight-pane.scrollTop, previous=pane.scrollTop;
  observer=typeof IntersectionObserver==="function"?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){observer.unobserve(e.target);e.target.loadMedia();}},{root:pane}):null;
  $("count").textContent=messageCount.toLocaleString()+" messages";
  const frag=document.createDocumentFragment(), start=Math.max(0,viewEnd-limit);
  if(start){
    const more=make("button","","Load earlier messages");
    more.onclick=()=>{limit+=page;render("earlier");};frag.append(more);
  }
  let last="", lastName="";
  for(let i=start;i<viewEnd;i++){
    const r=rows[i];    const date=dateString(r);
    if(date!==last){frag.append(make("div","day",date));last=date;lastName="";}
    if(!r.name){frag.append(make("div","notice",r.body));lastName="";continue;}
    const mine=$("person").value&&r.name===$("person").value;
    const first=r.name!==lastName;lastName=r.name;
    const nextRow=rows[i+1], tail=!nextRow||nextRow.name!==r.name||nextRow.a!==r.a||nextRow.b!==r.b||nextRow.c!==r.c;
    const box=make("article","bubble"+(mine?" mine":"")+(tail?" tail":""));
    box.setAttribute("aria-label",r.name);box.dataset.row=String(i);
    if(first&&!mine&&(names.length>2||!$("person").value))box.append(make("b","",r.name));
    const file=attachment(r.body), time=make("time",file?"media-time":null,prettyTime(r.time));
    time.title=r.time;
    if(file){
      media(box,file,run);
      if(file.caption){const caption=make("p");highlight(caption,file.caption,i);box.append(caption);}
      box.append(time);
    }else{
      const omitted=isOmitted(r.body);
      const body=make("p","has-time"+(omitted?" omitted":""));highlight(body,r.body,i);
      body.append(time);box.append(body);
    }
    frag.append(box);
  }
  if(viewEnd<rows.length){
    const later=make("button","","Load later messages");
    later.onclick=()=>{const currentStart=Math.max(0,viewEnd-limit);viewEnd=Math.min(rows.length,viewEnd+page);limit=viewEnd-currentStart;render("same");};
    frag.append(later);
  }
  if(!rows.length&&allRows.length)frag.append(make("div","notice","All messages hidden. Turn off Hide omitted media to show them."));
  pane.replaceChildren(frag);
  pane.scrollTop=mode==="earlier"?pane.scrollHeight-old:mode==="same"?previous:pane.scrollHeight;
}
function highlight(node,value,index){
  if(!queryText){node.append(value);return;}
  const pattern=new RegExp(queryText.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi");
  let pos=0;
  for(const m of value.matchAll(pattern)){
    node.append(value.slice(pos,m.index),make("mark",matchRows[matchAt]===index?"active-match":"",m[0]));
    pos=m.index+m[0].length;
  }
  node.append(value.slice(pos));
}
function jumpRow(index){
  if(index<0||index>=rows.length)return;
  const start=Math.max(0,viewEnd-limit);
  if(index<start||index>=viewEnd){
    limit=page;viewEnd=Math.min(rows.length,index+Math.floor(page/2));
  }
  render("same");
  $("messages").querySelector('[data-row="'+index+'"]')?.scrollIntoView({block:"center",behavior:"instant"});
}
function matchStatus(){
  $("matches").textContent=!queryText?"":matchRows.length?(matchAt+1)+" of "+matchRows.length.toLocaleString()+" matches":"No matches";
  $("prevMatch").disabled=matchAt<=0;
  $("nextMatch").disabled=matchAt<0||matchAt>=matchRows.length-1;
}
function moveMatch(by){
  const next=matchAt+by;
  if(next>=0&&next<matchRows.length){matchAt=next;matchStatus();jumpRow(matchRows[matchAt]);}
}
function clearSearch(){queryText="";matchRows=[];matchAt=-1;$("search").value="";matchStatus();}
function setSearch(on){
  setPanel("findbar","searchToggle",on);$("normalDock").hidden=on;$("searchDock").hidden=!on;
  if(on){matchStatus();$("search").focus();}
  else{clearSearch();render("same");}
}
const monthLabels=Array.from({length:12},(_,m)=>new Intl.DateTimeFormat("en",{month:"long"}).format(new Date(2020,m,1)));
const wheels={month:$("wheelMonth"),day:$("wheelDay"),year:$("wheelYear")};
const getRange=(lo,hi)=>Array.from({length:Math.max(0,hi-lo+1)},(_,i)=>i+lo);
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const dims=["year","month","day"];
let bounds=null, picked=null;
function dateBounds(){
  let first=Infinity,last=-Infinity;
  for(const r of allRows){if(!r.name)continue;const d=rowDate(r);if(d){const stamp=d.getTime();first=Math.min(first,stamp);last=Math.max(last,stamp);}}
  return Number.isFinite(first)?{min:new Date(first),max:new Date(last)}:null;
}
function wheelValues(kind,pick,range){
  const {min,max}=range, loY=min.getFullYear(), hiY=max.getFullYear();
  if(kind==="year")return getRange(loY,hiY);
  const loM=pick.year===loY?min.getMonth()+1:1, hiM=pick.year===hiY?max.getMonth()+1:12;
  if(kind==="month")return getRange(loM,hiM);
  const loD=pick.year===loY&&pick.month===min.getMonth()+1?min.getDate():1;
  const hiD=pick.year===hiY&&pick.month===max.getMonth()+1?max.getDate():new Date(pick.year,pick.month,0).getDate();
  return getRange(loD,hiD);
}
function clampPick(proposed,range){
  const next={...proposed};
  for(const kind of dims){
    const allowed=wheelValues(kind,next,range);
    next[kind]=clamp(next[kind],allowed[0],allowed.at(-1));
  }
  return next;
}
function rowHeight(col){return col.firstElementChild?.offsetHeight||34;}
function wheelPaint(col){
  const h=rowHeight(col), center=col.scrollTop/h, active=clamp(Math.round(center),0,col.children.length-1);
  const lo=Math.max(0,active-4), hi=Math.min(col.children.length-1,active+4);
  for(let i=lo;i<=hi;i++){
    const el=col.children[i], delta=clamp(i-center,-3,3), distance=Math.abs(delta);
    el.style.setProperty("--wheel-tilt",(-delta*20)+"deg");
    el.style.setProperty("--wheel-scale",String(1-distance*.085));
    el.style.setProperty("--wheel-alpha",String(1-distance*.19));
  }
  if(col.active!==active&&col.children[active]){
    col.children[col.active]?.setAttribute("aria-selected","false");
    col.children[active].setAttribute("aria-selected","true");
    col.setAttribute("aria-activedescendant",col.children[active].id);
    col.active=active;
  }
}
function renderWheels(source=null){
  if(!bounds||!picked)return;
  for(const kind of dims){
    const col=wheels[kind], values=wheelValues(kind,picked,bounds), sig=values.join();
    const changed=col.signature!==sig;
    if(changed){
      col.signature=sig;col.values=values;col.active=-1;
      col.replaceChildren(...values.map(value=>{
        const item=make("div","wheel-option");item.id="date-"+kind+"-"+value;
        item.setAttribute("role","option");item.setAttribute("aria-selected","false");
        item.append(make("span","",kind==="month"?monthLabels[value-1]:String(value)));
        item.onclick=()=>{
          const offset=col.values.indexOf(value)*rowHeight(col);
          col.scrollTo({top:offset,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
          if(matchMedia("(prefers-reduced-motion: reduce)").matches)selectWheel(kind,value,true);
        };
        return item;
      }));
    }
    if(kind!==source||changed){
      const offset=values.indexOf(picked[kind])*rowHeight(col);
      if(Math.abs(col.scrollTop-offset)>1){
        clearTimeout(col.settle);
        col.target=offset;
        col.scrollTop=offset;
      }
    }
    wheelPaint(col);
  }
}
function selectWheel(kind,value,positioned=false){
  if(!bounds||!Number.isFinite(value))return;
  const newPick=clampPick({...picked,[kind]:value},bounds);
  if(dims.every(key=>newPick[key]===picked[key]))return;
  picked=newPick;renderWheels(positioned?kind:null);
}
for(const kind of dims){
  const col=wheels[kind];
  col.addEventListener("scroll",()=>{
    if(!$("dateSheet").open||!col.values)return;
    if(!col.frame)col.frame=requestAnimationFrame(()=>{col.frame=0;wheelPaint(col);});
    if(col.target!==undefined&&Math.abs(col.scrollTop-col.target)<1){col.target=undefined;return;}
    col.target=undefined;clearTimeout(col.settle);
    col.settle=setTimeout(()=>{
      if(!$("dateSheet").open)return;
      const i=clamp(Math.round(col.scrollTop/rowHeight(col)),0,col.values.length-1);
      selectWheel(kind,col.values[i],true);
    },170);
  },{passive:true});
  col.addEventListener("keydown",event=>{
    if(!picked||!col.values||!["ArrowUp","ArrowDown","Home","End","PageUp","PageDown"].includes(event.key))return;
    event.preventDefault();clearTimeout(col.settle);
    const i=col.values.indexOf(picked[kind]), last=col.values.length-1;
    const j=event.key==="Home"?0:event.key==="End"?last:clamp(i+({ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5}[event.key]||0),0,last);
    selectWheel(kind,col.values[j]);
  });
}
function showDate(){
  $("dateNote").textContent="";
  bounds=dateBounds();
  $("goDate").disabled=!bounds;
  if(bounds){
    const first=bounds.min, d=bounds.max;
    picked={year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()};
    $("dateRange").textContent="Earliest message: "+dateFormatter.format(first);
  }else{
    picked=null;for(const kind of dims){wheels[kind].replaceChildren();wheels[kind].values=[];}
    $("dateRange").textContent="No dated messages in this export.";
  }
  $("dateSheet").showModal();renderWheels();
}
const stackView=matchMedia("(max-width: 780px)");
let libraryPosition=0, returnControl=null;
function readerLayout(open){
  $("welcome").hidden=open&&stackView.matches;
  document.body.classList.toggle("reader-open",open);
  document.body.classList.toggle("library-return",!open);
  if(open&&stackView.matches)window.scrollTo(0,0);
  if(!open&&stackView.matches)window.scrollTo(0,libraryPosition);
}
stackView.addEventListener("change",()=>{
  if(!$("reader").hidden)readerLayout(true);
});
function show(raw, files, name, person, hideOmitted=false){
  const parsed=parse(raw);if(!parsed.some(r=>r.name))throw new Error("No WhatsApp messages found. Choose the exported ZIP or the chat TXT file.");
  allRows=parsed;archive=files;$("hideOmitted").checked=hideOmitted===true;chooseVisibleRows();
  names=[...new Set(allRows.map(r=>r.name).filter(Boolean))];
  $("person").replaceChildren(new Option("Choose your name",""),...names.map(n=>new Option(n,n)));
  $("person").value=person||"";
  $("dateLabel").hidden=allRows.every(r=>r.a.length===4);
  $("dateOrder").value=allRows.some(r=>r.a.length!==4&&+r.b>12)?"mdy":"dmy";
  fileTitle=name==="Demo chat"?name:name.replace(/\.(zip|txt)$/i,"").replace(/^WhatsApp Chat\s*(?:with\s*|[-–]\s*)?/i,"")||"Conversation";header();
  if($("reader").hidden){
    libraryPosition=window.scrollY;
    returnControl=document.activeElement?.dataset.archiveId??document.activeElement?.id;
  }
  clearSearch();limit=page;viewEnd=rows.length;$("reader").hidden=false;readerLayout(true);firstChoosing=!person;setPanel("controls","options",!person);setSearch(false);
  if(firstChoosing){$("details").showModal();$("person").focus();}
  else $("close").focus({preventScroll:true});
}
async function openArchive(blob,name,person,order,hideOmitted){
  const files=ext(name)==="zip"?await zip(blob):new Map();
  let chat=blob;
  if(ext(name)==="zip"){
    let entry=files.get("_chat.txt");
    if(!entry){const txt=[...files].filter(([name])=>ext(name)==="txt");entry=txt.find(([name])=>/^whatsapp chat/i.test(name))?.[1]||(txt.length===1?txt[0][1]:null);}
    if(!entry)throw new Error("No chat TXT found in the ZIP. Export one WhatsApp conversation at a time.");
    chat=await entry.read(20*mb);
  }
  if(chat.size>20*mb)throw new Error("This text export is too large. The text limit is 20 MB.");
  const raw=await chat.text();
  show(raw,files,name,person,hideOmitted);
  if(order==="dmy"||order==="mdy"){$("dateOrder").value=order;render("same");}
}
$("demo").onclick=()=>{
  ++run;$("status").textContent="";
  show("[24/11/2026, 17:50:10] Maya: Coffee tomorrow?\n[24/11/2026, 17:51:30] Alex: Sure, how about 10?\n[24/11/2026, 17:53:00] Maya: Let’s meet at the coffee shop.\n[24/11/2026, 17:53:30] Maya: sticker omitted\n[24/11/2026, 17:54:14] Alex: Sounds good!\n[25/11/2026, 08:10:00] Maya: See you at 10!",new Map(),"Demo chat","Alex");
};
$("close").onclick=()=>{
  if(document.fullscreenElement=== $("reader"))document.exitFullscreen?.().catch(()=>{});
  setFocus(false);
  for(const id of ["details","dateSheet","installSheet","photoSheet"])if($(id).open)$(id).close();
  ++run;rows=[];allRows=[];names=[];messageCount=0;fileTitle="";archive=new Map();observer?.disconnect();urls.forEach(releaseAttachment);urls=[];
  $("messages").replaceChildren();$("person").replaceChildren();$("search").value="";$("title").textContent="";$("count").textContent="";$("status").textContent="";$("reader").hidden=true;readerLayout(false);
  const previous=[...$("savedList").querySelectorAll("[data-archive-id]")].find(el=>el.dataset.archiveId===returnControl)
    ||document.getElementById(returnControl||"pickArchive")||$("pickArchive");
  previous.focus({preventScroll:true});
};
$("person").onchange=()=>{
  header();
  render("same");
  if(firstChoosing&&$("person").value){firstChoosing=false;$("details").close();}
};
$("contactInfo").onclick=()=>$("details").showModal();
$("infoClose").onclick=()=>$("details").close();
$("infoSearch").onclick=()=>{$("details").close();setSearch(true);};
$("infoDate").onclick=()=>{$("details").close();showDate();};
$("options").onclick=()=>setPanel("controls","options",$("controls").hidden);
$("searchToggle").onclick=()=>setSearch(true);
$("cancelSearch").onclick=()=>{setSearch(false);$("searchToggle").focus();};
$("jump").onclick=$("searchJump").onclick=showDate;
$("dateClose").onclick=()=>$("dateSheet").close();
$("goDate").onclick=()=>{
  if(!bounds||!picked)return;
  // Use the currently visible wheel values even if scrolling just stopped.
  const visible={...picked};
  for(const kind of dims){
    const col=wheels[kind], idx=clamp(Math.round(col.scrollTop/rowHeight(col)),0,col.values.length-1);
    visible[kind]=col.values[idx]??picked[kind];
  }
  picked=clampPick(visible,bounds);
  const target=new Date(picked.year,picked.month-1,picked.day);
  let next=-1, best=Infinity;
  for(let i=0;i<rows.length;i++){
    if(!rows[i].name)continue;
    const date=rowDate(rows[i]);
    if(date&&date>=target&&+date<best){next=i;best=+date;if(best===+target)break;}
  }
  if(next<0){$("dateNote").textContent="There are no messages on or after that date.";return;}
  $("dateSheet").close();setSearch(false);jumpRow(next);
};
$("hideOmitted").onchange=()=>{
  const pane=$("messages"), atBottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<28;
  const visible=[...pane.querySelectorAll("[data-row]")].find(el=>el.offsetTop+el.offsetHeight>pane.scrollTop+65);
  const oldIndex=visible?Number(visible.dataset.row):viewEnd-1, previous=rows[oldIndex], rawIndex=allRows.indexOf(previous);
  chooseVisibleRows();viewEnd=rows.length;limit=page;
  if(queryText){$("search").oninput();return;}
  if(atBottom||rawIndex<0||!rows.length){render();return;}
  let anchor=rows.indexOf(previous);
  if(anchor<0){
    for(let i=rawIndex+1;i<allRows.length;i++)if(!isOmitted(allRows[i].body)){anchor=rows.indexOf(allRows[i]);break;}
  }
  if(anchor<0)render();else jumpRow(anchor);
};
$("latest").onclick=()=>{limit=page;viewEnd=rows.length;render();};
$("appearance").onchange=()=>$("reader").dataset.theme=$("appearance").value;
$("prevMatch").onclick=()=>moveMatch(-1);
$("nextMatch").onclick=()=>moveMatch(1);
const phoneSafari=/iPhone|iPod/.test(navigator.userAgent), standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if(phoneSafari&&standalone)$("fullscreen").hidden=true;
$("installClose").onclick=()=>$("installSheet").close();
$("fullscreen").onclick=()=>{
  if(phoneSafari&&!standalone){$("installSheet").showModal();return;}
  if(document.body.classList.contains("focused")){
    setFocus(false);
    if(document.fullscreenElement===$("reader"))document.exitFullscreen?.().catch(()=>{});
    return;
  }
  setFocus(true);
  if(document.fullscreenEnabled&&$("reader").requestFullscreen){
    $("reader").requestFullscreen({navigationUI:"hide"}).catch(()=>{});
  }
};
document.addEventListener("fullscreenchange",()=>{
  if(document.fullscreenElement===$("reader"))nativeFull=true;
  else if(nativeFull){nativeFull=false;setFocus(false);}
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||$("reader").hidden||$("details").open||$("dateSheet").open||$("installSheet").open||photoSheet.open)return;
  if(!$("findbar").hidden){$("cancelSearch").click();return;}
  if(!document.fullscreenElement&&document.body.classList.contains("focused"))setFocus(false);
});
$("dateOrder").onchange=()=>render("same");
$("search").oninput=()=>{
  queryText=$("search").value.trim();
  const q=queryText.toLowerCase();matchRows=[];
  if(q)for(let i=0;i<rows.length;i++)if(rows[i].body.toLowerCase().includes(q))matchRows.push(i);
  matchAt=matchRows.length-1;matchStatus();
  if(matchAt>=0)jumpRow(matchRows[matchAt]);else render("same");
};
