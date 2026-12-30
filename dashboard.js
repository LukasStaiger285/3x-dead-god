let logging=null,preferredChar='',noticeTimer,plans=[],choice=0,preference='auto',budget=0,onlyReady=false,taintedGrid=false;
function msg(t,canUndo=false){
  $('notice').textContent=t;clearTimeout(noticeTimer);
  if(canUndo&&historySteps.length){
    const btn=document.createElement('button');
    btn.dataset.action='undo';btn.innerHTML=icon('undo')+'Rückgängig';
    $('notice').append(btn);
  }
  noticeTimer=setTimeout(()=>$('notice').textContent='',canUndo?6500:4200);
}
function meter(v,total){return '<span class="meter"><i style="width:'+Math.min(100,v/total*100)+'%"></i></span>'}
function renderHeader(){
  const files=state.files.map(x=>derived(x));
  $('profiles').innerHTML=files.map(({done,marks},i)=>'<button data-file="'+i+'" aria-pressed="'+(i===file)+'" title="'+marks+' Hard-Marks, '+doneCount(done,CATALOG.secrets.map(([id])=>S(id)))+' Secrets">'+(done.has('s637')?sprite('crown'):'')+'File '+(i+1)+'</button>').join('');
  $('total').innerHTML='<b>∞</b> '+files.filter(x=>x.done.has('s637')).length+' / 3 Dead God';
  $('tabs').innerHTML=tabs.map(([id,name])=>'<button data-view="'+id+'" aria-pressed="'+(view===id)+'">'+icon(id)+name+'</button>').join('');
  $('undo').disabled=!historySteps.length;
  $('undo').title=historySteps.length?'Letzte Änderung auf File '+(historySteps.at(-1).file+1)+' zurücknehmen':'Keine Änderung zum Zurücknehmen';
  $('save-state').innerHTML=storageOK?'Lokal gespeichert':'Nur diese Sitzung';
  $('save-state').classList.toggle('warn',!storageOK);
  $('storageAlert').hidden=storageOK;
  $('brand').innerHTML=sprite('skull')+'<span>3× Dead God</span>';
  $('undo').innerHTML=icon('undo');
  $('quickSave').innerHTML=icon('sync')+'<span>Backup</span>';
  renderBackupStatus();
}
function renderBackupStatus(){
  const {last,days,changed,due}=backupStatus();
  $('quickSave').classList.toggle('due',due);
  $('quickSave').setAttribute('aria-label',due?'Backup fällig':'Backup');
  $('quickSave').title=due?'Backup fällig':'Backup';
  $('backupStatus').classList.toggle('warn',due);
  $('backupStatus').textContent=!last?'Noch kein Backup von diesem Browser erfasst.':
    'Letztes Backup '+(days<1?'heute':days===1?'gestern':'vor '+days+' Tagen')+' ('+last.kind+'). '+(changed?'Seitdem gibt es Änderungen.':'Seitdem ist alles unverändert.');
}
// The preview writes nothing. It belongs to one state and is rebuilt if that state changed meanwhile.
let pendingImport=null;
function previewImport(text){
  let proposal;
  try{proposal=importProposal(text)}catch(e){msg('Import fehlgeschlagen. '+e.message);return}
  const changes=importChanges(proposal.next),any=changes.some(c=>c.any);
  pendingImport=any?{text,base:lastSaved}:null;
  const itemName=k=>CATALOG.items.find(([n])=>'i'+n===k)?.[1]||k;
  const name=k=>k[0]==='i'?itemName(k):dependency(k);
  const list=(ids,one,many)=>ids.length?'<details class="importList"><summary>+'+ids.length+' '+(ids.length===1?one:many)+'</summary><p>'+escapeHTML(ids.map(name).join(' · '))+'</p></details>':'';
  const block=(c,i)=>'<section class="importFile"><h3>File '+(i+1)+(c.any?'':' <small>nichts Neues</small>')+'</h3>'+
    (c.again.length?'<p class="importWarn"><b>Hattest du entfernt:</b> '+escapeHTML(c.again.map(name).join(' · '))+'. Der Import trägt das wieder ein.</p>':'')+
    list(c.marks,'Hard-Mark','Hard-Marks')+list(c.secrets,'Secret','Secrets')+list(c.challenges,'Challenge','Challenges')+list(c.items,'Item','Items')+
    (c.counts.length?'<p>'+escapeHTML(c.counts.join(' · '))+'</p>':'')+
    (c.daily||c.attempts?'<p class="muted">'+[c.daily?'+'+c.daily+' Daily-Einträge':'',c.attempts?'+'+c.attempts+' erfasste Versuche':''].filter(Boolean).join(' · ')+'</p>':'')+
    (c.any&&!(c.marks.length||c.secrets.length||c.challenges.length||c.items.length||c.counts.length||c.daily||c.attempts)?'<p class="muted">Nur ergänzende Angaben, der sichtbare Fortschritt bleibt gleich.</p>':'')+'</section>';
  modal('Import prüfen',changes.map(block).join('')+
    (any?'<p class="muted">Ein älteres Backup kann Entferntes zurückbringen; erkannt wird das nur, soweit es im Protokoll steht. Nach dem Import lassen sich ältere Einträge nur noch der Reihe nach zurücknehmen.</p>'+
      '<div class="actions"><button class="cta" data-action="confirmImport">'+icon('check')+'Fortschritt ergänzen</button><button data-action="close">Abbrechen</button></div>':
      '<p>Dieses Backup enthält nichts Neues.</p><div class="actions"><button data-action="close">Schließen</button></div>'));
}
function confirmImport(){
  if(!pendingImport)return;
  const {text,base}=pendingImport;
  if(base!==lastSaved){previewImport(text);msg('Der Stand hat sich geändert. Bitte erneut prüfen.');return}
  pendingImport=null;$('modal').close();importSave(text);
}
function renderMetrics(summary){
  $('metrics').innerHTML=summary.map(([n,v,m],i)=>'<button class="metric m'+i+'" data-view="'+['marks','challenges','secrets','items'][i]+'">'+sprite(['heart','cup','key','box'][i])+'<span><span class="mini">'+n+'</span><strong>'+v+' <small>/ '+m+'</small></strong>'+meter(v,m)+'</span></button>').join('');
}
// A challenge has one stop: the end boss it names.
function challengeStop(r){
  const goal=r.mode==='Challenge'&&goals[r.key.slice(1)];
  return goal?'<span class="node"><span class="orb">'+sprite(goalSprite[goal]||'cup')+'</span><small>'+escapeHTML(goal)+'</small></span>':'';
}
function runBenefits(r,d){
  const steps=r.goals.map(b=>{
    const checked=d.has(M(r.c,b));
    return '<span class="node'+(checked?' earned':'')+'" title="'+(checked?'Mark bereits vorhanden':'Mark noch offen')+'">'+
      '<span class="orb">'+sprite(bossSprite[b])+(checked?'<i>'+icon('check')+'</i>':'')+'</span><small>'+escapeHTML(bossName(b))+'</small></span>';
  }).join('')||challengeStop(r);
  const gains=r.perks.length?r.perks.slice(0,4):steps?[]:r.missing.length?r.missing.map(bossName):[r.mode];
  return '<div class="payoff">'+
    (steps?'<div class="path-route" role="group" aria-label="Route">'+steps+'</div>':'')+
    (gains.length?'<strong>'+icon('star')+'Run-Ziele</strong><span>'+escapeHTML(gains.join(' · '))+'</span>':'')+'</div>';
}
const BUDGETS=[20,30,45,60];
// How much time the player has right now. It is not saved and changes no progress.
function budgetHTML(){
  return '<div class="budget" role="group" aria-label="Wie viel Zeit hast du?"><span>Minuten</span>'+[0,...BUDGETS].map(m=>'<button data-budget="'+m+'" aria-pressed="'+(budget===m)+'"'+(m?' aria-label="'+m+' Minuten"':'')+'>'+(m||'egal')+'</button>').join('')+
    (budget&&!(plans[0].t&&plans[0].t<=budget)?'<p role="status">'+(plans[0].t?'Nichts passt in '+budget+' Min. Der kürzeste Run dauert ca. '+plans[0].t+' Min.':'Für diese Ziele gibt es keine Zeitschätzung.')+'</p>':'')+'</div>';
}
// An untouched File: nothing checked, counted or played.
const blank=slot=>!slot.done.length&&!Object.values(slot.c).some(Boolean)&&!slot.daily.length&&!(slot.attempts||[]).length;
const SETUP=[['s641','Mom besiegt'],['s34','It Lives! (11× Heart)'],['s57','Polaroid (5× Isaac)'],['s78','Negative (5× Satan)'],['baby1','??? besiegt'],['lamb1','The Lamb besiegt'],
  ['s340','Mega Satan besiegt'],['s407','3× Hush'],['s635','Mother besiegt'],['beast1','The Beast besiegt']];
// First entry for someone who has played a while: only what the planner needs to open the right routes.
function openSetup(){
  const tick=([k,t])=>'<label class="setupItem"><input type="checkbox" data-setup="'+k+'"><span>'+escapeHTML(t)+'</span></label>';
  const chars=list=>list.map(([,name,id])=>tick(['s'+id,name])).join('');
  modal('Stand einrichten · File '+(file+1),'<p class="runHint">Hake an, was auf diesem File schon geschafft ist. Hard-Marks trägst du danach unter „Hard-Marks“ nach.</p>'+
    '<h3>Story</h3><div class="setupGrid">'+SETUP.map(tick).join('')+'</div>'+
    '<h3>Freigeschaltete Charaktere</h3><div class="setupGrid">'+chars(CHARS.slice(1,17))+'</div>'+
    '<details><summary>Tainted Charaktere</summary><div class="setupGrid">'+chars(CHARS.slice(17))+'</div></details>'+
    '<div class="actions setupDone"><button class="cta" data-action="setupApply">Stand übernehmen</button></div>');
}
// Adds only, as one journal entry that can be replayed, so older entries stay removable.
function applySetup(keys){
  catchUp();
  if(!keys.length){msg('Noch nichts angehakt.');return}
  keys.forEach(k=>update(f(),k,true));
  choice=0;$('modal').close();
  save('Stand eingerichtet',{type:'setup',keys,title:'Stand eingerichtet · File '+(file+1)});
  render();
}
function renderNext(d){
  plans=recommend(f(),d,preferredChar||null,preference,false,null,budget);
  if(!plans.length&&preferredChar){preferredChar='';plans=recommend(f(),d,null,preference,false,null,budget)}
  choice=Math.min(choice,Math.max(0,plans.length-1));
  const r=plans[choice],timer=loadTimer(),startable=r?.base&&!timer;
  $('plans').innerHTML=timerHTML(timer)+'<article class="scene"><div class="scene-inner"><div class="eyebrow">'+icon('focus')+(r?'Nächster Run'+(preferredChar?' · '+escapeHTML(charName(preferredChar)):preference!=='auto'&&fitsFocus(r,preference)?' · '+({power:'Power-Unlocks',marks:'Marks',greed:'Greed'})[preference]:''):'File abgeschlossen')+'</div>'+
    (r?'<h2>'+escapeHTML(r.title)+'</h2><div class="route-tags">'+[escapeHTML(r.mode),r.t?icon('time')+'ca. '+r.t+' Min.':'',r.missing.length?icon('marks')+r.missing.length+' offene Mark'+(r.missing.length===1?'':'s'):'',r.inPlan?icon('routes')+'Noch '+r.plan.runs.length+' Run'+(r.plan.runs.length===1?'':'s')+' für diese Figur':''].filter(Boolean).map(s=>'<span>'+s+'</span>').join('')+'</div><p>'+escapeHTML(r.why)+'</p>'+
    '<div class="actions">'+(startable?'<button class="cta" data-action="startRun">'+icon('time')+'Run starten</button>':'')+(sameRun(timer,r)?'':'<button '+(startable||timer?'':'class="cta" ')+'data-action="log">'+icon('plus')+(r.c||r.mode==='Challenge'?'Run eintragen':'Ziel erfassen')+'</button>')+'<button data-action="routes">'+icon('routes')+'Routen & Fokus</button></div>'+budgetHTML()+(blank(f())?'<button class="setupStart" data-action="setup">'+icon('edit')+'Schon länger dabei? Stand einrichten</button>':''):
    '<h2>Dead God · File '+(file+1)+'</h2><p>'+(state.files.every(x=>derived(x).done.has('s637'))?'Infinity% erreicht. Sichere alle drei Files als Backup.':'Wähle oben dein nächstes File.')+'</p><button class="cta" data-action="download">Backup sichern</button>')+'</div></article>'+
    (r?runBenefits(r,d):'');
  renderRail(d);
  renderJournal();
}
const germanDay=day=>day.split('-').reverse().join('.');
const dailyGoal=row=>row.streak>0?'auf Sieg spielen (Serie '+row.have.streak+'/5)':row.wins>0?'auf Sieg spielen (Siege '+row.have.wins+'/7)':'Teilnahme reicht';
function dailyOutlook(){
  const plan=dailyPlan(state.files,dailyDefaultDate());
  if(!plan.next)return '<p class="dailyPlan">Alle Daily-Ziele auf allen Files erfasst.</p>';
  return '<p class="dailyPlan">'+(plan.start===plan.today?'Heute':'Ab '+germanDay(plan.start))+': <b>File '+(plan.next.i+1)+'</b> · '+dailyGoal(plan.next)+
    '<small>Alle Daily-Ziele frühestens am '+germanDay(plan.end)+'</small></p>';
}
function calendarHTML(){
  const plan=dailyPlan(state.files,dailyDefaultDate());
  if(!plan.next)return '<div><strong>Daily-Ziele auf allen Files erfasst</strong></div>';
  const rows=plan.files.map(x=>{
    const open=[x.days>0?x.days+(x.days===1?' Start':' Starts'):'',x.wins>0?x.wins+(x.wins===1?' Sieg':' Siege'):'',x.streak>0?x.streak+' in Folge':''].filter(Boolean).join(' · ');
    return '<li><b>File '+(x.i+1)+'</b><span>'+(x.need?germanDay(x.from)+' – '+germanDay(x.to):'fertig')+'</span>'+(open?'<small>offen: '+open+'</small>':'')+'</li>';
  }).join('');
  const booked=state.files.some(x=>x.daily.some(y=>y[0]===dailyDate&&y[1]!=='online'));
  return '<div><strong>'+(plan.start===plan.today?'Heute':'Ab '+germanDay(plan.start))+': File '+(plan.next.i+1)+' · '+dailyGoal(plan.next)+'</strong>'+
    (!booked&&plan.next.i!==file?'<p class="importWarn">Eintragen bucht auf File '+(file+1)+'. Vorgesehen ist File '+(plan.next.i+1)+'.</p>':'')+
    '<ul class="calendar">'+rows+'</ul><p class="muted">'+plan.total+' Tage, wenn du jeden Tag antrittst und die nötigen Siege holst. Ausgelassene Tage und eine gerissene Serie verschieben die Termine. Win Online Daily (#640) ist nicht eingerechnet. Das Datum folgt der deutschen Zeit; wann das Spiel wechselt, ist nicht belegt.</p></div>';
}
const hours=min=>min<=0?'0 h':min<60?'unter 1 h':'ca. '+Math.round(min/60)+' h';
function renderRemaining(){
  const all=state.files.map((x,i)=>timeLeft(i));
  $('remaining').innerHTML='<div class="sidehead">'+icon('next')+'<h3>Restzeit</h3><button data-action="remaining">Details</button></div>'+
    '<p>File '+(file+1)+': <b>'+hours(all[file].total)+'</b><small>Alle drei Files: '+hours(all.reduce((n,x)=>n+x.total,0))+'</small></p>';
}
function remainingHTML(){
  const all=state.files.map((x,i)=>timeLeft(i)),plan=dailyPlan(state.files,dailyDefaultDate());
  const block=(x,i)=>'<li><b>File '+(i+1)+'</b><span>'+hours(x.total)+'</span><small>'+[
    x.runs?'Marks '+hours(x.marks)+' in etwa '+x.runs+' Runs':'',
    x.openChallenges?x.openChallenges+' Challenges '+hours(x.challenges):'',
    x.wins||x.starts?'Dailies '+hours(x.daily):'',
    x.items?x.items+' Items offen (ohne Zeit)':''].filter(Boolean).join(' · ')+'</small></li>';
  return '<ul class="calendar">'+all.map(block).join('')+'</ul><p><b>Zusammen '+hours(all.reduce((n,x)=>n+x.total,0))+'</b>'+
    (plan.end?' · Dailies frühestens am '+germanDay(plan.end)+' fertig':'')+'</p>'+
    '<p class="muted">Grobe Schätzung aus den Zeiten und Erfolgschancen des Planers, Tode zählen als Wiederholung. Deine erfassten Versuche und Zeiten verschieben sie. Collection, Spenden, Transformationen und andere Nebenziele sind nicht eingerechnet. Vieles davon läuft in den Runs mit, der Rest kommt obendrauf.</p>';
}
function renderRail(d){
  renderRemaining();
  const c=links.counts(f(),d);
  const dailyOwner=state.files.findIndex(x=>x.daily.some(y=>y[0]===dailyDate&&y[1]!=='online'));
  const all=[325,336,354].every(n=>d.has(S(n)));
  const dailyStatus=all?'Komplett':dailyOwner<0?'Offen':'File '+(dailyOwner+1)+' erfasst';
  $('today').innerHTML='<div class="sidehead">'+icon('daily')+'<h3>Daily Run</h3><span class="flag '+(all||dailyOwner>=0?'good':'')+'">'+dailyStatus+'</span></div>'+
    '<div class="dailyStats">'+[['Serie',f().streakNow||0,5,'Cracked Crown','streak'],['Siege',c.wins||0,7,'Broken Modem','wins'],['Starts',c.days||0,31,'Horf!','days']].map(([n,v,m,tip,k])=>'<div title="'+tip+'"><b>'+(k==='streak'&&d.has('s336')?'✓':v)+'<small> / '+m+'</small></b><span>'+n+'</span></div>').join('')+'</div>'+
    '<button data-action="daily">'+(dailyOwner>=0||all?'Daily-Protokoll':'Daily eintragen')+'</button>'+dailyOutlook();
  const counters=[['heart','Heart',11],['isaac','Isaac',5],['satan','Satan',5],['hush','Hush',3],['shop','Shop',999],['greed','Greed',1000]];
  $('counts').innerHTML='<div class="sidehead">'+icon('knobs')+'<h3>Zähler</h3><button data-action="counter" aria-label="Alle Zähler bearbeiten" title="Alle Zähler bearbeiten">'+icon('edit')+'</button></div>'+
    counters.map(([k,n,m])=>'<div class="count"><span>'+n+'</span>'+meter(c[k]||0,m)+'<small>'+(c[k]||0)+' / '+m+'</small><button aria-label="'+n+' um eins erhöhen" data-bump="'+k+'" '+((c[k]||0)>=m?'disabled':'')+'>'+icon('plus')+'</button></div>').join('');
  let notes=[[79,'Azazel','3 Devil Deals im selben Run kaufen.'],[80,'Lazarus','4 Soul oder Black Hearts gleichzeitig halten.'],[2,'Cain','55 Coins halten, dann erst ausgeben.'],[147,'Blood Bag','30 Einsätze der Blood Donation Machine für #37.'],[65,'Guppy','Transformation für #8 mitnehmen.'],[582,'Member Card','40 Coins in einem Shop ausgeben.'],[408,'Forgotten Lullaby','Nach der Siren den Schädel sprengen.'],[377,'Haemolacria','Blood Clot insgesamt zehnmal aufnehmen.'],[324,'Sin Collector','Fehlende Gegner im Bestiary prüfen.']];
  if(d.has('s149'))notes.unshift([82,'The Lost','Mit Missing Poster im Sacrifice Room sterben.']);
  if(d.has('s155'))notes.unshift([58,'Dad’s Key','Beide Key Pieces in einem Run für #19 holen.']);
  if(d.has('s635'))notes.unshift([415,'Red Key','In Home beim ersten Besuch Mom’s Chest öffnen.']);
  const picks=notes.filter(([id])=>!d.has(S(id))&&(id!==408||d.has('s407'))).slice(0,3);
  $('sidequests').hidden=!picks.length;
  $('sidequests').innerHTML='<div class="sidehead">'+icon('star')+'<h3>Nebenbei</h3></div>'+picks.map(([id,n,w])=>'<label class="note"><input type="checkbox" data-key="s'+id+'"><span><strong>'+n+'</strong><small>'+w+'</small></span></label>').join('');
}
function modal(title,content){
  $('modalTitle').textContent=title;
  $('modalBox').innerHTML=content;
  if(!$('modal').open){
    // iOS moves the page behind a dialog to make room for the keyboard: put it back on closing.
    const y=window.scrollY;
    $('modal').addEventListener('close',()=>window.scrollTo({top:y,behavior:'instant'}),{once:true});
    $('modal').showModal();
    // Safari rings the first button it focuses itself, so start on the heading.
    $('modalTitle').focus?.({preventScroll:true});
  }
  $('modal').scrollTop=0;
}
function charOptions(active,auto=false){
  const done=derived(f()).done;
  return (auto?'<option value="">Alle Charaktere</option>':'')+CHARS.map(([k,n,id])=>'<option value="'+k+'" '+(active===k?'selected':'')+(auto&&id&&!done.has(S(id))?' disabled':'')+'>'+escapeHTML(n)+' · '+doneCount(done,BOSSES.map(([b])=>M(k,b)))+'/12'+(id&&!done.has(S(id))?' · gesperrt':'')+'</option>').join('');
}
function planHTML(r){
  if(!r.plan)return '';
  const {runs,locked}=r.plan,min=runs.reduce((n,x)=>n+x.t,0);
  return '<h3>Restplan '+escapeHTML(charName(r.c))+' · '+runs.length+' Run'+(runs.length===1?'':'s')+' · ca. '+min+' Min.</h3>'+
    '<ol class="charPlan">'+runs.map(x=>'<li>'+escapeHTML(x.goals.map(bossName).join(' → '))+' <small>~ '+x.t+' Min.</small></li>').join('')+'</ol>'+
    (locked.length?'<p class="muted">Noch nicht erreichbar · '+escapeHTML(locked.map(bossName).join(' · '))+'</p>':'');
}
function routes(){
  const r=plans[choice];if(!r)return;
  modal('Routen & Fokus','<label class="pickchar">Charakter<select id="pickchar">'+charOptions(preferredChar,true)+'</select></label><div class="modes">'+[['auto','Automatisch'],['power','Power-Unlocks'],['marks','Hard-Marks'],['greed','Greed']].map(([k,t])=>'<button data-pref="'+k+'" aria-pressed="'+(preference===k)+'">'+t+'</button>').join('')+'</div>'+
    '<p class="muted">Fokus bevorzugt passende Runs, sofern verfügbar. Zeiten und Reihenfolge sind Schätzungen nach offenen Zielen, Risiko und Aufwand. Deine eingetragenen Versuche und Zeiten fließen ein.</p>'+
    '<div class="path">'+escapeHTML(r.goals.map(bossName).join(' → ')||r.title)+'</div>'+
    (r.own?'<p class="muted">Deine Versuche auf dieser Route · '+r.own.ok+' von '+r.own.n+' geschafft'+(r.own.min?' · im Schnitt '+r.own.min+' Min.':'')+'</p>':'')+(r.rationale?'<p><b>Warum jetzt?</b> '+escapeHTML(r.rationale)+'</p>':'')+'<p>'+escapeHTML(r.why)+'</p><p>'+escapeHTML(r.extra||'')+'</p>'+
    (r.perks.length?'<p class="gain">'+escapeHTML(r.perks.join(' · '))+'</p>':'')+
    (r.missing.length?'<p class="muted">Offene Marks · '+escapeHTML(r.missing.map(bossName).join(' · '))+'</p>':'')+
    '<div class="actions"><button class="cta" data-action="log">'+(r.c||r.mode==='Challenge'?'Run eintragen':'Ziel erfassen')+'</button><button data-action="custom">Anderen Run eintragen</button></div>'+
    planHTML(r)+
    (plans.length>1?'<h3>Alternativen</h3>':'')+plans.map((p,i)=>i===choice?'':'<button class="alt" data-pick="'+i+'"><span><b>'+escapeHTML(p.title)+'</b><small>'+escapeHTML(p.perks.slice(0,3).join(' · ')||p.mode)+'</small></span><span>'+(p.t?'~ '+p.t+' Min.':'Wählen')+'</span></button>').join(''));
}
// Only suggested routes have a clock: nothing else learns from a duration.
const elapsedMinutes=timer=>Math.max(0,Math.round((Date.now()-timer.at)/60000));
const sameRun=(timer,r)=>Boolean(timer&&r.base&&timer.file===file&&timer.run.c===r.c&&routeKey(timer.run.goals)===routeKey(r.goals));
function timerHTML(timer){
  return timer?'<div class="running"><div><b>Läuft: '+escapeHTML(timer.run.title)+'</b><small>File '+(timer.file+1)+' · seit <span id="runClock">'+elapsedMinutes(timer)+'</span> Min.</small></div>'+
    '<button class="cta" data-action="finishRun">Run eintragen</button><button data-action="dropRun">Verwerfen</button></div>':'';
}
function startRun(){
  const r=plans[choice];if(!r?.base||loadTimer())return;
  setTimer({at:Date.now(),file,run:{c:r.c,mode:r.mode,goals:r.goals,base:r.base,title:r.title}});render();
}
function finishRun(){
  const timer=loadTimer();if(!timer){render();return}
  if(timer.file!==file){file=timer.file;preferredChar='';preference='auto';choice=0;page=0}
  render();logRun(timer.run);
}
setTimeout(function tick(){
  const clock=$('runClock'),timer=loadTimer();if(clock&&timer)clock.textContent=elapsedMinutes(timer);
  setTimeout(tick,30000);
},30000);
// The editor holds one temporary selection. Only the save action writes the slot.
let runDraft;
function checkedValues(attr){
  return [...document.querySelectorAll('[data-'+attr+']:checked')].map(e=>e.dataset[attr]);
}
function foldRun(title,html,open=false){
  return html?'<details class="runFold" '+(open?'open':'')+'><summary>'+title+'<span></span></summary><div class="ticks">'+html+'</div></details>':'';
}
function afterRun(slot,d){
  const next=recommend(slot,d,preferredChar||null,preference,false,null,budget)[0]||
    (preferredChar&&recommend(slot,d,null,preference,false,null,budget)[0]);
  const reward=next&&(next.mode==='Challenge'||next.power||next.mode==='Greed'&&next.c==='azazel'&&!d.has('s199'))?next.perks[0]:'';
  const title=next?next.title+(reward?' · '+reward:''):'Dead God · File '+(file+1);
  return '<div class="afterRun">'+icon('routes')+'<span><small>Danach</small> '+escapeHTML(title)+'</span></div>';
}
function logRun(custom=null,continuing=false){
  const r=custom||plans[choice];if(!r)return;
  logging=r;
  const d=derived(f()).done;
  if(!r.c){
    if(['s325','s336','s354','s640'].includes(r.key))return openDaily();
    if(r.view){$('modal').close();setView(r.view);search='#'+r.key.slice(1);$('filterText').value=search;render();return}
    const limit=LIMITS[r.key.slice(1)];
    if(limit)return openCounters();
    const projected=structuredClone(f());
    update(projected,r.key,true);
    modal('Bestätigen · File '+(file+1),'<h3>'+escapeHTML(r.title)+'</h3><p>'+escapeHTML(r.why)+'</p><p>'+escapeHTML(r.extra||'')+'</p><p class="gain">'+escapeHTML(r.perks.join(' · '))+'</p>'+
      '<div class="nextPreview">'+afterRun(projected,derived(projected).done)+'</div><div class="actions"><button class="cta" data-confirm="'+r.key+'">'+icon('check')+'Als erledigt bestätigen</button><button data-action="custom">Anderen Run eintragen</button></div>');
    return;
  }
  if(!continuing)runDraft={items:new Map(),itemMarks:new Set(),amounts:{},extra:[],bosses:null,wide:!r.goals.length,failed:false,minutes:'',timed:0,clock:''};
  const timer=continuing?null:loadTimer();
  if(sameRun(timer,r)){
    const min=elapsedMinutes(timer),plausible=min>=3&&min<=180;
    runDraft.timed=timer.at;
    if(plausible)runDraft.minutes=String(min);
    runDraft.clock=plausible?'Von der Uhr. Nach Pausen bitte anpassen.':'Die Uhr zeigt '+min+' Min. Das habe ich nicht übernommen.';
  }
  const greed=r.mode.startsWith('Greed'),machine=greed?'greed':'shop';
  const first=!d.has(S(641))&&r.goals.length===1&&r.goals.includes('mom');
  const possible=greed?[r.mode==='Greed'?'ultra':'greed']:[...(!d.has('s641')?['mom']:[]),'boss_rush','moms_heart','hush','isaac','blue_baby','satan','lamb','mega_satan','delirium','mother','beast'];
  const selected=runDraft.bosses||r.goals;
  const main=r.goals.length&&!runDraft.wide?r.goals:possible;
  const others=possible.filter(b=>!main.includes(b));
  const check=(v,t,attr,on,earned=false,picture='')=>'<label class="tick"><input type="checkbox" '+attr+'="'+v+'" '+(on?'checked':'')+'><span>'+escapeHTML(t)+(earned?'<small>Mark vorhanden</small>':'')+'</span>'+picture+'</label>';
  const boss=b=>check(b,bossName(b),'data-boss',selected.includes(b),d.has(M(r.c,b)),sprite(bossSprite[b]));
  const extra=greed?[2]:[79,80,2,1,42,67,65,58];
  const closet=closetID(r.c);
  if(r.c==='lazarus'&&!greed)extra.unshift(404);
  if(!greed&&!first&&d.has('s635'))extra.unshift(...(closet?[closet,415]:[415]));
  const available=extra.filter(n=>!d.has(S(n)));
  const featured=available.filter(n=>n===404&&r.goals.includes('moms_heart')||r.goals.includes('beast')&&[closet,415].includes(n)||n===79&&first||greed);
  const optional=available.filter(n=>!featured.includes(n));
  const unlock=n=>check(n,n===404?'Bethany · ohne Tod':n===79?'Azazel · 3 Devil Deals':n===415?'Red Key':n>=474?CHARS[n-474+17][1]:label.get(S(n)),'data-extra',runDraft.extra.includes(n));
  const amount=runDraft.amounts[machine]??(f().c[machine]||0);
  modal('Run eintragen · File '+(file+1),'<div class="actions runSelect"><select id="logchar" aria-label="Gespielter Charakter">'+charOptions(r.c)+'</select><select id="logmode" aria-label="Gespielter Modus">'+['Hard','Greed','Greedier'].map(m=>'<option '+(r.mode===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'+
    (r.base?'<div class="modes result">'+[['ok','Geschafft'],['fail','Gestorben / abgebrochen']].map(([k,t])=>'<button data-result="'+k+'" aria-pressed="'+((k==='fail')===runDraft.failed)+'">'+t+'</button>').join('')+'</div>':'')+
    '<p class="runHint">'+(runDraft.failed?'Hak an, was du vor dem Ende besiegt hast.':(selected.length?'Nur besiegte Bosse angehakt lassen.':'Markiere die besiegten Bosse.')+(greed?'':' Wiederholte Kills erhöhen die Zähler.'))+'</p>'+
    '<div class="ticks">'+main.map(boss).join('')+'</div>'+
    (featured.length?'<div class="ticks featured">'+featured.map(unlock).join('')+'</div>':'')+
    foldRun('Weitere Bosse',others.map(boss).join(''),others.some(b=>selected.includes(b)))+
    foldRun('Weitere Freischaltungen',optional.map(unlock).join(''),optional.some(n=>runDraft.extra.includes(n)))+
    '<details class="runFold" id="runCollection" '+(runDraft.items.size?'open':'')+'><summary>'+icon('items')+'Aufgenommene Items<span id="itemCount"></span></summary>'+
    '<div id="picked"></div><div id="pickedMarks"></div><input id="findItem" type="search" autocomplete="off" placeholder="Itemname oder ID" aria-label="Aufgenommenes Item suchen"><div id="matches"></div></details>'+
    '<label class="donation">'+(greed?'Greed Machine':'Shop Machine')+' · neuer Gesamtstand <input type="number" inputmode="numeric" min="0" max="'+(greed?1000:999)+'" id="amount" value="'+escapeHTML(amount)+'"></label>'+
    (r.base?'<label class="donation">Dauer in Min. · optional <input type="number" inputmode="numeric" min="1" max="600" id="minutes" value="'+escapeHTML(runDraft.minutes)+'"></label>'+(runDraft.clock?'<p class="muted">'+escapeHTML(runDraft.clock)+'</p>':''):'')+
    '<div id="impact" aria-live="polite"></div><button class="cta" id="submitRun" data-action="apply">'+icon('check')+(runDraft.failed?'Fehlversuch speichern':'Run speichern')+'</button>');
  showPicked();previewRun();
}
function showPicked(){
  $('itemCount').textContent=runDraft.items.size?' · '+runDraft.items.size:'';
  const d=derived(f()).done;
  $('pickedMarks').innerHTML=[...runDraft.items].map(([id,name])=>{
    const m=itemMarks.get('i'+id);
    if(!m||d.has(m))return '';
    return '<label class="tick"><input type="checkbox" data-item-mark="'+m+'" '+(runDraft.itemMarks.has(m)?'checked':'')+'><span>'+escapeHTML(name)+' · Hard-Mark mitnehmen<small>'+escapeHTML(dependency(m))+' · nur bei bestätigtem Kill</small></span></label>';
  }).join('');
  $('picked').innerHTML=[...runDraft.items].map(([id,name])=>'<button data-unpick="'+id+'" aria-label="'+escapeHTML(name)+' entfernen">'+escapeHTML(name)+icon('close')+'</button>').join('');
}
function matchItems(query){
  const clean=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const q=clean(query);
  if(!q)return [];
  const number=query.trim().match(/^(?:#|id\s*)?(\d+)$/i);
  if(number)return CATALOG.items.filter(([id])=>+id===+number[1]);
  return CATALOG.items.filter(([,name])=>clean(name).includes(q))
    .sort((a,b)=>clean(a[1]).indexOf(q)-clean(b[1]).indexOf(q)||a[1].length-b[1].length).slice(0,5);
}
function showMatches(){
  const q=$('findItem').value.trim();
  if(!q){$('matches').innerHTML='';return}
  $('matches').innerHTML=matchItems(q).map(([id,name])=>{
    const added=runDraft.items.has(String(id))||f().done.includes('i'+id);
    return '<button data-pickitem="'+id+'" '+(added?'disabled':'')+'><small>#'+id+'</small>'+escapeHTML(name)+(added?'<small>Erfasst</small>':icon('plus'))+'</button>';
  }).join('')||'<small class="muted">Kein Item gefunden.</small>';
}
function editPicked(id,add){
  const item=CATALOG.items.find(([n])=>String(n)===id);
  if(!item||f().done.includes('i'+id))return;
  if(add)runDraft.items.set(id,item[1]);else{
    runDraft.items.delete(id);runDraft.itemMarks.delete(itemMarks.get('i'+id));
  }
  if(add)$('findItem').value='';
  showPicked();showMatches();previewRun();$('findItem').focus();
}
// What the run dialog currently says. The amount counts only when the total was changed.
function readRun(){
  const r=logging,amount=$('amount'),k=r.mode.startsWith('Greed')?'greed':'shop';
  const goals=[...new Set(checkedValues('boss'))];
  return {c:r.c,mode:r.mode,goals,extra:checkedValues('extra').map(Number),
    items:[...runDraft.items.keys()],marks:[...runDraft.itemMarks],amount:+amount.value!==(f().c[k]||0)?+amount.value:null,
    attempt:readAttempt(goals)};
}
// Only runs started from a suggested route tell how that route went. A death counts even without a kill.
function readAttempt(done){
  const r=logging;
  if(!r.base||!runDraft.failed&&!done.length)return null;
  const min=+$('minutes').value||null,last=Math.max(0,...(f().attempts||[]).map(a=>a.at));
  return {at:Math.max(Date.now(),last+1),c:r.c,goals:r.goals,ok:r.goals.every(b=>done.includes(b)),min,
    t:r.base.t,p:r.base.p*charRisk(r.c,derived(f()).done)};
}
function applyRun(slot,run){
  const {c,goals}=run,totals=links.counts(slot);
  if(goals.length&&charID(c)&&!derived(slot).done.has(S(charID(c))))update(slot,S(charID(c)),true);
  for(const b of goals){
    if(b==='mom')update(slot,'s641',true);
    else if(b==='ultra'){
      if(c==='azazel')update(slot,'s199',true);
      for(const [id,,why,type,ch,boss] of CATALOG.secrets)if(type==='character_completion'&&ch===c&&boss==='greed'&&!/Greedier/i.test(why)&&/Ultra Greed\b/i.test(why))update(slot,S(id),true);
    }else{
      update(slot,M(c,b),true);
      const k=b==='moms_heart'?'heart':b;
      if(['heart','isaac','satan','hush'].includes(k))slot.c[k]=Math.min(COUNTERS.find(([id])=>id===k)[2],(totals[k]||0)+1);
    }
  }
  for(const n of run.extra)update(slot,S(n),true);
  for(const id of run.items)update(slot,'i'+id,true);
  for(const m of run.marks)update(slot,m,true);
  if(run.amount!==null)slot.c[run.mode.startsWith('Greed')?'greed':'shop']=run.amount;
  if(run.attempt)slot.attempts=[...(slot.attempts||[]),run.attempt];
  return slot;
}
function outcome(run=readRun()){
  const {goals}=run;
  if(run.extra.includes(404)&&!goals.includes('moms_heart'))return 'Bethany erfordert den Heart-Kill auf Hard ohne Tod.';
  const separate=[['isaac','satan'],['blue_baby','lamb'],['isaac','lamb'],['satan','blue_baby']];
  // Repentance+ opens a Void portal after Mother, so Delirium may follow her. Beast ends the run.
  const only=(end,...after)=>goals.includes(end)&&goals.some(x=>!['mom','boss_rush',end,...after].includes(x));
  if(separate.some(pair=>pair.every(x=>goals.includes(x)))||only('mother','delirium')||only('beast'))return 'Das sind verschiedene Endrouten. Sonderfälle wie R Key bitte als zwei Abschnitte eintragen.';
  const amount=$('amount');
  if(!amount.checkValidity()||amount.value==='')return 'Trage einen gültigen Gesamtstand ein.';
  const minutes=logging.base?$('minutes').value:'';
  if(minutes!==''&&!(Number.isInteger(+minutes)&&+minutes>=1&&+minutes<=600))return 'Dauer in ganzen Minuten von 1 bis 600, oder leer lassen.';
  return applyRun(structuredClone(f()),run);
}
function runTitle(run){
  const bosses=run.goals.map(b=>bossName(b)).join(', ');
  return charName(run.c)+' · '+run.mode+(run.attempt&&!run.attempt.ok?' · nicht geschafft':'')+(bosses?' · '+bosses:'');
}
function saveRun(){
  // Read the dialog once: the journal must hold exactly the attempt that is applied.
  const run=readRun(),out=outcome(run);
  if(typeof out==='string')return;
  const title=runTitle(run),timed=runDraft.timed,was=derived(f());
  state.files[file]=out;selectCharacter(run.c);choice=0;$('modal').close();
  save(charName(run.c)+' · '+run.mode+(run.attempt&&!run.attempt.ok?' · Versuch':'')+' auf File '+(file+1)+' erfasst',{type:'run',run,title});
  // The clock of this run is used up, also if writing failed: the run is entered and must not be entered twice.
  if(timed&&loadTimer()?.at===timed)setTimer(null);
  render();
  const now=derived(f()),added=kind=>[...now.done].filter(k=>kind.test(k)&&!was.done.has(k)).length;
  fx.reward(now.marks-was.marks,added(/^s\d+$/),added(/^i\d+$/));
}
// Journal of the active File, newest first.
function journalEntries(){
  return historySteps.filter(e=>!e.void&&e.op.type!=='remove'&&e.op.title&&(e.file===file||e.snapshot)).reverse();
}
function deltaText(d={}){
  const added=p=>(d.add||[]).filter(x=>x.startsWith(p)).length,removed=(d.del||[]).filter(([,x])=>x.startsWith('m:')).length;
  const parts=[[added('m:'),'Mark'],[added('i'),'Item']].filter(([n])=>n).map(([n,name])=>'+'+n+' '+name+(n===1?'':'s'));
  if(removed)parts.push('−'+removed+' Mark'+(removed===1?'':'s'));
  // Steps stay true after an older entry is removed. Only the typed totals are shown as totals.
  for(const [k,[old,now]] of Object.entries(d.c||{})){
    const step=(now||0)-(old||0);if(!step)continue;
    parts.push(COUNTERS.find(([id])=>id===k)[1].split(' / ')[0]+' '+(['greed','shop','blood'].includes(k)?'auf '+now:(step>0?'+':'−')+Math.abs(step)));
  }
  return parts.join(' · ');
}
function journalRow(e){
  const when=new Date(e.at).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const open=replayWindow(e)!==null;
  return '<li><span><b>'+escapeHTML(e.op.title)+'</b><small>'+escapeHTML([when,e.op.run?.attempt?.min?e.op.run.attempt.min+' Min.':'',deltaText(e.delta)].filter(Boolean).join(' · '))+'</small></span>'+
    (open?'<button data-remove="'+e.id+'" aria-label="'+escapeHTML(e.op.title)+' zurücknehmen">Zurücknehmen</button>':'')+'</li>';
}
function renderJournal(){
  const all=journalEntries();
  $('journal').hidden=!all.length;
  $('journal').innerHTML='<div class="sidehead">'+icon('undo')+'<h3>Protokoll</h3>'+(all.length>2?'<button data-action="journal">Alle '+all.length+'</button>':'')+'</div><ul class="journal">'+all.slice(0,2).map(journalRow).join('')+'</ul>';
}
function openJournal(){
  modal('Protokoll · File '+(file+1),'<ul class="journal">'+journalEntries().map(journalRow).join('')+'</ul><p class="muted">Einträge vor einem Import gehen nur über Rückgängig der Reihe nach zurück.</p>');
}
// Shows what would change before anything is written.
function previewRemoval(id){
  const entry=historySteps.find(e=>e.id===id),after=withoutEntry(id);
  if(!entry||!after)return;
  const a=derived(state.files[entry.file]),b=derived(after);
  const lost=[...a.done].filter(k=>!b.done.has(k));
  const names=[...lost.filter(k=>k.startsWith('m:')).map(dependency),...lost.filter(k=>/^[si]\d+$/.test(k)).map(k=>k[0]==='i'?CATALOG.items.find(([n])=>'i'+n===k)?.[1]:label.get(k))];
  const from=links.counts(state.files[entry.file],a.done),to=links.counts(after,b.done);
  const counts=COUNTERS.filter(([k])=>(from[k]||0)!==(to[k]||0)).map(([k,name])=>name.split(' / ')[0]+' '+(from[k]||0)+' → '+(to[k]||0));
  const stats=(state.files[entry.file].attempts||[]).length-(after.attempts||[]).length;
  modal('Zurücknehmen · File '+(entry.file+1),'<h3>'+escapeHTML(entry.op.title)+'</h3>'+
    (names.length?'<p><b>Entfällt</b> · '+escapeHTML(names.join(' · '))+'</p>':'')+
    (counts.length?'<p><b>Zähler</b> · '+escapeHTML(counts.join(' · '))+'</p>':'')+
    (stats?'<p>Der Versuch fällt aus deiner Statistik.</p>':'')+
    (names.length||counts.length||stats?'':'<p class="muted">Am Spielstand ändert sich nichts, weil andere Einträge dasselbe belegen.</p>')+
    '<div class="actions"><button class="cta" data-removeok="'+id+'">'+icon('check')+'Eintrag zurücknehmen</button><button data-action="close">Abbrechen</button></div>');
}
function previewRun(){
  const after=outcome(),invalid=typeof after==='string';
  document.querySelectorAll('.runFold .ticks').forEach(section=>{
    const count=section.querySelectorAll(':checked').length;
    section.previousElementSibling.querySelector('span').textContent=count?' · '+count:'';
  });
  $('submitRun').disabled=invalid||JSON.stringify(after)===JSON.stringify(f());
  $('impact').classList.toggle('invalid',invalid);
  if(invalid){$('impact').textContent=after;return}
  if($('submitRun').disabled){$('impact').innerHTML='<span class="muted">Noch kein neuer Eintrag.</span>';return}
  const a=derived(f()),b=derived(after);
  const names=CATALOG.secrets.filter(([n])=>!a.done.has(S(n))&&b.done.has(S(n))).map(x=>x[1]);
  const gains=[[b.marks-a.marks,'Hard-Mark'],[names.length,'Secret'],[runDraft.items.size,'Item']].filter(([n])=>n)
    .map(([n,name])=>'+'+n+' '+name+(n===1?'':'s'));
  const beforeCounts=links.counts(f(),a.done),afterCounts=links.counts(after,b.done);
  const counts=COUNTERS.filter(([k])=>(beforeCounts[k]||0)!==(afterCounts[k]||0))
    .map(([k,name,max])=>name.split(' / ')[0]+' '+(f().c[k]||0)+' → '+after.c[k]+'/'+max);
  const unlocks=names.length>4?'<details><summary>'+escapeHTML(names.slice(0,3).join(' · '))+' +'+(names.length-3)+'</summary>'+escapeHTML(names.slice(3).join(' · '))+'</details>':escapeHTML(names.join(' · '));
  $('impact').innerHTML=(gains.length?'<b>'+gains.join(' · ')+'</b>':'')+
    (names.length?'<div class="gains">'+unlocks+'</div>':'')+(counts.length?'<div class="gains">'+escapeHTML(counts.join(' · '))+'</div>':'')+afterRun(after,b.done);
}
function openDaily(){modal('Daily Run · File '+(file+1),dailyHTML())}
function openCounters(){renderCounters();modal('Zähler · File '+(file+1),'<p class="muted">Gesamtstände eintragen. Jede unterschiedliche Hard-Mark zählt mindestens einmal. Wiederholte Kills erfasst du über Runs oder den Gesamtstand.</p>'+$('counters').innerHTML.replaceAll('data-counter','data-editcount')+'<button class="cta" data-action="saveCounts">Zähler speichern</button>')}
function renderMatrix(d){
  const start=taintedGrid?17:0;
  $('matrix').innerHTML='<div class="sidehead"><h3>Alle Hard-Marks</h3><button data-grid="0" aria-pressed="'+(!taintedGrid)+'">Normal</button><button data-grid="1" aria-pressed="'+taintedGrid+'">Tainted</button></div><div class="scroll"><table><thead><tr><th>Charakter</th>'+BOSSES.map(([,n])=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>'+
    CHARS.slice(start,start+17).map(([c,n,id])=>'<tr class="'+(c===character?'selected':'')+'"><th><button data-char="'+c+'">'+escapeHTML(n.replace('Tainted ',''))+(id&&!d.has(S(id))?' '+icon('secrets'):'')+'</button></th>'+BOSSES.map(([b,name])=>'<td><input data-key="'+M(c,b)+'" aria-label="'+escapeHTML(n+' · '+name)+'" type="checkbox" '+(d.has(M(c,b))?'checked':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function selectCharacter(c){
  character=c;taintedGrid=charID(c)>=474;
}
// A first kill has no unique character. Never silently assign it to Isaac.
const firstBoss={baby1:'blue_baby',lamb1:'lamb',s348:'lamb',beast1:'beast',s340:'mega_satan',s405:'mother',s635:'mother',s320:'hush',s338:'delirium',s3:'satan',s81:'moms_heart'};
function askCharacter(key){
  const boss=firstBoss[key];
  if(!boss)return false;
  modal(bossName(boss)+' · File '+(file+1),'<p>Mit wem hast du den Boss auf Hard besiegt?</p>'+
    '<select id="killChar" aria-label="Charakter für die Hard-Mark">'+charOptions(character)+'</select>'+
    '<div class="actions"><button class="cta" data-kill="'+boss+'">Mit Hard-Mark speichern</button>'+
    '<button data-confirm="'+key+'">Nur Fortschritt</button></div>');
  return true;
}
function control(btn){
  const ds=btn.dataset,dialog=$('modal');
  if(ds.file!==undefined){preferredChar='';character='isaac';taintedGrid=false;msg('')}
  if(btn.id==='undo'||ds.action==='undo'){choice=0;undo()}
  else if(ds.pickitem||ds.unpick)editPicked(ds.pickitem||ds.unpick,!!ds.pickitem)
  else if(ds.budget!==undefined){budget=+ds.budget;choice=0;render()}
  else if(ds.pref){preference=ds.pref;if(preference==='auto')preferredChar='';choice=0;render();routes()}
  else if(ds.pick){choice=+ds.pick;render();routes()}
  else if(ds.grid){taintedGrid=ds.grid==='1';render()}
  else if(ds.char){character=ds.char;render();$('tables').scrollIntoView({block:'start'})}
  else if(ds.kill){const c=$('killChar').value;dialog.close();toggle(M(c,ds.kill),true)}
  else if(ds.confirm){dialog.close();toggle(ds.confirm,true)}
  else if(ds.result){
    const failed=ds.result==='fail',greed=logging.mode.startsWith('Greed');
    if(failed===runDraft.failed)return true;
    runDraft.failed=failed;runDraft.bosses=failed?[]:logging.goals;
    runDraft.extra=checkedValues('extra').map(Number);runDraft.amounts[greed?'greed':'shop']=$('amount').value;runDraft.minutes=$('minutes').value;
    logRun(logging,true);
  }
  else if(ds.remove)previewRemoval(+ds.remove);
  else if(ds.removeok){choice=0;dialog.close();removeEntry(+ds.removeok);render()}
  else if(ds.bump){const k=ds.bump;setCounter(k,(links.counts(f())[k]||0)+1);choice=0;save('Änderung gespeichert',{type:'bump',k,title:COUNTERS.find(([id])=>id===k)[1]+' +1'});render()}
  else switch(ds.action){
    case 'custom':logRun({c:preferredChar||character||'isaac',mode:'Hard',goals:[]});break;
    case 'apply':saveRun();break;
    case 'setup':openSetup();break;
    case 'setupApply':applySetup(checkedValues('setup'));break;
    case 'journal':openJournal();break;
    case 'counter':openCounters();break;
    case 'saveCounts':{
      const inputs=[...document.querySelectorAll('[data-editcount]')];
      const invalid=inputs.find(el=>el.value===''||!el.checkValidity());
      if(invalid){invalid.required=true;invalid.reportValidity();break}
      const totals=links.counts(f());
      const values=inputs.filter(el=>+el.value!==(totals[el.dataset.editcount]||0)).map(el=>[el.dataset.editcount,+el.value]);
      values.forEach(([k,v])=>setCounter(k,v));
      const title='Zähler · '+values.map(([k,v])=>COUNTERS.find(([id])=>id===k)[1].split(' / ')[0]+' '+v).join(', ');
      choice=0;dialog.close();save('Zähler aktualisiert',{type:'count',values,title});render();break
    }
    case 'startRun':startRun();break;
    case 'finishRun':finishRun();break;
    case 'dropRun':setTimer(null);render();break;
    case 'daily':openDaily();break;
    case 'remaining':modal('Restzeit',remainingHTML());break;
    case 'close':dialog.close();break;
    case 'log':logRun();break;
    case 'routes':routes();break;
    case 'download':downloadSave(JSON.stringify(state),'Backup');noteBackup('heruntergeladen');break;
    case 'confirmImport':confirmImport();break;
    case 'oldCopy':downloadSave(localStorage.getItem(key+'-before-clean'),'Vor-Korrektur');break;
    case 'filters':$('filterOptions').hidden=!$('filterOptions').hidden;btn.setAttribute('aria-expanded',!$('filterOptions').hidden);break;
    default:return false;
  }
  return true;
}
document.addEventListener('change',e=>{
  const itemMark=e.target.dataset.itemMark;
  if(itemMark){
    if(e.target.checked)runDraft.itemMarks.add(itemMark);else runDraft.itemMarks.delete(itemMark);
    return previewRun();
  }
  if(e.target.id==='pickchar'){
    const next=e.target.value;
    if(next&&!recommend(f(),derived(f()).done,next,preference).length){
      $('pickchar').value=preferredChar;
      let info=$('charInfo');if(!info){info=document.createElement('p');info.id='charInfo';$('pickchar').parentNode.after(info)}
      info.textContent='Aktuell keine offene Route für '+charName(next)+'.';
      return;
    }
    preferredChar=next;choice=0;render();routes()
  }
  if(['logchar','logmode'].includes(e.target.id)){
    const c=$('logchar').value,mode=$('logmode').value;
    const same=mode===logging.mode;
    runDraft.amounts[logging.mode.startsWith('Greed')?'greed':'shop']=$('amount').value;
    runDraft.extra=checkedValues('extra').map(Number);
    runDraft.bosses=same?checkedValues('boss'):null;
    if(logging.base)runDraft.minutes=$('minutes').value;
    if(!same){runDraft.wide=mode==='Hard';runDraft.failed=false}
    const goals=same?logging.goals:mode==='Hard'?[]:[mode==='Greed'?'ultra':'greed'];
    logRun({c,mode,goals,base:same?logging.base:null},true)
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='amount'||e.target.id==='minutes')previewRun();
  if(e.target.id==='findItem')showMatches();
});
document.addEventListener('keydown',e=>{
  if(e.target.id!=='findItem'||e.key!=='Enter'||e.isComposing)return;
  const matches=$('matches').querySelectorAll('button');
  if(matches.length===1&&!matches[0].disabled){e.preventDefault();matches[0].click()}
});
window.addEventListener('storage',e=>{
  if(e.key===backupKey()||e.key===timerKey()){render();return}
  if(e.key===journalKey()){if(!unsaved)historySteps=loadJournal();render();return}
  if(e.key!==key)return;
  if(!takeOver()&&saveBlocked)render();
});
// Another tab saved: show its state and close dialogs, which still hold the old values.
function takeOver(){
  if(!catchUp())return false;
  $('modal').close();render();msg('Stand aus einem anderen Tab übernommen. Bitte die Eingabe wiederholen.');
  return true;
}
// An input on a tab that missed this is dropped, not applied to values it was not made for.
function guardInput(e){
  if(unsaved){retry();return}
  if(takeOver()){e.stopImmediatePropagation();e.preventDefault()}
}
document.addEventListener('click',guardInput,true);
document.addEventListener('change',guardInput,true);
for(const type of ['pageshow','focus'])window.addEventListener(type,takeOver);

// Offline copy for the installed app. It needs a web address; opened as a file there is none.
if(typeof navigator!=='undefined'&&navigator.serviceWorker&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
