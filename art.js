const paths={
  next:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  plan:'M9 5h11M9 12h11M9 19h11M3 5l1 1 2-3M3 12l1 1 2-3M3 19l1 1 2-3',
  marks:'M3 4l5 2 11 12-2 2L5 8zM15 20l5-5m-2 3 3 3M5 18l-2 3m1-6 5 5M14 9l2-3 5-2-2 5-3 3M6 17l3-3',
  challenges:'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2q0 5 5 5M17 5h4v2q0 5-5 5M12 14v6m-5 1h10',
  secrets:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  items:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M8 5l9 5',
  guide:'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  sync:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  undo:'M9 4L3 10l6 6M3 10h11q7 0 7 9',
  time:'M12 3a9 9 0 1 0 .01 0M12 7v5l4 2',
  check:'M4 12l5 5L20 6',
  plus:'M12 5v14M5 12h14', close:'M5 5l14 14M19 5 5 19',
  daily:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5',
  knobs:'M3 7h3m5 0h10M3 17h10m5 0h3M6 5h5v4H6zm7 10h5v4h-5z',
  focus:'M12 3a9 9 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 11v2',
  list:'M4 6h2m4 0h10M4 12h2m4 0h10M4 18h2m4 0h10',
  search:'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
  routes:'M4 6a2 2 0 1 0 .01 0M20 14a2 2 0 1 0 .01 0M6 8h8a2 2 0 0 1 0 4h-4a2 2 0 0 0 0 4h8',
  edit:'M4 16 16 4l4 4L8 20H4zM14 6l4 4',
  star:'M12 2l3 7h7l-6 5 2 7-6-4-6 4 2-7-6-5h7z',
  arrow:'M4 12h15m-6-6 6 6-6 6',
  play:'M7 4l12 8-12 8z',save:'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6'
};
function icon(k){return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[k]||paths.star)+'"/></svg>'}
// Small route symbols, one per goal.
const bossSprite={mom:'door',moms_heart:'heart',boss_rush:'hourglass',hush:'moon',isaac:'wings',blue_baby:'gem',satan:'flame',lamb:'horns',
  mega_satan:'skull',delirium:'star',mother:'blade',beast:'crown',greed:'coin',ultra:'coin'};
// The same symbols for the end boss a challenge names.
const goalSprite={Mom:'door',Heart:'heart',Isaac:'wings',Satan:'flame','???':'gem','Mega Satan':'skull',Mother:'blade'};
const extraSprites={
 door:['....xxxxx....','..xxbbbbbxx..','.xbbxxxxxbsx.','.xbxootooxsx.','.xbxootooxsx.','.xbxootooxsx.','.xbxootooxsx.','.xbxootogxsx.','.xbxootooxsx.','.xbxootooxsx.','.xbxootooxsx.','.xxxxxxxxxxx.'],
 hourglass:['..xxxxxxxxx..','..xgggggoox..','..xxxxxxxxx..','...xwwwwbx...','...xyyyyox...','....xyyox....','.....xyx.....','....xwybx....','...xwwywbx...','...xyyyyox...','..xxxxxxxxx..','..xgggggoox..','..xxxxxxxxx..'],
 moon:['.....xxxx....','...xxaaax....','..xaaavxx....','.xaaavx......','.xaavx.......','xaaavx.......','xaaavx.......','xaaavx.....x.','.xaavvx...xx.','.xvaavvxxxvx.','..xvvvvvvvx..','...xxvvvxx...','.....xxx.....'],
 flame:['......x......','.....xrx.....','.....xrrx....','....xrrrx.x..','..x.xrorrxrx.','.xrxrroorrrx.','.xrrrogoorrx.','xrrroggyorrrx','xrroggyyoorrx','xrrogywyyorrx','.xroywwyyorx.','..xogywwgox..','...xxxxxxx...'],
 horns:['.xx.......xx.','xoox.....xoox','xoxx.xxx.xxox','xox.xwwwx.xox','.xoxwwwwwxox.','..xxwwwwwxx..','...xrwwwrx...','...xwwwwwx...','....xwwwx....','....xpppx....','.....xxx.....']
};
const sprites={
 skull:['......g......','.g...ggg...g.','.ggggwrwgggg.','..ogggggggo..','..xxxxxxxxx..','.xwwwwwwwwbx.','xwwwbbbbbbbsx','xwbbxxbxxbbsx','xwbxxxbxxxbsx','xbbsxsbxsbsbx','.xbbbbxbbbsx.','..xxbbbbbx...','...xbxbxbx...','...xxxxxxx...'],
 heart:['..xxx...xxx..','.xpppx.xpppx.','xpwpppxpprrrx','xpwprrprrrrdx','xpprrrrrrrrdx','xprrrrrrrrddx','.xrrrrrrrddx.','..xrrrrrddx..','...xrrrddx...','....xrddx....','.....xdx.....','......x......'],
 cup:['..xxxxxxxxx..','..xwwwggggx..','xxxygggggoxxx','xyxygggggoxgx','xgxgggwggoxox','.xoxggggoxtx.','..xxxggoxxx..','.....xgx.....','.....xox.....','....xggox....','..xxxyggxxx..','..xggggggox..','..xxxxxxxxx..'],
 key:['.......xxxx..','......xavvvx.','.....xawvvvlx','.....xavxxvlx','.....xavxxvlx','.....xlvvvlx.','....xavxxxx..','...xavx......','..xavllx.....','.xavxxxx.....','xavlx........','xlllx........','.xxx.........'],
 box:['..xxxxxxxxx..','.xcwwwccccux.','xcccunnnuuuux','xcunnncnnnnux','xcunnncnnnnux','xxxxxxxxxxxxx','xcccxyggxcuux','xuunnxgxnnnux','xcunnxxxnnnux','xcunnncnnnnux','xcuuuucuuuuux','.xxxxxxxxxxx.'],
 die:['...xxxxxxxx..','..xppppppprx.','.xpwwrrrrrrdx','xprrrrrrrrrdx','xprwwrrrwwrdx','xprwwrrrwwrdx','xprrrrrrrrrdx','xprrrwwrrrrdx','xprrrrrrrrrdx','xprwwrrrwwrdx','xprwwrrrwwrdx','xrrrrrrrrrrdx','.xdddddddddx.','..xxxxxxxxx..'],
 blade:['..........xx.','.........xwx.','........xwbx.','.......xwbsx.','......xwbsx..','.....xwbsx...','....xwbsx....','..xxwbsx.....','..xogxx......','...xogx......','..xoxxxx.....','.xox.........','.xx..........'],
 wings:['x...........x','xwx.......xwx','xwwx.....xwwx','xbwwx...xwwbx','.xbwwx.xwwbx.','.xxwwx.xwwxx.','..xbwxgxwbx..','...xxgggxx...','....xgygx....','.....xgx.....','......x......'],
 bat:['....x...x....','x..xrx.xrx..x','xx.xlllllx.xx','xlxxvvvvvxxlx','xlllxlllxlllx','xlxlrlllrllxl','xxxlrlllrllxx','.xxlllllllxx.','...xxlllxx...','....xlllx....','...xlxlxlx...','...xx...xx...'],
 coin:['....xxxxx....','..xxgyyggxx..','.xyywgggogox.','.xwggoogogox.','xyggogygogotx','xyggogygogotx','xgggogygogotx','xgggogygogotx','.xogggoogotx.','.xoggooggotx.','..xxoooootx..','....xxxxx....'],
 gem:['.....xx.....','....xccx....','...xcwwux...','..xcwwwuux..','.xcwcccunux.','xcwcccunnnux','.xcwccunnux.','..xccunnux..','...xcunux...','....xaux....','.....xx.....'],
 star:['......x......','.....xgx.....','.....xyx.....','....xyggx....','xxxxyygggxxxx','xywwggggggoox','.xyggggggoox.','..xgggggoox..','...xggggox...','..xgggggoox..','..xggoxggox..','.xgoxx.xxgox.','.xxx.....xxx.'],
 book:['..xxxxxxxxxx.','.xavvvvvvvlx.','xvlllllllllx.','xvlvvvgvvvlx.','xvlvvgggvvlx.','xvlvvvgvvvlx.','xvlvvvgvvvlx.','xvlllllllllx.','xvxxxxxxxxxx.','xlxwwwwwwwbx.','xllbbbbbbbsx.','.xxxxxxxxxxx.'],
 person:['....xxxxx....','...xavvvlx...','..xawvvvvlx..','..xawvvvvlx..','..xavvvvvlx..','...xvvvvlx...','....xxxxx....','..xxavvvlxx..','.xawvvvvvvlx.','.xavvvvvvvlx.','.xvvvvvvvvlx.','.xxxxxxxxxxx.'],
 crown:['.....x.x.....','x...xgxgx...x','xgx.xgygx.xgx','xygxgggggxgyx','xyggggrggggox','.xyggrrrggox.','.xogggggggox.','..xooooooox..','..xygggggox..','..xxxxxxxxx..']
};
const palette={x:'0b0917',a:'e2c6ff',v:'ae80ff',l:'613c9e',w:'fffbea',b:'ddd5dc',s:'98879e',g:'ffbd37',o:'ce6820',y:'ffe783',t:'8c4026',r:'f04462',p:'ff99ac',d:'a82645',c:'70e1ef',u:'358fac',n:'32436a'};
function sprite(k){
 const rows=sprites[k]||extraSprites[k]||sprites.gem;
 const colors={};rows.forEach((s,y)=>[...s].forEach((ch,x)=>{if(ch!=='.')colors[ch]=(colors[ch]||'')+'M'+x+' '+y+'h1v1h-1z'}));
 return '<svg class="pixel" aria-hidden="true" shape-rendering="crispEdges" viewBox="0 0 13 '+rows.length+'">'+Object.entries(colors).map(([k,path])=>'<path fill="#'+palette[k]+'" d="'+path+'"/>').join('')+'</svg>';
}
