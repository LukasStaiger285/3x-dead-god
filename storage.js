// The stored text this tab knows about. Anything else on disk was written by another tab.
let seenRaw=null,unsaved=false;
// A write that failed is tried again with the next input, unless another tab has written since.
function retry(){
  try{
    if((localStorage.getItem(key)??null)!==seenRaw)return;
    localStorage.setItem(key,lastSaved);
  }catch{return}
  seenRaw=lastSaved;unsaved=false;storageOK=true;writeJournal();
}
function adopt(raw){
  seenRaw=raw;
  try{
    const remote=JSON.parse(raw);
    if(!remote?.freshSlots2026)throw Error();
    state=normalize(remote);lastSaved=JSON.stringify(state);historySteps=loadJournal();choice=0;
    return true;
  }catch{saveBlocked=true;storageOK=false;return false}
}
// Run before anything changes the state: a tab can miss the other tab's storage event, for example
// while it is frozen in the background, and would then overwrite that progress with its old copy.
function catchUp(){
  // Entries that could not be written exist only here: keep them.
  if(saveBlocked||unsaved)return false;
  let raw;
  try{raw=localStorage.getItem(key)??null}catch{return false}
  return raw!==seenRaw&&adopt(raw);
}
// Existing, private tracker. Keep the v1 key and the original File 1 payload.
function loadState(){
  try{
    const raw=localStorage.getItem(key)??null;
    seenRaw=raw;
    if(raw){
      const old=JSON.parse(raw);
      const valid=normalize(old);
      // Load legacy slots without writing or resetting any of them.
      state=valid;
    }
  }catch(e){
    storageOK=false;
    try{state=normalize(JSON.parse(localStorage.getItem(key)))}catch{}
    saveBlocked=true;
  }
  state.freshSlots2026=true;
  lastSaved=JSON.stringify(state);
  historySteps=loadJournal();
}
// The journal has its own key, so the v1 payload and backups stay as they are. Each entry keeps what it
// changed (exact undo, also after a reload) and what was entered (to replay the entries after a removed one).
const journalKey=()=>key+'-log';
function stateMark(text){
  const s=JSON.stringify(normalize(JSON.parse(text)));let h=2166136261;
  for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
  return (h>>>0).toString(36)+'.'+s.length;
}
// A journal that does not belong to the stored state (written elsewhere in between) is ignored.
function loadJournal(){
  try{
    const stored=JSON.parse(localStorage.getItem(journalKey()));
    if(Array.isArray(stored?.entries)&&stored.head===stateMark(lastSaved))return stored.entries;
  }catch{}
  return [];
}
function writeJournal(){
  while(historySteps.length>60)historySteps.shift();
  const head=stateMark(lastSaved),text=()=>JSON.stringify({head,entries:historySteps});
  let out=text();
  while(out.length>600000&&historySteps.length>1){historySteps.shift();out=text()}
  try{localStorage.setItem(journalKey(),out)}catch{}
}
function persist(message,canUndo){
  const next=JSON.stringify(state);
  try{
    if(saveBlocked)throw Error();
    // Never write over a save this tab has not seen, for example after its own write had failed.
    if((localStorage.getItem(key)??null)!==seenRaw)throw Error();
    localStorage.setItem(key,next);storageOK=true;seenRaw=next;unsaved=false;
  }catch{storageOK=false;unsaved=!saveBlocked}
  lastSaved=next;
  if(storageOK)writeJournal();
  msg(storageOK?message:'Eingetragen, aber noch nicht gespeichert. Nicht erneut eintragen, sondern ein Backup laden.',canUndo);
}
function save(message,op){
  if(JSON.stringify(state)===lastSaved&&op.type!=='remove')return;
  const entry={id:(historySteps.at(-1)?.id||0)+1,at:Date.now(),file,op};
  if(op.type==='import')entry.snapshot=lastSaved;
  else entry.delta=diffFile(JSON.parse(lastSaved).files[file],state.files[file]);
  historySteps.push(entry);
  persist(message,true);
}
function diffFile(a,b){
  const was=new Set(a.done),now=new Set(b.done),d={};
  const add=b.done.filter(x=>!was.has(x)),del=a.done.map((x,i)=>[i,x]).filter(([,x])=>!now.has(x));
  if(add.length)d.add=add;
  if(del.length)d.del=del;
  const c=[...new Set([...Object.keys(a.c),...Object.keys(b.c)])].filter(k=>a.c[k]!==b.c[k]);
  if(c.length)d.c=Object.fromEntries(c.map(k=>[k,[a.c[k]??null,b.c[k]??null]]));
  if(a.streakNow!==b.streakNow)d.streak=a.streakNow;
  if(JSON.stringify(a.daily)!==JSON.stringify(b.daily))d.daily=a.daily;
  const had=new Set((a.attempts||[]).map(x=>x.at)),has=new Set((b.attempts||[]).map(x=>x.at));
  const gained=[...has].filter(at=>!had.has(at)),lost=(a.attempts||[]).map((x,i)=>[i,x]).filter(([,x])=>!has.has(x.at));
  if(gained.length||lost.length)d.tries={add:gained,del:lost,fresh:!a.attempts};
  return d;
}
function revertFile(slot,d){
  const added=new Set(d.add),done=slot.done.filter(x=>!added.has(x));
  for(const [i,x] of d.del||[])done.splice(i,0,x);
  slot.done=done;
  for(const [k,[old]] of Object.entries(d.c||{}))if(old===null)delete slot.c[k];else slot.c[k]=old;
  if(d.streak!==undefined)slot.streakNow=d.streak;
  if(d.daily)slot.daily=structuredClone(d.daily);
  if(d.tries){
    const added=new Set(d.tries.add),list=(slot.attempts||[]).filter(x=>!added.has(x.at));
    for(const [i,x] of d.tries.del)list.splice(i,0,structuredClone(x));
    if(d.tries.fresh&&!list.length)delete slot.attempts;else slot.attempts=list;
  }
}
function replay(slot,op){
  if(op.type==='run')applyRun(slot,op.run);
  else if(op.type==='set')update(slot,op.key,op.on);
  else if(op.type==='setup')for(const k of op.keys)update(slot,k,true);
  else if(op.type==='count')for(const [k,v] of op.values)setCounter(k,v,slot);
  else if(op.type==='bump')setCounter(op.k,(links.counts(slot)[op.k]||0)+1,slot);
  else if(op.type==='daily')applyDaily(slot,op.date,op.result);
}
// Entries of one File since the last import. An import changes all Files at once, so older entries can
// only be undone in order. A removal whose target was trimmed off the journal blocks what precedes it.
function replayWindow(entry){
  if(!entry||entry.void||['import','remove'].includes(entry.op.type))return null;
  const recent=historySteps.slice(historySteps.findLastIndex(e=>e.snapshot)+1).filter(e=>e.file===entry.file);
  const i=recent.indexOf(entry);
  if(i<0)return null;
  // Start early enough to include every entry that was removed before, or its removal would be lost.
  const first=recent.findIndex(e=>e.void),tail=recent.slice(first<0?i:Math.min(i,first));
  return tail.some(e=>e.op.type==='remove'&&!tail.some(t=>t.id===e.op.target))?null:tail;
}
// The File as it would be had this entry never been made. Writes nothing.
function withoutEntry(id){
  const entry=historySteps.find(e=>e.id===id),tail=replayWindow(entry);
  if(!tail)return null;
  const slot=structuredClone(state.files[entry.file]);
  for(const e of [...tail].reverse())revertFile(slot,e.delta);
  for(const e of tail)if(e!==entry&&!e.void&&e.op.type!=='remove')replay(slot,e.op);
  return slot;
}
function removeEntry(id){
  const slot=withoutEntry(id);
  if(!slot)return;
  const entry=historySteps.find(e=>e.id===id);
  file=entry.file;state.files[file]=slot;entry.void=true;
  save('Eintrag zurückgenommen',{type:'remove',target:id,title:'Zurückgenommen · '+entry.op.title});
}
function undo(){
  const previous=historySteps.pop();
  if(!previous)return;
  if(file!==previous.file){preferredChar='';character='isaac';taintedGrid=false;preference='auto'}
  file=previous.file;
  if(previous.snapshot)state=JSON.parse(previous.snapshot);
  else{
    revertFile(state.files[file],previous.delta);
    if(previous.op.type==='remove'){const target=historySteps.find(e=>e.id===previous.op.target);if(target)delete target.void}
  }
  persist('Änderung zurückgenommen',false);render();
}
function downloadSave(text,tag){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='3x-Dead-God-'+tag+'-'+dailyDefaultDate()+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function setCounter(k,value,slot=f()){
  const max=COUNTERS.find(([key])=>key===k)[2];
  slot.c[k]=Math.max(0,Math.min(max,Math.trunc(+value||0)));
  if(k==='heart'&&slot.c.heart<10)update(slot,'s234',false);
  if(k==='streak')slot.streakNow=Math.min(slot.streakNow||0,slot.c[k]);
  Object.entries(LIMITS).forEach(([id,[field,n]])=>{if(field===k&&slot.c[k]<n)update(slot,S(id),false)});
}
// Pure, so an import can be shown before anything is written.
function mergedState(base,backup){
  const proposal=normalize(backup);
  const result={...proposal,...base};
  result.files=base.files.map((old,i)=>{
    const next=proposal.files[i];
    if(i===1&&backup.d6Applied&&!backup.freshSlots2026&&!next.done.includes('m:blue_baby:isaac')) next.done=next.done.filter(x=>x!=='s29');
    const c={...next.c,...old.c,...Object.fromEntries(COUNTERS.map(([k])=>[k,Math.max(old.c[k]||0,next.c[k]||0)]))};
    const daily=[...new Map([...old.daily,...next.daily].map(pair=>[pair.join('|'),pair])).values()];
    const last=day=>day.filter(x=>x[1]!=='online').map(x=>x[0]).sort().at(-1)||'';
    const streakNow=last(old.daily)>last(next.daily)?old.streakNow:last(old.daily)<last(next.daily)?next.streakNow:Math.max(old.streakNow,next.streakNow);
    const merged={...next,...old,done:[...new Set([...old.done,...next.done])],c,daily,streakNow};
    const tries=[...new Map([...next.attempts||[],...old.attempts||[]].map(x=>[x.at,x])).values()].sort((a,b)=>a.at-b.at);
    if(tries.length)merged.attempts=tries;
    return merged;
  });
  return result;
}
function mergeState(backup){state=mergedState(state,backup)}
// What the text would make of the current state, and which File it is about.
function importProposal(data){
  const input=data.trim();
  const patch=input.match(/^File ([123]) ((?:\+[^ ]+ ?)+)$/i);
  if(!patch)return {next:mergedState(state,JSON.parse(input)),target:file};
  const ids=patch[2].split(/\s+/).map(s=>s.slice(1));
  if(!ids.every(id=>legal.test(id)))throw Error('Unbekannte Aufgaben-ID.');
  const next=structuredClone(state),target=Number(patch[1])-1;
  ids.forEach(id=>update(next.files[target],id,true));
  return {next,target};
}
function importSave(data){
  try{
    catchUp();
    const {next,target}=importProposal(data);
    state=next;file=target;choice=0;
    save('Backup ergänzt',{type:'import',title:'Backup ergänzt'});render();msg('Fortschritt ergänzt. Bestehende Einträge bleiben erhalten.');
  }catch(e){msg('Import fehlgeschlagen. '+e.message)}
}
// Per File what an import adds. `again` are entries the journal shows as removed before.
function importChanges(next){
  return state.files.map((old,i)=>{
    const now=next.files[i],a=derived(old),b=derived(now);
    const added=[...b.done].filter(k=>!a.done.has(k));
    // Expanded like the save itself, so a removed Secret also names its Mark.
    const removed=links.expand(historySteps.filter(e=>e.file===i).flatMap(e=>(e.delta?.del||[]).map(([,k])=>k)));
    const from=links.counts(old,a.done),to=links.counts(now,b.done);
    const days=new Set(old.daily.map(x=>x.join('|'))),tries=new Set((old.attempts||[]).map(x=>x.at));
    const change={marks:added.filter(k=>k.startsWith('m:')),secrets:added.filter(k=>/^s\d+$/.test(k)),
      challenges:added.filter(k=>/^q\d+$/.test(k)),items:added.filter(k=>/^i\d+$/.test(k)),again:added.filter(k=>removed.has(k)),
      counts:COUNTERS.filter(([k])=>(from[k]||0)!==(to[k]||0)).map(([k,name])=>name.split(' / ')[0]+' '+(from[k]||0)+' → '+(to[k]||0)),
      daily:now.daily.filter(x=>!days.has(x.join('|'))).length,attempts:(now.attempts||[]).filter(x=>!tries.has(x.at)).length};
    if((old.streakNow||0)!==(now.streakNow||0))change.counts.push('Aktuelle Daily-Serie '+(old.streakNow||0)+' → '+now.streakNow);
    const stored=new Set(old.done);
    change.any=now.done.some(k=>!stored.has(k))||COUNTERS.some(([k])=>(old.c[k]||0)!==(now.c[k]||0))||Boolean(change.counts.length||change.daily||change.attempts);
    return change;
  });
}
// A running clock lives beside the save: starting a run changes no progress.
const timerKey=()=>key+'-timer';
function loadTimer(){
  try{const t=JSON.parse(localStorage.getItem(timerKey()));return t&&t.at>0&&t.file>=0&&t.file<3&&t.run?.c&&Array.isArray(t.run.goals)&&t.run.base?t:null}catch{return null}
}
function setTimer(timer){
  try{timer?localStorage.setItem(timerKey(),JSON.stringify(timer)):localStorage.removeItem(timerKey())}catch{msg('Die Uhr ließ sich nicht speichern.')}
}
// When the state last left this browser. Its own key; the save itself is not touched.
const backupKey=()=>key+'-backup';
function noteBackup(kind){
  try{localStorage.setItem(backupKey(),JSON.stringify({at:Date.now(),kind,mark:stateMark(lastSaved)}))}catch{}
  render();
}
function backupStatus(){
  let last=null;
  try{last=JSON.parse(localStorage.getItem(backupKey()))}catch{}
  if(!last?.at){
    const progress=state.files.some(x=>x.done.length||x.daily.length||x.attempts?.length||Object.values(x.c).some(Boolean));
    return {last:null,due:progress};
  }
  const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate());
  const days=Math.round((day(new Date())-day(new Date(last.at)))/864e5),changed=stateMark(lastSaved)!==last.mark;
  return {last,days,changed,due:changed&&days>=7};
}
