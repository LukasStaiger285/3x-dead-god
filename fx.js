// Motion only: fx reads the page and the state and never writes either. It stays off when the system
// asks for reduced motion and where there is no real browser.
const fx=(()=>{
  const media=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  const on=()=>Boolean(media&&!media.matches&&document.body&&document.body.animate);
  const COLORS=['#bb9bff','#e2c6ff','#ffcb6f','#73e0b0','#fffbea'];
  const SPRING='cubic-bezier(.2,.9,.25,1.25)',EASE='cubic-bezier(.22,.8,.3,1)';
  const node=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html)e.innerHTML=html;return e};
  const middle=el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};

  // Effects live in the top layer, so they also show above an open dialog.
  let stage;
  function layer(){
    if(!stage){stage=node('div','fx-layer');stage.setAttribute('aria-hidden','true');stage.popover='manual';document.body.append(stage)}
    if(stage.showPopover){try{stage.hidePopover()}catch{}try{stage.showPopover()}catch{}}
    return stage;
  }
  // Pixel tears flying out of a point, with a short ring.
  function burst(x,y,{count=12,reach=46,size=6}={}){
    if(!on())return;
    const host=layer(),ring=node('i','fx-ring');
    ring.style.left=x+'px';ring.style.top=y+'px';host.append(ring);
    ring.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:.9},{transform:'translate(-50%,-50%) scale('+reach/18+')',opacity:0}],{duration:420,easing:EASE}).onfinish=()=>ring.remove();
    for(let i=0;i<count;i++){
      const bit=node('i','fx-bit'),angle=(i+Math.random()*.6)/count*Math.PI*2,far=reach*(.55+Math.random()*.6),s=size*(.6+Math.random()*.7);
      const dx=Math.cos(angle)*far,dy=Math.sin(angle)*far-reach*.25;
      bit.style.cssText='left:'+x+'px;top:'+y+'px;width:'+s+'px;height:'+s+'px;background:'+COLORS[i%COLORS.length];
      host.append(bit);
      bit.animate([{transform:'translate(-50%,-50%)',opacity:1},{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))',opacity:1,offset:.6},
        {transform:'translate(calc(-50% + '+dx*1.15+'px),calc(-50% + '+(dy+reach*.6)+'px)) scale(.2)',opacity:0}],
        {duration:520+Math.random()*260,easing:EASE}).onfinish=()=>bit.remove();
    }
  }
  function pop(box){
    box.animate([{transform:'scale(.6)'},{transform:'scale(1.4)',offset:.55},{transform:'scale(1)'}],{duration:420,easing:SPRING});
    box.classList.add('fx-draw');setTimeout(()=>box.classList.remove('fx-draw'),600);
    const picture=box.closest('.row,.mark,.tick')?.querySelector('.pixel');
    picture?.animate([{transform:'scale(1) rotate(0)'},{transform:'scale(1.45) rotate(-9deg)',offset:.4},{transform:'scale(1) rotate(0)'}],{duration:520,easing:SPRING});
  }

  // A finished row leaves as a copy, while the rows below close the gap.
  const rowsNow=()=>new Map([...document.querySelectorAll('#list .row input[data-key],#checklist .line input[data-key]')]
    .map(box=>[box.dataset.key,box.closest('.row,.line')]));
  function leave(row,rect,style){
    const ghost=row.cloneNode(true),box=ghost.querySelector('input'),list=node('ul','fx-ghost illustrated');
    if(box)box.checked=true;
    ghost.style.gridTemplateColumns=style;
    list.style.cssText='left:'+rect.left+'px;top:'+rect.top+'px;width:'+rect.width+'px';
    list.append(ghost);layer().append(list);
    list.animate([{transform:'none',opacity:1},{transform:'none',opacity:1,offset:.6},{transform:'translateX(70%)',opacity:0}],{duration:560,easing:'ease-in'}).onfinish=()=>list.remove();
  }
  function hold(list,top){
    const moved=list.getBoundingClientRect().top-top;
    if(Math.abs(moved)>1)window.scrollBy({top:moved,behavior:'instant'});
  }
  // Only boxes that change progress; filters and settings stay quiet.
  const counts=el=>el.type==='checkbox'&&Boolean(el.dataset.key||el.dataset.boss||el.dataset.extra||el.dataset.itemMark);
  function onToggle(e){
    const el=e.target;
    if(!counts(el))return;
    const key=el.dataset.key,checked=el.checked,row=el.closest('#list .row,#checklist .line');
    // The log above the list grows with a tick. Keeping the list in place stops the next row from jumping away.
    const list=row?.closest('#list,#checklist'),top=list?.getBoundingClientRect().top;
    if(!on()){if(list)setTimeout(()=>hold(list,top),0);return}
    const spot=middle(el);
    const gone=row&&{row,rect:row.getBoundingClientRect(),style:getComputedStyle(row).gridTemplateColumns};
    const tops=new Map([...rowsNow()].map(([k,r])=>[k,r.getBoundingClientRect().top]));
    // Runs after the app handled the change. It may have asked back or reverted it.
    setTimeout(()=>{
      if(key?derived(f()).done.has(key)!==checked:el.checked!==checked)return;
      if(list)hold(list,top);
      const rows=rowsNow(),left=gone&&!rows.has(key);
      const box=el.isConnected?el:key&&document.querySelector('input[data-key="'+key+'"]');
      if(left&&checked)leave(gone.row,gone.rect,gone.style);
      // The ranking changes with a tick, so some rows are new: they wait until the finished one is gone.
      const delay=left?470:0;
      for(const [k,r] of rows){
        const delta=tops.get(k)-r.getBoundingClientRect().top;
        if(Math.abs(delta)<600){if(Math.abs(delta)>1)r.animate([{transform:'translateY('+delta+'px)'},{transform:'none'}],{duration:320,delay,easing:EASE,fill:'backwards'})}
        else if(left)r.animate([{opacity:0},{opacity:1}],{duration:320,delay,easing:EASE,fill:'backwards'});
      }
      if(!checked)return;
      if(box)pop(box);
      burst(...(box&&!left?middle(box):spot));
    },0);
  }

  // Short reward cards at the top; they never take a tap away.
  let tray;
  function card(cls,picture,title,chips,hold=2100){
    const host=layer();
    if(!tray||!tray.isConnected){tray=node('div','fx-tray')}
    host.append(tray);
    const toast=node('div','fx-card '+cls,'<div class="fx-picture">'+picture+'</div><div><b></b><div class="fx-chips"></div></div>');
    toast.querySelector('b').textContent=title;
    for(const [n,label,icon] of chips){
      const chip=node('span','fx-chip',(icon?sprite(icon):'')+'<span></span>');
      chip.lastChild.textContent=n===null?label:'+0 '+label;
      toast.querySelector('.fx-chips').append(chip);
      chip.animate([{transform:'translateY(8px) scale(.7)',opacity:0},{transform:'none',opacity:1}],{duration:360,delay:180+toast.querySelector('.fx-chips').children.length*110,easing:SPRING,fill:'backwards'});
      if(n!==null)tween(0,n,620,v=>chip.lastChild.textContent='+'+v+' '+label+(n===1?'':'s'),260);
    }
    // Never more than two cards on screen; the oldest one gives way.
    while(tray.children.length>1)tray.firstElementChild.remove();
    tray.append(toast);
    toast.animate([{transform:'translateY(-18px) scale(.9)',opacity:0},{transform:'none',opacity:1}],{duration:380,easing:SPRING});
    setTimeout(()=>burst(...middle(toast.querySelector('.fx-picture')),{count:18,reach:74}),150);
    setTimeout(()=>{toast.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-12px) scale(.96)'}],{duration:280,fill:'forwards'}).onfinish=()=>toast.remove()},hold);
  }
  function tween(from,to,duration,draw,delay=0){
    let start;
    const step=now=>{
      start??=now+delay;
      const t=Math.min(1,Math.max(0,(now-start)/duration)),eased=1-(1-t)**3;
      draw(Math.round(from+(to-from)*eased));
      if(t<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Called after a saved run with what it added.
  function reward(marks,secrets,items){
    if(!on()||!(marks>0||secrets>0||items>0))return;
    card('','<span>'+sprite(marks>0?'star':secrets>0?'key':'box')+'</span>','Run gespeichert',
      [[marks,'Hard-Mark','heart'],[secrets,'Secret','key'],[items,'Item','box']].filter(([n])=>n>0));
  }

  // What the last render showed, to animate only what changed.
  const seen={metrics:null,rail:new Map(),files:new Map(),card:'',view:''};
  function metrics(){
    const tiles=[...document.querySelectorAll('#metrics .metric')].map(tile=>({tile,text:tile.querySelector('strong')?.firstChild,bar:tile.querySelector('.meter i')}));
    const now=tiles.map(t=>({value:parseInt(t.text?.textContent)||0,width:t.bar?.style.width||'0%'}));
    const before=seen.metrics;
    tiles.forEach((t,i)=>{
      const was=before?.values[i]??{value:0,width:'0%'},is=now[i];
      if(!t.bar)return;
      if(was.width!==is.width)t.bar.animate([{width:was.width},{width:is.width}],{duration:700,easing:EASE});
      if(!before||was.value===is.value)return;
      tween(was.value,is.value,700,v=>t.text.textContent=v+' ');
      if(before.file===file&&is.value>was.value)t.tile.classList.add('fx-hit');
    });
    seen.metrics={file,values:now};
  }
  function rail(){
    for(const row of document.querySelectorAll('#counts .count')){
      const bar=row.querySelector('.meter i'),name=row.querySelector('span')?.textContent;
      if(!bar)continue;
      const was=seen.rail.get(name);
      if(was!==undefined&&was!==bar.style.width)bar.animate([{width:was},{width:bar.style.width}],{duration:600,easing:EASE});
      seen.rail.set(name,bar.style.width);
    }
  }
  function milestones(){
    const {done}=derived(f());
    const full=CHARS.filter(([c])=>BOSSES.every(([b])=>done.has(M(c,b)))).map(([,name])=>name);
    const dead=done.has('s637'),was=seen.files.get(file);
    seen.files.set(file,{full,dead});
    if(!was)return;
    const fresh=full.filter(name=>!was.full.includes(name));
    if(dead&&!was.dead)setTimeout(()=>card('gold',sprite('crown'),'Dead God · File '+(file+1),[[null,'Infinity%']],3600),500);
    else if(fresh.length)setTimeout(()=>card('gold',sprite('crown'),fresh.length>2?fresh.length+' Figuren komplett':fresh.join(' & ')+' komplett',[[null,'alle 12 Hard-Marks','heart']],3000),500);
  }
  // The gate keeps breathing across re-renders: its phase follows the clock, not the element.
  function ambient(){
    const scene=document.querySelector('#plans .scene');
    if(!scene||scene.querySelector('.embers'))return;
    const embers=node('div','embers','<b></b>'+'<i></i>'.repeat(9));
    embers.style.setProperty('--phase',-(performance.now()/1000%60)+'s');
    scene.append(embers);
    scene.style.setProperty('--phase',-(performance.now()/1000%60)+'s');
  }
  function nextRun(){
    const title=document.querySelector('#plans .scene h2')?.textContent;
    if(!title)return;
    const id=file+'|'+title,changed=seen.card!==id&&view==='next';
    seen.card=id;
    if(!changed)return;
    [...document.querySelectorAll('#plans .scene-inner>*')].forEach((part,i)=>part.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:420,delay:i*55,easing:EASE,fill:'backwards'}));
    [...document.querySelectorAll('#plans .node')].forEach((stop,i)=>stop.animate([{opacity:0,transform:'translateY(8px) scale(.6)'},{opacity:1,transform:'none'}],{duration:440,delay:220+i*85,easing:SPRING,fill:'backwards'}));
  }
  function views(){
    if(seen.view===view)return;
    const first=!seen.view;seen.view=view;
    if(first)return;
    for(const id of ['layout','checklist','matrix','tables','roadmap','transfers']){
      const part=$(id);
      if(!part.hidden)part.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:260,easing:EASE});
    }
  }
  function afterRender(){
    if(!on())return;
    metrics();rail();ambient();nextRun();views();milestones();
  }
  if(media){
    if(on())document.documentElement.classList.add('fx');
    document.addEventListener('change',onToggle,true);
  }
  return {afterRender,reward,burst};
})();
