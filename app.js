"use strict";
const $=id=>document.getElementById(id), dec=new TextDecoder(), mb=1024**2, page=240;
let rows=[], archive=new Map(), urls=[], observer, run=0, limit=page, names=[], fileTitle="", messageCount=0, nativeFull=false;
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
const types={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",avif:"image/avif",opus:"audio/ogg; codecs=opus",ogg:"audio/ogg",m4a:"audio/mp4",mp3:"audio/mpeg",wav:"audio/wav",aac:"audio/aac",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
function attachment(body){
  const m=body.match(/<attached:\s*([^>]+)>/i)||body.match(/(?:^|\n)([^\n]+?)\s*\((?:file attached|archivo adjunto|document joint|datei angehängt|file terlampir)\)/i);
  if(m)return {name:base(m[1].trim()).normalize("NFC"),caption:body.replace(m[0],"").trim()};
  const first=body.split("\n")[0].trim().normalize("NFC");
  return archive.has(first)?{name:first,caption:body.slice(first.length).trim()}:null;
}
function media(box, info, token){
  const entry=archive.get(info.name);
  if(!entry){box.append(make("p","",info.name+" · not included in this export"));return;}
  const b=make("button","","Open "+info.name);
  box.append(b);
  b.addEventListener("click",async()=>{
    b.disabled=true;
    try{
      const raw=await entry.read(32*mb);
      if(token!==run||!b.isConnected)return;
      const type=types[ext(info.name)]||"application/octet-stream", url=URL.createObjectURL(raw.slice(0,raw.size,type));
      urls.push(url);
      const link=make("a","","Save attachment");link.href=url;link.download=info.name;
      const mediaType=type.split("/")[0];
      if(["image","audio","video"].includes(mediaType)){
        const node=make(mediaType==="image"?"img":mediaType);
        if(mediaType==="image")node.alt=info.name;else{node.controls=true;node.preload="metadata";}
        node.src=url;b.replaceWith(node,link);
      }else b.replaceWith(link);
    }catch(e){if(b.isConnected){b.textContent=e.message;b.disabled=false;}}
  });
  if(types[ext(info.name)]?.startsWith("image/")&&entry.length<2*mb)observer?.observe(b);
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
function render(mode="bottom"){
  observer?.disconnect();
  for(const u of urls)URL.revokeObjectURL(u);urls=[];
  const pane=$("messages"), old=pane.scrollHeight-pane.scrollTop, previous=pane.scrollTop;
  observer=typeof IntersectionObserver==="function"?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){observer.unobserve(e.target);e.target.click();}},{root:pane}):null;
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
      const omitted=/^(?:<?media omitted>?|(?:image|video|audio|sticker|document|gif) omitted)$/i.test(r.body);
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
function showDate(){
  $("dateNote").textContent="";
  const entry=rows.at(-1), d=entry&&rowDate(entry);
  if(d)$("pickDate").value=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  $("dateSheet").showModal();
}
function show(raw, files, name, person){
  const parsed=parse(raw);if(!parsed.some(r=>r.name))throw new Error("No WhatsApp messages found. Choose the exported ZIP or the chat TXT file.");
  rows=parsed;archive=files;
  names=[...new Set(rows.map(r=>r.name).filter(Boolean))];messageCount=rows.reduce((n,r)=>n+Boolean(r.name),0);
  $("person").replaceChildren(new Option("Choose your name",""),...names.map(n=>new Option(n,n)));
  $("person").value=person||"";
  $("dateLabel").hidden=rows.every(r=>r.a.length===4);
  $("dateOrder").value=rows.some(r=>r.a.length!==4&&+r.b>12)?"mdy":"dmy";
  fileTitle=name==="Demo chat"?name:name.replace(/\.(zip|txt)$/i,"").replace(/^WhatsApp Chat\s*(?:with\s*|[-–]\s*)?/i,"")||"Conversation";header();
  clearSearch();limit=page;viewEnd=rows.length;$("reader").hidden=false;$("welcome").hidden=true;firstChoosing=!person;setPanel("controls","options",!person);setSearch(false);
  if(firstChoosing){$("details").showModal();$("person").focus();}
}
$("file").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  const token=++run;$("status").textContent="Opening on this device…";
  try{
    const files=ext(f.name)==="zip"?await zip(f):new Map();
    let chat=f;
    if(ext(f.name)==="zip"){
      let entry=files.get("_chat.txt");
      if(!entry){const txt=[...files].filter(([name])=>ext(name)==="txt");entry=txt.find(([name])=>/^whatsapp chat/i.test(name))?.[1]||(txt.length===1?txt[0][1]:null);}
      if(!entry)throw new Error("No chat TXT found in the ZIP. Export one WhatsApp conversation at a time.");
      chat=await entry.read(20*mb);
    }
    if(chat.size>20*mb)throw new Error("This text export is too large. The text limit is 20 MB.");
    const raw=await chat.text();
    if(token===run){show(raw,files,f.name);$("status").textContent="";}
  }catch(e){if(token===run)$("status").textContent=e.message;}
  finally{$("file").value="";}
});
$("demo").onclick=()=>{
  ++run;$("status").textContent="";
  show("[24/11/2026, 17:50:10] Papi: Udah makan belum?\n[24/11/2026, 17:51:30] Aku: Belum, baru pulang kelas 😅\n[24/11/2026, 17:53:00] Papi: Jangan lupa makan ya.\n[24/11/2026, 17:54:14] Aku: Iya Pi. Nanti aku telpon.\n[25/11/2026, 08:10:00] Papi: Semangat kuliahnya hari ini!",new Map(),"Demo chat","Aku");
};
$("close").onclick=()=>{
  if(document.fullscreenElement=== $("reader"))document.exitFullscreen?.().catch(()=>{});
  setFocus(false);
  for(const id of ["details","dateSheet"])if($(id).open)$(id).close();
  ++run;rows=[];names=[];messageCount=0;fileTitle="";archive=new Map();observer?.disconnect();urls.forEach(URL.revokeObjectURL);urls=[];
  $("messages").replaceChildren();$("person").replaceChildren();$("search").value="";$("title").textContent="";$("count").textContent="";$("status").textContent="";$("reader").hidden=true;$("welcome").hidden=false;$("file").focus();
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
  const pick=$("pickDate").value.split("-").map(Number);
  if(pick.length!==3){$("dateNote").textContent="Choose a date first.";return;}
  const target=new Date(pick[0],pick[1]-1,pick[2]);
  const next=rows.findIndex(r=>r.name&&rowDate(r)>=target);
  if(next<0){$("dateNote").textContent="There are no messages on or after that date.";return;}
  $("dateSheet").close();setSearch(false);jumpRow(next);
};
$("latest").onclick=()=>{limit=page;viewEnd=rows.length;render();};
$("appearance").onchange=()=>$("reader").dataset.theme=$("appearance").value;
$("prevMatch").onclick=()=>moveMatch(-1);
$("nextMatch").onclick=()=>moveMatch(1);
$("fullscreen").onclick=()=>{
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
  if(e.key!=="Escape"||$("reader").hidden||$("details").open||$("dateSheet").open)return;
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
