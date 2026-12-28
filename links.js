// v1 Secret IDs ordered by the tracker character list. Columns follow bossOrder,
// followed by the separate Ultra Greed reward. Zero denotes no solo reward.
(function(root){
'use strict';
const ids=[
  [167,70,179,106,49,43,149,205,282,440,441,296,192], // isaac
  [168,109,180,20,50,45,71,206,283,442,443,297,193], // magdalene
  [171,110,181,21,75,46,51,207,284,444,445,298,194], // cain
  [170,108,182,107,77,72,52,208,285,446,447,299,195], // judas
  [174,114,183,29,113,48,73,209,286,448,449,300,196], // blue_baby
  [169,112,184,76,53,44,111,210,288,450,451,302,197], // eve
  [177,115,185,54,55,56,74,211,287,452,453,301,198], // samson
  [173,9,186,126,128,127,47,212,290,454,455,304,199], // azazel
  [172,105,187,116,118,117,119,213,291,456,457,305,200], // lazarus
  [176,125,188,121,123,122,124,214,289,458,459,303,201], // eden
  [175,133,189,129,131,130,132,215,293,460,461,307,202], // the_lost
  [223,222,190,218,219,220,221,216,292,462,463,306,203], // lilith
  [241,240,191,236,238,237,239,217,294,464,465,308,204], // keeper
  [318,314,315,310,312,311,313,317,295,466,467,309,316], // apollyon
  [392,397,398,393,395,394,396,403,401,468,469,400,399], // the_forgotten
  [416,421,423,417,419,418,420,427,425,470,471,424,422], // bethany
  [428,433,435,429,431,430,432,439,437,472,473,436,434], // jacob_esau
  [0,0,0,0,0,0,0,601,584,549,491,541,0], // tainted_isaac
  [0,0,0,0,0,0,0,602,585,551,492,530,0], // tainted_magdalene
  [0,0,0,0,0,0,0,603,586,553,493,534,0], // tainted_cain
  [0,0,0,0,0,0,0,604,587,555,494,525,0], // tainted_judas
  [0,0,0,0,0,0,0,605,588,557,495,528,0], // tainted_blue_baby
  [0,0,0,0,0,0,0,606,589,559,496,527,0], // tainted_eve
  [0,0,0,0,0,0,0,607,590,561,497,535,0], // tainted_samson
  [0,0,0,0,0,0,0,608,591,563,498,539,0], // tainted_azazel
  [0,0,0,0,0,0,0,609,592,565,499,543,0], // tainted_lazarus
  [0,0,0,0,0,0,0,610,593,567,500,544,0], // tainted_eden
  [0,0,0,0,0,0,0,611,594,569,501,524,0], // tainted_lost
  [0,0,0,0,0,0,0,612,595,571,502,526,0], // tainted_lilith
  [0,0,0,0,0,0,0,613,596,573,503,536,0], // tainted_keeper
  [0,0,0,0,0,0,0,614,597,575,504,540,0], // tainted_apollyon
  [0,0,0,0,0,0,0,615,598,577,505,537,0], // tainted_forgotten
  [0,0,0,0,0,0,0,616,599,579,506,529,0], // tainted_bethany
  [0,0,0,0,0,0,0,617,600,581,507,542,0], // tainted_jacob
];
const bossOrder=["moms_heart","boss_rush","hush","isaac","blue_baby","satan","lamb","mega_satan","delirium","mother","beast","greed"];
const questIDs=[89,90,91,92,93,94,120,96,97,98,99,100,60,63,101,102,103,104,62,95,224,225,226,227,228,229,230,231,232,233,331,332,333,334,335,517,518,519,520,521,522,531,532,533,538];
function createLinks(chars,unlocks){
 const mark=(c,b)=>'m:'+c+':'+b;
 const requirements=new Map(), rewards=new Map(), quests=new Map(), lower=new Map();
 function rule(n,keys){
   const id='s'+n;
   requirements.set(id,keys);
   for(const k of keys){
     if(!rewards.has(k))rewards.set(k,[]);
     rewards.get(k).push(id);
   }
 }
 const all=[];
 chars.forEach((c,i)=>{
   const keys=bossOrder.map(b=>mark(c,b));
   all.push(...keys);
   keys.forEach((k,j)=>{if(ids[i][j])rule(ids[i][j],[k])});
   if(i<17){
     lower.set(mark(c,'greed'),'s'+ids[i][12]);
     rule([253,254,261,263,252,255,262,259,257,256,156,260,264,319,402,426,438][i],keys);
   }else{
     rule(548+2*(i-17),['isaac','blue_baby','satan','lamb'].map(b=>mark(c,b)));
     rule(618+i-17,['boss_rush','hush'].map(b=>mark(c,b)));
   }
 });
 rule(276,chars.slice(0,17).map(c=>mark(c,'mega_satan')));
 rule(547,all.slice(0,204));
 rule(636,all);
 questIDs.forEach((n,i)=>{
   const q='q'+(i+1),s='s'+n;
   quests.set(q,s);quests.set(s,q);
 });
 const heart='m:lazarus:moms_heart';
 // Secrets with a second way to get them: the mark unlocks them, but they do not prove the mark.
 const oneWay=new Set(['s77']); // The Left Hand also comes from Ultra Pride, with any character.
 function expand(raw){
   const d=new Set(raw);
   for(const k of raw){
     if(quests.has(k))d.add(quests.get(k));
     // This tracker logs Hard by default. Collection IDs never enter these rules.
     if(!oneWay.has(k))for(const m of requirements.get(k)||[])d.add(m);
     if(k==='s404')d.add(heart);
   }
   for(const [id,keys] of requirements)if(keys.every(k=>d.has(k)))d.add(id);
   for(const [hard,base] of lower)if(d.has(hard))d.add(base);
   chars.forEach((c,i)=>{
     if(unlocks[i]&&(bossOrder.some(b=>d.has(mark(c,b)))||ids[i][12]&&d.has('s'+ids[i][12])))d.add('s'+unlocks[i]);
   });
   return d;
 }
 // Remove obsolete supporting aliases as a unit. Retain all other group members.
 function write(f,key,on){
   const set=new Set(f.done);
   if(quests.has(key)){
     set.delete(key);set.delete(quests.get(key));
     if(on)set.add(key[0]==='q'?key:quests.get(key));
   }else if(key.startsWith('m:')||requirements.has(key)&&!(on&&oneWay.has(key))){
     const keys=requirements.get(key)||[key];
     if(on)for(const m of keys)set.add(m);
     else{
       if(keys.length>1)throw Error('Choose a specific mark to correct');
       const m=keys[0];
       for(const source of rewards.get(m)||[]){
         if(oneWay.has(source)&&source!==key)continue;
         if(set.delete(source))for(const other of requirements.get(source))if(other!==m)set.add(other);
       }
       if(m===heart)set.delete('s404');
       set.delete(m);
     }
   }else{
     if(key==='s404'&&(on||set.has(key)))set.add(heart);
     if(on)set.add(key);else set.delete(key);
   }
   f.done=[...set];
 }
 const counters=[['heart','moms_heart',11],['isaac','isaac',5],['satan','satan',5],['hush','hush',3]];
 function counts(f,d=expand(f.done),marksOnly=false){
   const c={...f.c};
   for(const [k,b,limit] of counters){
     const floor=k==='heart'?(d.has('s34')?11:d.has('s32')||d.has('s234')?10:d.has('s81')?1:0):
       k==='hush'?(d.has('s407')?3:d.has('s320')||d.has('hush1')?1:0):
       k==='isaac'&&d.has('s57')||k==='satan'&&d.has('s78')?5:k==='satan'&&d.has('s3')?1:0;
     const n=Math.max(marksOnly?0:floor,chars.reduce((s,ch)=>s+Number(d.has(mark(ch,b))),0));
     if(n)c[k]=Math.max(c[k]||0,Math.min(limit,n));
   }
   return c;
 }
 const editable=k=>quests.has(k)||requirements.get(k)?.length===1||k?.startsWith('m:');
 return {requirements,rewards,quests,lower,oneWay,expand,write,counts,editable};
}
if(typeof module!=='undefined')module.exports=createLinks;
else root.createLinks=createLinks;
})(globalThis);
