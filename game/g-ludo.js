/* Ludo for 2 to 4 players. Each token's position counts steps from its own start square:
   -1 in the yard, 0-50 on the shared 52-square track, 51-55 the home column, 56 home. */
(()=>{
const CN=['Red','Green','Gold','Blue'],HEX=['#d9452b','#2f9e5b','#f2b705','#2f6fd6'];
const SAFE=new Set([0,8,13,21,26,34,39,47]);
/* the 52 track cells as [row,col], starting at Red's start square and going clockwise */
const TRACK=(()=>{const t=[],seg=(r0,c0,r1,c1)=>{const dr=Math.sign(r1-r0),dc=Math.sign(c1-c0);let r=r0,c=c0;for(;;){t.push([r,c]);if(r===r1&&c===c1)break;r+=dr;c+=dc}};
 seg(6,1,6,5);seg(5,6,0,6);seg(0,7,0,8);seg(1,8,5,8);seg(6,9,6,14);seg(7,14,8,14);seg(8,13,8,9);seg(9,8,14,8);seg(14,7,14,6);seg(13,6,9,6);seg(8,5,8,0);seg(7,0,6,0);return t})();
const HOME=[[[7,1],[7,2],[7,3],[7,4],[7,5]],[[1,7],[2,7],[3,7],[4,7],[5,7]],[[7,13],[7,12],[7,11],[7,10],[7,9]],[[13,7],[12,7],[11,7],[10,7],[9,7]]];
const YARD=[[0,0],[0,9],[9,9],[9,0]],FIN=[[7,6.35],[6.35,7],[7,7.65],[7.65,7]];
const abs=(col,p)=>(col*13+p)%52;
const COLS_FOR={2:[0,2],3:[0,1,2],4:[0,1,2,3]};
const colsFor=(n,c)=>COLS_FOR[n].map(k=>(k+(c|0))%4);

function setup(n,o){
 o=o||{};const R={exit:!!o.exit,star:!!o.star,quick:!!o.quick};
 const tm=[0,10,20].includes(+o.timer)?+o.timer:0;
 const c0=[0,1,2,3].includes(+o.col)?+o.col:0;
 const gs={n,R,tm,cl:colsFor(n,c0),tk:Array.from({length:n},()=>[R.quick?0:-1,-1,-1,-1]),cur:0,die:0,rolled:false,six:0,mv:[],done:[],phase:'play',last:null,k:0};
 return{gs,priv:{},log:'@0 rolls first. Roll a '+(R.exit?'1 or 6':'6')+' to bring a token out.'};
}
function legal(gs,s,d){const r=[],R=gs.R||{};gs.tk[s].forEach((p,i)=>{if(p===-1){if(d===6||(R.exit&&d===1))r.push(i)}else if(p<56&&p+d<=56)r.push(i)});return r}
function nextSeat(gs){gs.six=0;gs.rolled=false;gs.mv=[];if(gs.phase!=='play')return;let i=gs.cur;for(let k=0;k<gs.n;k++){i=(i+1)%gs.n;if(!gs.done.includes(i)){gs.cur=i;return}}}
function move(gs,s,t){
 const d=gs.die,from=gs.tk[s][t],to=from===-1?0:from+d,col=gs.cl[s];let log='',caps=[];
 gs.tk[s][t]=to;
 if(to<=50){const A=abs(col,to);
  if(!SAFE.has(A))for(let o=0;o<gs.n;o++){if(o===s)continue;const here=gs.tk[o].map((q,j)=>q>=0&&q<=50&&abs(gs.cl[o],q)===A?j:-1).filter(j=>j>=0);
   if(here.length===1){gs.tk[o][here[0]]=-1;caps.push(o)}}}
 gs.last={s,t,from,to,cap:caps,k:++gs.k};
 log=from===-1?'@'+s+' brings a token out.':to===56?'@'+s+' gets a token home!':'@'+s+' moves '+d+'.';
 if(caps.length)log+=' '+caps.map(o=>'@'+o).join(' and ')+' sent back to the yard!';
 if(gs.tk[s].every(p=>p===56)){gs.done.push(s);log+=' @'+s+' has finished, place '+gs.done.length+'!';
  if(gs.done.length>=gs.n-1){for(let i=0;i<gs.n;i++)if(!gs.done.includes(i))gs.done.push(i);gs.phase='over';gs.mv=[];return log}
  nextSeat(gs);return log}
 const star=(gs.R||{}).star&&to<=50&&[8,21,34,47].includes(abs(col,to));if(star)log+=' Lucky star!';
 const again=(d===6&&gs.six<3)||caps.length||to===56||star;
 if(again){gs.rolled=false;gs.mv=[];log+=' Roll again.'}else nextSeat(gs);
 return log;
}
function act(gs,P,s,a){
 if(gs.phase!=='play')return'The game is over';
 if(s!==gs.cur)return'Not your turn';
 if(a.t==='roll'){
  if(gs.rolled)return'Move a token first';
  const d=1+(Math.random()*6|0);gs.die=d;gs.k++;
  if(d===6)gs.six++;else gs.six=0;
  if(gs.six===3){const l='@'+s+' rolls a third 6 in a row and loses the turn.';nextSeat(gs);return{gs,log:l}}
  const mv=legal(gs,s,d);
  if(!mv.length){if(d===6){gs.rolled=false;return{gs,log:'@'+s+' rolls 6 but has no move. Roll again.'}}const l='@'+s+' rolls '+d+': no move.';nextSeat(gs);gs.die=d;return{gs,log:l}}
  const same=mv.every(i=>gs.tk[s][i]===gs.tk[s][mv[0]]);
  if(same){const l='@'+s+' rolls '+d+'. '+move(gs,s,mv[0]);return{gs,log:l}}
  gs.rolled=true;gs.mv=mv;return{gs,log:'@'+s+' rolls '+d+'. Pick a token.'};
 }
 if(a.t==='move'){
  if(!gs.rolled)return'Roll first';
  if(!gs.mv.includes(a.i))return'That token can\'t move '+gs.die;
  return{gs,log:move(gs,s,a.i)};
 }
 return'Unknown move';
}
const turn=gs=>gs.phase==='play'?gs.cur:-1;
function bot(gs,P,s){
 if(gs.phase!=='play'||s!==gs.cur)return null;
 if(!gs.rolled)return{t:'roll'};
 const col=gs.cl[s],d=gs.die;
 const danger=A=>{if(SAFE.has(A))return false;for(let o=0;o<gs.n;o++){if(o===s)continue;for(const q of gs.tk[o]){if(q<0||q>50)continue;const B=abs(gs.cl[o],q);const gap=(A-B+52)%52;if(gap>=1&&gap<=6)return true}}return false};
 let best=gs.mv[0],bs=-1e9;
 for(const i of gs.mv){const p=gs.tk[s][i],to=p===-1?0:p+d;let sc=to*.1;
  if(p===-1)sc+=30;if(to===56)sc+=45;else if(to>50)sc+=22;
  if(to<=50){const A=abs(col,to);for(let o=0;o<gs.n;o++){if(o===s)continue;const n=gs.tk[o].filter(q=>q>=0&&q<=50&&abs(gs.cl[o],q)===A).length;if(n===1&&!SAFE.has(A))sc+=55}
   if(SAFE.has(A))sc+=12;if(danger(A))sc-=22}
  if(p>=0&&p<=50&&danger(abs(col,p)))sc+=14;
  if(sc>bs){bs=sc;best=i}}
 return{t:'move',i:best};
}

/* ---------- view ---------- */
const PIPS={1:[[50,50]],2:[[28,28],[72,72]],3:[[28,28],[50,50],[72,72]],4:[[28,28],[72,28],[28,72],[72,72]],5:[[28,28],[72,28],[50,50],[28,72],[72,72]],6:[[28,24],[72,24],[28,50],[72,50],[28,76],[72,76]]};
const die=(v,c)=>`<svg viewBox="0 0 100 100" class="die"><rect x="4" y="4" width="92" height="92" rx="20" fill="#fff8ec" stroke="${c||'#3a1e10'}" stroke-width="6"/>${(PIPS[v]||[]).map(([x,y])=>`<circle cx="${x}" cy="${y}" r="9" fill="#3a1e10"/>`).join('')}</svg>`;
const LIGHT=['#f58a72','#62cf8c','#ffd84f','#6a9ff2'],DARK=['#8f2414','#18603a','#a87b00','#1a4490'];
const PIN=c=>`<ellipse class="ring" cy=".36" rx=".5" ry=".2"/><g class="pin"><ellipse cy=".38" rx=".36" ry=".12" fill="#0007"/>`+
 `<path d="M-.36 .32C-.36 .13-.19 .05-.14-.05L.14-.05C.19 .05 .36 .13 .36 .32C.22 .42-.22 .42-.36 .32Z" fill="url(#pb${c})" stroke="${DARK[c]}" stroke-width=".045"/>`+
 `<ellipse cy="-.07" rx=".2" ry=".075" fill="url(#pb${c})" stroke="${DARK[c]}" stroke-width=".04"/>`+
 `<circle cy="-.31" r=".23" fill="url(#ph${c})" stroke="${DARK[c]}" stroke-width=".045"/><ellipse cx="-.08" cy="-.4" rx=".07" ry=".05" fill="#fff" opacity=".75"/></g>`;
/* the board turns so the player looking at it sits bottom-left */
let ROT=0;
const rotPt=(x,y)=>{for(let q=0;q<ROT;q++){const t=x;x=15-y;y=t}return[x,y]};
const corner=col=>(col+ROT)%4;   /* 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left */
function boardSVG(){
 let s='<defs>'+HEX.map((h,i)=>`<linearGradient id="pb${i}" x1="0" x2="1"><stop offset="0" stop-color="${LIGHT[i]}"/><stop offset=".5" stop-color="${h}"/><stop offset="1" stop-color="${DARK[i]}"/></linearGradient><radialGradient id="ph${i}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${LIGHT[i]}"/><stop offset=".45" stop-color="${h}"/><stop offset="1" stop-color="${DARK[i]}"/></radialGradient>`).join('')+'</defs>';
 const cell=(r,c,f)=>`<rect x="${c}" y="${r}" width="1" height="1" fill="${f}" stroke="#b9ab98" stroke-width=".035"/>`;
 let b='';
 TRACK.forEach(([r,c],i)=>{const st=[0,13,26,39].indexOf(i);b+=cell(r,c,st>=0?HEX[st]:'#fffdf8');
  if(SAFE.has(i)&&st<0)b+=`<path transform="translate(${c+.5} ${r+.52}) scale(.036)" d="M0-10l2.9 6 6.6.9-4.8 4.6 1.2 6.5L0 4.9-5.9 8l1.2-6.5-4.8-4.6 6.6-.9z" fill="#fff" stroke="#8a7a66" stroke-width="1.1" stroke-linejoin="round"/>`;
  if(st>=0)b+=`<path transform="translate(${c+.5} ${r+.52}) scale(.03)" d="M0-10l2.9 6 6.6.9-4.8 4.6 1.2 6.5L0 4.9-5.9 8l1.2-6.5-4.8-4.6 6.6-.9z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" opacity=".9"/>`});
 HOME.forEach((h,k)=>h.forEach(([r,c])=>b+=cell(r,c,HEX[k])));
 /* entry arrows: the last shared square before each colour's home column */
 for(let k=0;k<4;k++){const[r,c]=TRACK[abs(k,50)],[hr,hc]=HOME[k][0],dx=hc-c,dy=hr-r,ang=Math.atan2(dy,dx)*180/Math.PI;
  b+=`<g transform="translate(${c+.5} ${r+.5}) rotate(${ang})" stroke="${HEX[k]}" stroke-width=".11" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M-.3 0H.28M.08-.2L.3 0 .08.2"/></g>`}
 YARD.forEach(([r,c],k)=>{b+=`<rect x="${c}" y="${r}" width="6" height="6" fill="${HEX[k]}"/><rect x="${c}" y="${r}" width="6" height="6" fill="url(#yg)"/><rect x="${c+.85}" y="${r+.85}" width="4.3" height="4.3" rx=".55" fill="#fffdf8" stroke="${DARK[k]}" stroke-width=".06"/>`;
  for(const[dy,dx]of[[1.75,1.75],[1.75,4.25],[4.25,1.75],[4.25,4.25]])b+=`<circle cx="${c+dx}" cy="${r+dy}" r=".68" fill="${HEX[k]}"/><circle cx="${c+dx}" cy="${r+dy}" r=".68" fill="none" stroke="${DARK[k]}" stroke-width=".05" opacity=".6"/><circle cx="${c+dx}" cy="${r+dy+.05}" r=".46" fill="#0000001c"/>`});
 b+=`<polygon points="6,6 7.5,7.5 6,9" fill="${HEX[0]}"/><polygon points="6,6 9,6 7.5,7.5" fill="${HEX[1]}"/><polygon points="9,6 9,9 7.5,7.5" fill="${HEX[2]}"/><polygon points="6,9 9,9 7.5,7.5" fill="${HEX[3]}"/><path d="M6 6L9 9M9 6L6 9" stroke="#ffffff55" stroke-width=".04"/>`;
 s=s.replace('</defs>','<radialGradient id="yg" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient></defs>');
 return`<svg viewBox="-.2 -.2 15.4 15.4" class="ludo-b" role="img" aria-label="Ludo board">${s}<rect x="-.2" y="-.2" width="15.4" height="15.4" rx=".35" fill="#fffdf8"/><g transform="rotate(${ROT*90} 7.5 7.5)">${b}</g><g class="toks"></g></svg>`;
}
function spot(gs,s,i,pp){
 const col=gs.cl[s],p=pp==null?gs.tk[s][i]:pp;let x,y,k;
 if(p===-1){const[r,c]=YARD[col];const o=[[1.75,1.75],[1.75,4.25],[4.25,1.75],[4.25,4.25]][i];x=c+o[1];y=r+o[0];k='y'}
 else if(p===56){const[r,c]=FIN[col];x=c+(i-1.5)*.18;y=r+(i-1.5)*.18;k='f'}
 else{const[r,c]=p>50?HOME[col][p-51]:TRACK[abs(col,p)];x=c+.5;y=r+.5;k='t'}
 [x,y]=rotPt(x,y);return[x,y,k];
}
const PAWN=c=>`<svg viewBox="-.6 -.62 1.2 1.12" aria-hidden="true">${PIN(c).replace('<ellipse class="ring" cy=".36" rx=".5" ry=".2"/>','')}</svg>`;
function render(el,gs,x){
 const my=x.my,N=x.names;
 /* whose corner is bottom-left: this player online; on a shared phone, the first person at the table */
 const base=my>=0?my:x.bots?x.bots.findIndex(b=>!b):0;
 ROT=base>=0?(3-gs.cl[base]+4)%4:0;
 const key='ludo2|'+ROT;
 if(el.dataset.k!==key){el.dataset.k=key;el.innerHTML=`<div class="ludo"><div class="lrow lt"><div class="lpc" data-c="0"></div><div class="lpc r" data-c="1"></div></div><div class="ludo-bw">${boardSVG()}</div><div class="lrow lb"><div class="lpc" data-c="3"></div><button type="button" class="ludo-die" aria-label="Die"><svg class="tmr" viewBox="0 0 100 100" aria-hidden="true"></svg><span class="dslot"></span></button><div class="lpc r" data-c="2"></div></div><p class="log"></p><div class="ludo-act"></div></div><div class="ludo-end"></div>`}
 const g=el.querySelector('.toks'),myTurn=my===gs.cur&&gs.phase==='play';
 /* group tokens on the same cell so they sit side by side */
 const pos=[],at={};
 for(let s=0;s<gs.n;s++)for(let i=0;i<4;i++){const[cx,cy,k]=spot(gs,s,i);const key=k==='t'?cx+','+cy:s+'-'+i;(at[key]=at[key]||[]).push(pos.length);pos.push({s,i,cx,cy})}
 for(const k in at){const l=at[k];if(l.length>1)l.forEach((j,n)=>{const a=n/l.length*Math.PI*2;pos[j].cx+=Math.cos(a)*.2;pos[j].cy+=Math.sin(a)*.16;pos[j].sm=1})}
 for(const p of pos)if(gs.tk[p.s][p.i]===56)p.sm=2;
 pos.sort((a,b)=>a.cy-b.cy);   /* pins lower on the board are drawn in front */
 if(g.children.length!==pos.length){g.innerHTML=pos.map(p=>`<g class="tok" data-s="${p.s}" data-i="${p.i}">${PIN(gs.cl[p.s])}</g>`).join('')}
 const els=[...g.children],want=pos.map(p=>els.find(e=>e.dataset.s==p.s&&e.dataset.i==p.i));if(want.some((t,j)=>t!==els[j]))want.forEach(t=>t&&g.appendChild(t));
 const L=gs.last,hop=L&&L.k!==render.lk&&render.lk!=null;render.lk=L?L.k:null;
 const steps=hop&&L.from>=0?L.to-L.from:0,HOP=Math.max(70,Math.min(130,900/(steps||1)));
 clearTimeout(render.ht);(render.hops||[]).forEach(clearTimeout);render.hops=[];
 [...g.children].forEach((t,j)=>{const p=pos.find(q=>q.s==t.dataset.s&&q.i==t.dataset.i);const can=myTurn&&gs.rolled&&gs.mv.includes(p.i)&&p.s===my;
  const fin=`translate(${p.cx}px,${p.cy}px) scale(${p.sm===2?.7:p.sm?.9:1.15})`;
  t.classList.toggle('can',can);t.classList.toggle('mine',p.s===my);
  if(hop&&steps>0&&p.s===L.s&&p.i===L.t){t.classList.add('hop');
   for(let k=1;k<=steps;k++){const[cx,cy]=spot(gs,L.s,L.t,L.from+k);render.hops.push(setTimeout(()=>{t.style.transform=k===steps?fin:`translate(${cx}px,${cy}px) scale(1.15)`;if(k===steps)setTimeout(()=>t.classList.remove('hop'),HOP)},HOP*(k-1)))}}
  else if(hop&&L.cap&&L.cap.includes(p.s)&&steps>0&&t.style.transform!==fin){render.hops.push(setTimeout(()=>{t.style.transform=fin},HOP*steps+150))}
  else t.style.transform=fin});
 /* a card for each player, in the corner of their yard */
 const cards={};for(let s=0;s<gs.n;s++)cards[corner(gs.cl[s])]=s;
 el.querySelectorAll('.lpc').forEach(c=>{const s=cards[+c.dataset.c];
  if(s==null){c.innerHTML='';c.className='lpc'+(c.classList.contains('r')?' r':'')+' none';return}
  const on=s===gs.cur&&gs.phase==='play',home=gs.tk[s].filter(p=>p===56).length;
  c.className='lpc'+(c.classList.contains('r')?' r':'')+(on?' on':'')+(s===my?' me':'');c.style.setProperty('--pc',HEX[gs.cl[s]]);
  c.innerHTML=`<span class="pav">${PAWN(gs.cl[s])}</span><span class="pnm"><b>${s===my&&!x.local?'You':x.esc(N[s])}</b><small>${gs.done.includes(s)?'Place '+(gs.done.indexOf(s)+1):'<i class="hm">'+[0,1,2,3].map(k=>`<i class="${k<home?'in':''}"></i>`).join('')+'</i>'}</small></span>`});
 const dieEl=el.querySelector('.ludo-die'),human=x.bots?!x.bots[gs.cur]:true,canRoll=myTurn&&!gs.rolled;
 dieEl.style.setProperty('--pc',HEX[gs.cl[gs.cur]]);
 dieEl.querySelector('.dslot').innerHTML=gs.die?`<span class="dw${gs.k!==render.k?' roll':''}">${die(gs.die,HEX[gs.cl[gs.cur]])}</span>`:`<span class="dw">${die(6,HEX[gs.cl[gs.cur]])}</span>`;render.k=gs.k;
 dieEl.classList.toggle('tap',canRoll);dieEl.disabled=!canRoll;if(canRoll)dieEl.dataset.a='roll';else delete dieEl.dataset.a;
 dieEl.setAttribute('aria-label',canRoll?'Roll the die':gs.die?'Die shows '+gs.die:'Die');
 /* the thinking time for a person's turn: the ring empties, then the computer moves for them */
 const tk=gs.tm&&gs.phase==='play'&&human?gs.k+'|'+gs.cur+'|'+gs.rolled:'';
 if(tk!==render.tk){render.tk=tk;const r=dieEl.querySelector('.tmr');
  r.innerHTML=tk?`<circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" cx="50" cy="50" r="46" style="animation-duration:${gs.tm}s;stroke:${HEX[gs.cl[gs.cur]]}"/>`:''}
 el.querySelector('.log').innerHTML=x.log;
 let act='';
 if(gs.phase==='play'){
  if(myTurn&&!gs.rolled)act=`<p class="hint go">Your turn: tap the die to roll</p>`;
  else if(myTurn)act=`<p class="hint go">Tap a glowing token to move it ${gs.die}</p>`;
  else act=`<p class="hint">${x.esc(N[gs.cur])} is playing…</p>`;
 }
 el.querySelector('.ludo-act').innerHTML=act;
 el.querySelector('.ludo-end').innerHTML=gs.phase==='over'?`<div class="panel"><h2>${x.esc(N[gs.done[0]])} wins!</h2><ol class="rank">${gs.done.map(s=>`<li><i style="background:${HEX[gs.cl[s]]}"></i>${x.esc(N[s])}</li>`).join('')}</ol>${x.endButtons}</div>`:'';
 el.onclick=e=>{const b=e.target.closest('[data-a]');if(b){x.send({t:b.dataset.a});return}
  const t=e.target.closest('.tok.can');if(t)x.send({t:'move',i:+t.dataset.i})};
}
const RULES=`<p>Get all four of your tokens around the board and into your home triangle.</p>
<ul><li>Roll a <b>6</b> to bring a token out of your yard onto your start square.</li><li>A 6 gives you another roll. Three 6s in a row and you lose the turn.</li>
<li>Land exactly on a lone opponent token to send it back to its yard, and roll again. Tokens on a <b>star</b> or coloured start square are safe, and two tokens of one colour on a square protect each other.</li>
<li>After one lap your tokens turn into your coloured home column. You need the exact number to reach home, and getting a token home earns another roll.</li>
<li>First player with all four tokens home wins; the others play on for the places.</li></ul><p><b>Thinking time:</b> a ring around the die shows the time left to roll or move (10 seconds unless the table chose otherwise). When it runs out, the computer makes the move for you.</p><p><b>Kono twists</b> (optional): leave the yard on a 1 as well as a 6, lucky stars that give a bonus roll, and a quick start with one token already out.</p>`;
(window.GAMES=window.GAMES||{}).ludo={id:'ludo',name:'Ludo',min:2,max:4,bots:true,line:'Race your four tokens home and knock rivals back',
 opts:[{k:'col',label:'Colour of the first player (the host online)',type:'swatch',def:3,choices:[[0,'Red','#d9452b'],[1,'Green','#2f9e5b'],[2,'Gold','#f2b705'],[3,'Blue','#2f6fd6']]},{k:'timer',label:'Thinking time per move',type:'select',def:10,choices:[[10,'10 seconds'],[20,'20 seconds'],[0,'No limit']]},{k:'exit',label:'Leave the yard on a 1 or a 6',type:'bool',def:false},{k:'star',label:'Lucky stars: landing on a star gives a bonus roll',type:'bool',def:false},{k:'quick',label:'Quick start: one token already out',type:'bool',def:false}],
 presets:[['Classic rules',{exit:false,star:false,quick:false},'Roll a 6 to come out.'],['Kono twists',{exit:true,star:true,quick:true},'Out on 1 or 6, lucky stars, quick start.']],
 setup,act,recover:()=>({}),turn,bot,limit:gs=>gs.tm||0,render,rules:RULES,over:gs=>gs.phase==='over',_t:{TRACK,HOME,abs,legal}};
})();
