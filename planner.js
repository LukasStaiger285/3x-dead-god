// Minutes and weights are route planning estimates, never measured game probabilities.
function bossName(id){return BOSSES.find(([k])=>k===id)?.[1]||({mom:'Mom',ultra:'Ultra Greed',closet:'Home'})[id]||id}
function charID(c){return CHARS.find(([id])=>id===c)?.[2]}
function closetID(c){const i=CHARS.findIndex(([id])=>id===c);return i>=0&&i<17?474+i:0}
function markRewards(c,b,allGoals=[b],d=new Set()){
  const m=M(c,b),keys=links.rewards.get(m)||[];
  return [...keys,links.lower.get(m)].filter(k=>k&&!d.has(k)&&
    (links.requirements.get(k)||[m]).every(x=>d.has(x)||allGoals.some(g=>M(c,g)===x))
  ).map(k=>CATALOG.secrets[Number(k.slice(1))-1]);
}
// Cheapest set of offered runs that covers every reachable mark of one character (exact set cover).
// Cost is minutes per route success chance. Delirium's own difficulty stays out of it: every plan fights
// him exactly once, and a death there keeps the marks already earned on the way.
function markPlan(runs){
  const marks=[...new Set(runs.flatMap(r=>r.missing))];
  const options=runs.map(r=>({r,mask:r.missing.reduce((m,b)=>m|1<<marks.indexOf(b),0),cost:r.t/r.routeChance})).filter(o=>o.mask);
  const memo=new Map([[0,{cost:0,runs:[]}]]);
  function solve(open){
    if(memo.has(open))return memo.get(open);
    let best={cost:Infinity,runs:[]};
    for(const o of options){
      if(!(o.mask&open&-open))continue;
      const rest=solve(open&~o.mask),cost=o.cost+rest.cost;
      if(cost<best.cost)best={cost,runs:[o.r,...rest.runs]};
    }
    memo.set(open,best);return best;
  }
  return {marks,runs:solve((1<<marks.length)-1).runs};
}
const routeKey=goals=>[...goals].sort().join('+');
function charRisk(c,d){
  return !d.has('s250')&&c==='the_lost'?.38:c==='tainted_lost'?.66:['jacob_esau','tainted_jacob','tainted_lazarus','tainted_eden'].includes(c)?.8:1;
}
// Own attempts move the built-in estimates. Each attempt counts fully for its character on that route,
// less for the same route or character alone and a little for everything else. A few attempts move the
// estimate slightly, many move it a lot. Without attempts the built-in values stay exactly as they are.
function learnFrom(slots){
  const tries=slots.flatMap(x=>x.attempts||[]).map(a=>({...a,key:routeKey(a.goals)}));
  return (c,goals,t,p)=>{
    if(!tries.length)return {t,p,own:null};
    const key=routeKey(goals);
    let seen=0,weight=0,pace=0,timed=0;
    for(const a of tries){
      const w=a.key===key?(a.c===c?1:.5):a.c===c?.25:.1;
      if(a.p>0){seen+=w*(a.ok-a.p);weight+=w}
      if(a.ok&&a.min>0&&a.t>0){pace+=w*(a.min/a.t-1);timed+=w}
    }
    const route=tries.filter(a=>a.key===key),minutes=route.filter(a=>a.ok&&a.min>0).map(a=>a.min);
    return {t:Math.round(t*(1+pace/(2+timed))),p:Math.max(.05,Math.min(1,p+seen/(6+weight))),
      own:route.length?{n:route.length,ok:route.filter(a=>a.ok).length,min:minutes.length?Math.round(minutes.reduce((n,x)=>n+x,0)/minutes.length):0}:null};
  };
}
// Dailies cannot be sped up: one scored attempt per day, on one File. Files take turns in order, each
// needing as many days as its largest open goal, assuming every needed win succeeds.
const addDays=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
function dailyPlan(files,today){
  const last=files.flatMap(x=>x.daily.filter(y=>y[1]!=='online').map(y=>y[0])).sort().at(-1)||'';
  const start=last>=today?addDays(last,1):today;
  let total=0;
  const list=files.map((x,i)=>{
    const d=derived(x).done,c=links.counts(x,d);
    const days=d.has('s325')?0:31-(c.days||0),wins=d.has('s354')?0:7-(c.wins||0),streak=d.has('s336')?0:5-(x.streakNow||0);
    const need=Math.max(0,days,wins,streak);
    const row={i,days,wins,streak,need,have:{wins:c.wins||0,streak:x.streakNow||0},from:need?addDays(start,total):'',to:need?addDays(start,total+need-1):''};
    total+=need;return row;
  });
  return {today,start,total,end:total?addDays(start,total-1):'',files:list,next:list.find(x=>x.need)||null};
}

// A long end boss takes as long as the planner's own route to it (Chest, Chest + Mega Satan, Mother).
const challengeMinutes=n=>[2,8,10,14,17,18,36].includes(n)?15:n===34?45:({'???':30,'Mega Satan':40,Mother:32})[goals[n]]||27;

// Rough play time left on one File. Marks: per character the planner's cheapest set of runs, as if every
// route were open already, a death meaning another try (minutes / success chance). Challenges use their
// flat times, Daily wins and starts a flat value. Collection and side goals have no basis and stay out.
const DAILY_WIN=25,DAILY_START=2;
const timeCache=new Map();
function timeLeft(index){
  const slot=state.files[index],key=JSON.stringify([slot.done,slot.c,slot.streakNow,state.files.map(x=>x.attempts||[])]);
  if(timeCache.has(key))return timeCache.get(key);
  const d=derived(slot).done;
  // What opens characters and routes, added without crediting any mark.
  const open=new Set([...d,...[1,2,3,32,34,42,57,67,78,79,80,81,82,155,199,251,340,341,390,404,405,407,635,641].map(S),...CHARS.slice(17).map(x=>S(x[2])),'hush1','lamb1','doorItem']);
  let marks=0,runs=0;
  CHARS.forEach(([c],i)=>{
    const planned=BOSSES.every(([b])=>d.has(M(c,b)))?[]:recommend(slot,open,c,'auto',true,state.files).filter(r=>r.inPlan);
    // A Beast mark without the closet still needs one visit to Home.
    if(i<17&&d.has(M(c,'beast'))&&!d.has(S(474+i))){marks+=29/.9;runs++}
    for(const r of planned){marks+=r.t/r.chance;runs++}
  });
  const openChallenges=CHALLENGES.filter(([n])=>!d.has(Q(n)));
  const daily=dailyPlan(state.files,dailyDefaultDate()).files[index];
  const wins=Math.max(0,daily.wins,daily.streak),starts=Math.max(0,daily.days-wins);
  const result={marks,runs,challenges:openChallenges.reduce((n,[q])=>n+challengeMinutes(q),0),openChallenges:openChallenges.length,
    daily:wins*DAILY_WIN+starts*DAILY_START,wins,starts,items:CATALOG.items.filter(([id])=>!d.has('i'+id)).length};
  result.total=result.marks+result.challenges+result.daily;
  if(timeCache.size>30)timeCache.clear();
  timeCache.set(key,result);return result;
}

// `every` returns all rows in planner order instead of the five suggestions. The task list sorts by it.
// Whether a run serves the chosen focus. The start card only names a focus its run serves.
const fitsFocus=(r,mode)=>mode==='auto'||mode==='marks'&&r.missing.length>0||mode==='power'&&!!(r.power||r.mode==='Challenge'&&r.score>45)||mode==='greed'&&r.mode.startsWith('Greed');
function recommend(slot,d,selected,mode='auto',every=false,players=null,budget=0){
  const totals=links.counts(slot,d),rows=[],has=n=>d.has(asKey(n)),cnt=k=>totals[k]||0;
  if(has(637))return [];
  const heart=has(34)?11:has(32)?10:cnt('heart');
  const hush=has(407)?3:Math.max(has('hush1')?1:0,cnt('hush'));
  const early=!has(641)&&!has(4)&&!heart&&!has(32)&&!has(635)&&!has(81)&&!CHARS.some(([c])=>has(M(c,'moms_heart')));

  // Attempts of all three Files count: the player is the same. `slot` stands in for the active File.
  const estimate=learnFrom(players||[...state.files.filter((x,i)=>i!==file),slot]);
  function add(row){if(!selected||row.c===selected)rows.push({missing:[],goals:[],perks:[],keys:row.key?[row.key]:[],mode:'Hard',t:0,...row})}
  const donations=()=>[341,250,251].filter(n=>!has(n)).map(S);
  if(early)add({c:'isaac',title:'Isaac → Mom',goals:['mom'],keys:['s641'],base:{t:16,p:1},t:estimate('isaac',['mom'],16,1).t,score:400,perks:['The Womb','Item Descriptions'],why:'Öffne den Womb für alle weiteren Heart-Runs. Kaufe drei Devil Deals im selben Run, wenn sich Azazel sicher mitnehmen lässt.',extra:'Im ersten Run endet die reguläre Route bei Mom. Vier Soul Hearts für Lazarus oder 55 Coins für Cain sind gute Nebenjobs.'});
  const gateOpen=!early;
  const powerWeights={592:24,156:30,29:72,190:54,470:38,463:40,433:27,431:21,429:18,491:34,584:30,502:30,501:17,43:24,149:23,126:16,49:16,417:15,186:11,128:8,464:12,282:24,221:10,425:8,187:8,432:8,436:7,299:6,599:8,283:7};
  for(const [c,name,unlock] of CHARS){
    if(selected&&selected!==c)continue;
    if(unlock&&!has(unlock))continue;
    const taint=unlock>=474;
    const hasMark=b=>has(M(c,b));
    const risk=charRisk(c,d);
    const closet=closetID(c),first=rows.length;
    function run(goals,t,title,why,options={}){
      const missing=goals.filter(b=>BOSSES.some(([x])=>x===b)&&!hasMark(b));
      const ids=[...new Set(goals.flatMap(b=>markRewards(c,b,goals,d).map(r=>r[0])))];
      const includes=k=>goals.includes(k);
      const perks=[],hint=[];
      let value=missing.length*9,gate=0;
      const keys=new Set(ids.map(S));
      const perk=(n,v,txt)=>{if(!has(n)){perks.push(txt||label.get(S(n)));gate+=v;keys.add(S(n))}};
      // Counter goals a run moves forward without already unlocking them.
      for(const [boss,n,open] of [['moms_heart',140,heart<6],['moms_heart',32,heart<10],['moms_heart',34,heart<11],['isaac',57,!has(57)],['satan',78,!has(78)],['hush',407,hush<3]])
        if(includes(boss)&&open&&!has(n))keys.add(S(n));
      if(includes('greed'))for(const k of donations())keys.add(k);
      if(includes('moms_heart')){
        if(heart<11){gate+=heart===9?34:heart===10?32:17;perks.push('Heart '+(heart+1)+'/11')}
        if(heart<6&&!has(140)){gate+=12;perks.push('Ipecac '+(heart+1)+'/6')}
        if(c==='lazarus')perk(404,heart<10?34:24,'Bethany ohne Tod');
        if(!has(81))perk(81,2);
      }
      if(includes('hush')&&hush<3){gate+=22;perks.push('Hush '+(hush+1)+'/3')}
      if(includes('isaac')&&!has(57)){gate+=11;perks.push('Isaac '+Math.min(5,cnt('isaac')+1)+'/5')}
      if(includes('satan')&&!has(78)){gate+=11;perks.push('Satan '+Math.min(5,cnt('satan')+1)+'/5');perk(3,5)}
      if(includes('lamb')||includes('blue_baby'))perk(155,12,'Angel-Statuen');
      if(includes('lamb')&&!has('lamb1')){gate+=9;perks.push('Shovel-Quest verfügbar')}
      if(includes('mega_satan'))perk(340,12);
      if(includes('mother')){perk(405,30);perk(635,23,'Ascent')}
      if(includes('beast')&&closet){perk(closet,c==='isaac'?34:c==='lilith'?20:12,charName(CHARS[closet-474+17][0]))}
      if(includes('greed')&&!has(251)){gate+=has(250)?3:has(82)?18:7;perks.push('Greed-Spenden')}
      if(includes('greed')&&c==='azazel')perk(199,36);
      const power=ids.filter(i=>powerWeights[i]);
      const usePower=power.filter(i=>!hasMark(CATALOG.secrets[i-1][5]));
      value+=usePower.reduce((a,n)=>a+powerWeights[n],0);
      if(!missing.length&&!gate&&!usePower.length)return;
      if(includes('hush')&&includes('boss_rush'))hint.push('Boss Rush auslassen, wenn das 30-Minuten-Fenster für Hush knapp wird.');
      if(includes('beast')&&closet&&!has(closet))hint.push('Vor dem Ascent ein Trinket im Boss- oder Treasure Room ablegen. In Home die Nische vor Mom’s Bedroom mit Cracked Key oder Red Key öffnen.');
      if(includes('mother')&&!has(250))hint.push('Im Spiegel fehlt der dauerhafte Holy Mantle bis 879 Greed-Coins.');
      if(includes('mega_satan'))hint.push('Beide Key Pieces oder einen Türöffner mitbringen. Bei fehlendem Zugang den regulären Endboss sichern.');
      if(includes('isaac')&&has(57)&&!includes('blue_baby')&&!hasMark('blue_baby'))hint.push('Wenn möglich mit Polaroid in die Chest verlängern.');
      if(includes('satan')&&has(78)&&!includes('lamb')&&!hasMark('lamb'))hint.push('Wenn möglich mit Negative in den Dark Room verlängern.');
      if(includes('moms_heart')&&heart<11&&!includes('hush')&&!includes('isaac')&&!includes('satan'))hint.push('Früher Ausgang nach Heart? Angel Room zur Cathedral, Devil Room nach Sheol. Wenn keiner erscheint, zählt der Heart-Kill trotzdem.');
      if(includes('moms_heart')&&c==='lazarus'&&!has(404))hint.unshift('Bis einschließlich Heart auf Hard nicht sterben. Bethany separat bestätigen.');
      if(includes('greed')&&has(251)&&!missing.length)return;
      if(includes('beast')&&hasMark('beast')&&closet&&!has(closet))hint.unshift('Das Beast-Mark ist fertig. Ziel ist nur die Nische in Home.');
      if(includes('delirium')&&!includes('hush'))hint.push('Das Void-Portal nach dem Endboss ist in Repentance+ garantiert.');
      if(includes('moms_heart')&&goals.length===1&&heart>=11&&hasMark('moms_heart')&&c!=='lazarus')return;
      const combo=missing.length>1?1.12:1;
      const base={t,p:options.chance||1},mine=estimate(c,goals,t,base.p*risk),shift=mine.p/(base.p*risk);
      const riskFactor=mine.p;
      if(includes('greed')&&hasMark('greed'))gate*=.4;
      if(includes('blue_baby')&&includes('boss_rush')&&c==='jacob_esau'&&power.length>=2)value+=23;
      if(includes('beast')&&c==='lilith'&&!has(463))value+=22;
      const score=(value+gate)*combo*riskFactor*26/(mine.t+6);
      if(score<=0)return;
      const rewards=[...power.map(i=>label.get(S(i))),...perks,...ids.filter(i=>!power.includes(i)).map(i=>label.get(S(i)))];
      const primary=usePower.find(n=>POWER[S(n)]);
      const rationale=primary?POWER[S(primary)].why:missing.length>2?'Bündelt '+missing.length+' noch offene Marks auf einer Route.':'';
      add({c,rationale,keys:[...keys],mode:includes('greed')?'Greedier':'Hard',goals,missing,base,own:mine.own,chance:mine.p,t:mine.t,routeChance:Math.min(1,(options.route||base.p)*shift),title:name+' → '+title,why,extra:hint.join(' '),score,perks:[...new Set(rewards)],power:usePower.length});
    }
    if(gateOpen){
      if(heart<11||!hasMark('moms_heart')||c==='lazarus'&&!has(404)){
        const target=heart===10?'It Lives!':'Mom’s Heart';
        run(['moms_heart'],20,target,c==='lazarus'&&!has(404)?'Hol Bethany ohne Tod und nimm den Heart-Kill auf Hard mit. Das bereitet Revelation auf der ersten Mother-Route vor.':heart<10?'Sammle Heart-Kills mit wechselnden Charakteren. Bei zehn öffnen sich Blue Baby und Blue Womb, bei elf die regulären Ausgänge.':'Sichere den fehlenden Heart-Kill. Ab dem elften Sieg sind die regulären Ausgänge offen.');
      }
      if(!hasMark('boss_rush')&&(heart<11||hasMark('moms_heart')))run(['boss_rush'],21,'Boss Rush','Mom vor 20:00 besiegen. Den Rush auf einem schnellen Build mitnehmen und den Run danach verlängern.',{chance:.76});
      for(const up of [true,false]){
        const b=up?'isaac':'satan',end=up?'blue_baby':'lamb',photo=up?57:78;
        const path=up?'Cathedral':'Sheol',item=up?'Polaroid':'Negative';
        if(!has(photo)||!hasMark(b)){
          const viaHush=has(32)&&!has(34);
          const goals=viaHush?['moms_heart','hush',b]:['moms_heart',b];
          const desc=viaHush?'Heart vor 30:00, Hush besiegen und danach den Ausgang nach '+path+' wählen.':heart<11?'Spiele bis Heart. Nur bei passendem Ausgang nach '+path+' weiterziehen, sonst beim nächsten Heart-Run erneut versuchen.':'Über It Lives! nach '+path+'. '+(has(photo)?item+' für die Verlängerung mitnehmen.':'Der Kill zählt für '+item+'.');
          run(goals,viaHush?34:25,(viaHush?'Hush → ':'')+bossName(b),desc,{chance:viaHush?.83:heart<11?.46:.97});
        }
        if(!has(photo)&&has(34)&&(!hasMark('hush')||hush<3)){
          const rush=!hasMark('boss_rush');
          run([...(rush?['boss_rush']:[]),'moms_heart','hush',b],rush?37:33,'Hush → '+bossName(b),(rush?'Mom vor 20:00 für Boss Rush. ':'')+'It Lives! vor 30:00, nach Hush den Ausgang nach '+path+' nehmen und '+item+' vorbereiten.',{chance:rush?.79:.88});
        }
        if(has(photo)&&has(32)&&(!hasMark('boss_rush')||!hasMark('hush')||hush<3)){
          const includeRush=!hasMark('boss_rush');
          run([...(includeRush?['boss_rush']:[]),'moms_heart','hush',b,end],includeRush?42:38,'Hush → '+(up?'Chest':'Dark Room'),(includeRush?'Mom vor 20:00 für Boss Rush. ':'')+item+' wählen, Heart vor 30:00 und nach Hush über '+path+' weiter.',{chance:includeRush?.77:.86});
        }
        if(has(photo)&&!hasMark('boss_rush'))run(['boss_rush','moms_heart',b,end],35,'Rush → '+(up?'Chest':'Dark Room'),'Mom vor 20:00. '+item+' nehmen und nach Boss Rush über '+path+' weiter. Bei verpasstem Zeitfenster die Endbosse sichern.',{chance:.86});
      }
      if(has(32)){
        const needRush=!hasMark('boss_rush');
        run(['moms_heart','hush'],27,'Hush','Heart vor 30:00 für Blue Womb. Nach Hush je nach offenen Marks Cathedral, Sheol oder Void wählen.',{chance:.91});
        if(needRush)run(['boss_rush','moms_heart','hush'],31,'Boss Rush + Hush','Mom vor 20:00 und Heart vor 30:00. Nach Hush die Route anhand der offenen Endbosse verlängern.',{chance:.83});
        if(!hasMark('delirium'))run([...(needRush?['boss_rush']:[]),'moms_heart','hush','delirium'],needRush?43:38,'Hush → Delirium',(needRush?'Mom vor 20:00 für Boss Rush. ':'')+'Heart vor 30:00, dann Hush für den sicheren Void-Zugang. Nur bei ausreichendem Build direkt zu Delirium.',{chance:needRush?.73:.83,route:needRush?.83:.91});
      }
      for(const [title,goals,t,p,req,why] of ROUTES){
        if(!req.every(has)||goals.includes('hush')||goals.includes('greed'))continue;
        if(goals.includes('delirium')&&(hasMark('delirium')||!goals.some(b=>b!=='delirium'&&!hasMark(b))))continue;
        if(goals.includes('mega_satan')&&hasMark('mega_satan')&&has(340))continue;
        if(goals.includes('boss_rush')&&hasMark('boss_rush'))continue;
        const home=goals.includes('beast');
        const text=home?'Auf Depths II den markierten Schädel sprengen. Nach Mom das Foto nehmen, zurückteleportieren und durch die Strange Door zu Dad’s Note.':goals.includes('mother')?'Knife Pieces in Downpour II und Mines II holen. '+(goals.includes('boss_rush')?'Alt Mom vor 25:00 für Boss Rush. ':'')+'Durch die rote Tür über Corpse zu Mother.':why;
        run(goals,t,home?'The Beast':title,text,{chance:goals.includes('delirium')?p*.68:p,route:p});
      }
      if(has(341))run(['greed'],24,'Ultra Greedier','Greedier für das rote Mark spielen.'+(!has(251)?' Restcoins nach dem Kill spenden. Charakter bei hoher Jam-Chance wechseln.':''),{chance:.88});
    }
    if(!has(341)&&(!taint||selected)){
      const lilith=c==='azazel'&&!has(199);
      const cleared=CATALOG.secrets.some(([id,,why,type,ch,b])=>ch===c&&b==='greed'&&/Ultra Greed\b/i.test(why)&&has(id));
      const score=lilith?80:(has(82)&&!has(250)?30:has(407)?23:10)+(c==='lilith'?5:c==='azazel'?4:0)+(cleared?0:7);
      const mine=estimate(c,['ultra'],19,risk);
      add({c,mode:'Greed',title:name+' → Ultra Greed',goals:['ultra'],keys:[...(lilith?['s199']:[]),...donations()],base:{t:19,p:1},own:mine.own,score:score*mine.p*25/(mine.t+6),t:mine.t,why:lilith?'Schalte Lilith für Incubus und C Section frei. Spende nach dem Sieg alle übrigen Coins.':'Für Greedier fehlen noch '+(500-cnt('greed'))+' Coins. Wechsle bei hoher Jam-Chance den Charakter.',perks:lilith?['Lilith','Greed-Spenden']:['Greed-Spenden'],extra:'Normales Greed gibt kein rotes Greedier-Mark. Vor der Spende 55 Coins halten, falls Cain noch fehlt.'});
    }
    // With It Lives! the routes are open. The plan decides which run to play with a character, while the
    // character keeps the urgency of its best run, so other characters and challenges do not move.
    // Before that, Heart and unlock progress decide and no plan is made.
    if(heart<11)continue;
    const mine=rows.slice(first),plan=markPlan(mine);
    if(!plan.runs.length)continue;
    const open=mine.filter(r=>r.missing.length),best=Math.max(...open.map(r=>r.score));
    // A planned run inherits the urgency of every shorter run it contains. The most urgent one leads.
    const urgency=new Map(plan.runs.map(p=>[p,Math.max(...open.filter(r=>r.missing.every(b=>p.missing.includes(b))).map(r=>r.score))]));
    plan.runs.sort((a,b)=>urgency.get(b)-urgency.get(a)||b.score-a.score);
    plan.runs.forEach((p,i)=>p.score=i?urgency.get(p):best);
    const summary={runs:plan.runs.map(r=>({goals:r.goals,t:r.t})),
      locked:BOSSES.map(([b])=>b).filter(b=>!hasMark(b)&&!plan.marks.includes(b))};
    for(const r of mine){
      r.plan=summary;r.inPlan=plan.runs.includes(r);
      if(!r.inPlan&&r.missing.length)r.score=Math.min(r.score,best*.9);
    }
  }
  if(!selected){
    for(const row of priorityRows(challenges,d,slot,true).filter(r=>stateStatus(r,d)==='ready')){
      const n=+row.key.slice(1);
      const score=({Hoch:50,Mittel:17,Weitere:9,Später:5})[row.level]+(row.p-40)*.08;
      add({key:row.key,mode:'Challenge',title:row.title.split(' · ')[0],why:row.why||'Als separaten Challenge-Run spielen. Es gibt keine regulären Hard-Marks.',extra:row.route||'Die Trophäe am Ende einsammeln. Mark- und Story-Zähler bleiben unverändert.',perks:[row.title.split(' · ').slice(1).join(' · '),goals[n]?'Ziel: '+goals[n]:'Challenge #'+n],t:challengeMinutes(n),score});
    }
    if(has(407)&&!has(404)&&!has(80))add({key:S(80),title:'Lazarus freischalten',mode:'Charakter',why:'Vier Soul oder Black Hearts gleichzeitig halten. Danach als Lazarus auf Hard ohne Tod bis Heart für Bethany.',score:31});
    if(has('lamb1')&&!has(390))add({key:S(390),title:'The Forgotten',mode:'Quest',why:CATALOG.secrets[389][2],extra:'Bevorzugt mit Azazel. Der Boss auf Etage 1 muss innerhalb der ersten Minute fallen, die Bombe darf später folgen.',score:19,t:34});
    if(has(149)&&!has(82)&&has(250))add({key:S(82),title:'The Lost freischalten',mode:'Gelegenheit',why:'Mit Missing Poster im Sacrifice Room sterben. Nutze den Fund in einem entbehrlichen Run.',score:7});
    if(!has(251)&&has(341)&&!rows.some(r=>r.mode==='Greedier')){
      add({c:has(199)?'lilith':'isaac',title:(has(199)?'Lilith':'Isaac')+' → Ultra Greedier',mode:'Greedier',goals:['greed'],keys:donations(),why:'Offene Spenden für Keeper ergänzen. Bei hoher Jam-Chance den Charakter wechseln.',score:15,t:24});
    }
    const meta=nextRows(d,slot).filter(r=>!has(r.key)&&!r.key.startsWith('q')&&stateStatus(r,d)==='ready'&&r.key!=='s637');
    for(const r of meta){
      if(r.group==='daily'&&['s325','s336','s354'].includes(r.key)&&hasDailyAttempt())continue;
      add({key:r.key,title:r.title,why:r.exact,extra:r.why,mode:r.group==='daily'?'Daily / Online':r.kind,score:r.group==='char'?4.5:2+r.p/100});
    }
    const left=CATALOG.secrets.find(([id])=>id!==637&&!has(id)&&(![325,336,354].includes(id)||!hasDailyAttempt()));
    const item=CATALOG.items.find(([id])=>!has('i'+id));
    if(left)add({key:S(left[0]),title:left[1],mode:'Secret #'+left[0],why:left[2],score:1,view:'secrets'});
    if(item)add({key:'i'+item[0],title:item[1],mode:'Collection',why:'Fehlendes Item #'+item[0]+' tatsächlich aufnehmen. Mit Death Certificate gezielt nachholen und das Grid kontrollieren.',score:.9,view:'items'});
    if(!left&&!item&&!has('allsecrets'))add({key:S(325),title:'Nächsten Daily abwarten',why:'Der gewertete Versuch ist für dieses Datum bereits erfasst.',mode:'Daily',score:1});
    if(!left&&!item&&has('allsecrets'))add({key:'s637',title:'Dead God bestätigen',mode:'Abschluss',why:'Alle anderen Secrets und die Collection sind vollständig. Secret #637 im Spiel prüfen und bestätigen.',score:1});
  }
  const sorted=rows.sort((a,b)=>b.score-a.score);
  const preferred=sorted.filter(r=>fitsFocus(r,mode));
  if(every)return [...new Set([...preferred,...sorted])];
  // A time budget is a hard limit. If no run fits, the shortest come first and the start card says so.
  const order=[...preferred,...sorted],fits=budget?order.filter(r=>r.t&&r.t<=budget):order;
  const pool=fits.length?fits:[...sorted.filter(r=>r.t).sort((a,b)=>a.t-b.t),...sorted.filter(r=>!r.t)];
  const unique=new Set(),out=[];
  for(const row of pool){
    const id=row.c||row.key;
    if(unique.has(id)&&(!selected||out.some(r=>r.title===row.title)))continue;
    unique.add(id);out.push(row);if(out.length===5)break;
  }
  return out;
}
