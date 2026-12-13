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

function setup(n,o){
 o=o||{};const R={exit:!!o.exit,star:!!o.star,quick:!!o.quick};
 const tm=[0,10,20].includes(+o.timer)?+o.timer:0;
 const gs={n,R,tm,cl:COLS_FOR[n],tk:Array.from({length:n},()=>[R.quick?0:-1,-1,-1,-1]),cur:0,die:0,rolled:false,six:0,mv:[],done:[],phase:'play',last:null,k:0};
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
function boardSVG(){
 let s='<defs>'+HEX.map((h,i)=>`<linearGradient id="pb${i}" x1="0" x2="1"><stop offset="0" stop-color="${LIGHT[i]}"/><stop offset=".5" stop-color="${h}"/><stop offset="1" stop-color="${DARK[i]}"/></linearGradient><radialGradient id="ph${i}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${LIGHT[i]}"/><stop offset=".45" stop-color="${h}"/><stop offset="1" stop-color="${DARK[i]}"/></radialGradient>`).join('')+'</defs>';const cell=(r,c,f,extra='')=>`<rect x="${c}" y="${r}" width="1" height="1" fill="${f}" stroke="#7a5a44" stroke-width=".04"${extra}/>`;
 TRACK.forEach(([r,c],i)=>{const st=[0,13,26,39].indexOf(i);s+=cell(r,c,st>=0?HEX[st]:'#fffaf0');
  if(SAFE.has(i)&&st<0)s+=`<path transform="translate(${c+.5} ${r+.5}) scale(.034)" d="M0-10l2.9 6 6.6.9-4.8 4.6 1.2 6.5L0 4.9-5.9 8l1.2-6.5-4.8-4.6 6.6-.9z" fill="#c9a37a"/>`});
 HOME.forEach((h,k)=>h.forEach(([r,c])=>s+=cell(r,c,HEX[k])));
 YARD.forEach(([r,c],k)=>{s+=`<rect x="${c}" y="${r}" width="6" height="6" fill="${HEX[k]}"/><rect x="${c+.7}" y="${r+.7}" width="4.6" height="4.6" rx=".5" fill="#fffaf0"/>`;
  for(const[dy,dx]of[[1.75,1.75],[1.75,4.25],[4.25,1.75],[4.25,4.25]])s+=`<circle cx="${c+dx}" cy="${r+dy}" r=".62" fill="${HEX[k]}" opacity=".28"/>`});
 s+=`<polygon points="6,6 7.5,7.5 6,9" fill="${HEX[0]}"/><polygon points="6,6 9,6 7.5,7.5" fill="${HEX[1]}"/><polygon points="9,6 9,9 7.5,7.5" fill="${HEX[2]}"/><polygon points="6,9 9,9 7.5,7.5" fill="${HEX[3]}"/>`;
 return`<svg viewBox="-.1 -.1 15.2 15.2" class="ludo-b" role="img" aria-label="Ludo board"><rect x="-.1" y="-.1" width="15.2" height="15.2" rx=".4" fill="#5a3320"/>${s}<g class="toks"></g></svg>`;
}
function spot(gs,s,i,pp){
 const col=gs.cl[s],p=pp==null?gs.tk[s][i]:pp;
 if(p===-1){const[r,c]=YARD[col];const o=[[1.75,1.75],[1.75,4.25],[4.25,1.75],[4.25,4.25]][i];return[c+o[1],r+o[0],'y']}
 if(p===56){const[r,c]=FIN[col];return[c+(i-1.5)*.18,r+(i-1.5)*.18,'f']}
 const[r,c]=p>50?HOME[col][p-51]:TRACK[abs(col,p)];return[c+.5,r+.5,'t'];
}
function render(el,gs,x){
 const my=x.my,N=x.names;
 if(el.dataset.k!=='ludo'){el.dataset.k='ludo';el.innerHTML=`<div class="ludo"><div class="ludo-side"><div class="ludo-pl"></div></div><div class="ludo-bw">${boardSVG()}</div><div class="ludo-ctl"><div class="ludo-die"><svg class="tmr" viewBox="0 0 100 100" aria-hidden="true"></svg><div class="dslot"></div></div><p class="log"></p><div class="ludo-act"></div></div></div><div class="ludo-end"></div>`}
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
  const fin=`translate(${p.cx}px,${p.cy}px) scale(${p.sm===2?.7:p.sm?.9:1.12})`;
  t.classList.toggle('can',can);t.classList.toggle('mine',p.s===my);
  if(hop&&steps>0&&p.s===L.s&&p.i===L.t){t.classList.add('hop');
   for(let k=1;k<=steps;k++){const[cx,cy]=spot(gs,L.s,L.t,L.from+k);render.hops.push(setTimeout(()=>{t.style.transform=k===steps?fin:`translate(${cx}px,${cy}px) scale(1.12)`;if(k===steps)setTimeout(()=>t.classList.remove('hop'),HOP)},HOP*(k-1)))}}
  else if(hop&&L.cap&&L.cap.includes(p.s)&&steps>0&&t.style.transform!==fin){render.hops.push(setTimeout(()=>{t.style.transform=fin},HOP*steps+150))}
  else t.style.transform=fin});
 el.querySelector('.ludo-pl').innerHTML=N.map((n,s)=>`<div class="lp${s===gs.cur&&gs.phase==='play'?' on':''}"><i style="background:${HEX[gs.cl[s]]}"></i><b>${x.esc(n)}</b><small>${gs.done.includes(s)?'Place '+(gs.done.indexOf(s)+1):gs.tk[s].filter(p=>p===56).length+'/4 home'}</small></div>`).join('');
 const dieEl=el.querySelector('.ludo-die'),human=x.bots?!x.bots[gs.cur]:true,canRoll=myTurn&&!gs.rolled;
 dieEl.querySelector('.dslot').innerHTML=gs.die?`<div class="dw${gs.k!==render.k?' roll':''}">${die(gs.die,HEX[gs.cl[gs.cur]])}</div>`:'<div class="die-ph"></div>';render.k=gs.k;
 dieEl.classList.toggle('tap',canRoll);if(canRoll)dieEl.dataset.a='roll';else delete dieEl.dataset.a;
 /* the thinking time for a person's turn: the ring empties, then the computer moves for them */
 const tk=gs.tm&&gs.phase==='play'&&human?gs.k+'|'+gs.cur+'|'+gs.rolled:'';
 if(tk!==render.tk){render.tk=tk;const r=dieEl.querySelector('.tmr');
  r.innerHTML=tk?`<circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" cx="50" cy="50" r="46" style="animation-duration:${gs.tm}s;stroke:${HEX[gs.cl[gs.cur]]}"/>`:''}
 el.querySelector('.log').innerHTML=x.log;
 let act='';
 if(gs.phase==='play'){
  if(myTurn&&!gs.rolled)act=`<button class="btn acc big" data-a="roll">Roll the die</button>`+(gs.tm?`<p class="hint">${gs.tm} seconds per move</p>`:'');
  else if(myTurn)act=`<p class="hint">Tap a glowing ${CN[gs.cl[my]].toLowerCase()} token to move it ${gs.die}.</p>`;
  else act=`<p class="hint">${x.esc(N[gs.cur])} (${CN[gs.cl[gs.cur]]}) is playing…</p>`;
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
 opts:[{k:'timer',label:'Thinking time per move',type:'select',def:10,choices:[[10,'10 seconds'],[20,'20 seconds'],[0,'No limit']]},{k:'exit',label:'Leave the yard on a 1 or a 6',type:'bool',def:false},{k:'star',label:'Lucky stars: landing on a star gives a bonus roll',type:'bool',def:false},{k:'quick',label:'Quick start: one token already out',type:'bool',def:false}],
 presets:[['Classic rules',{exit:false,star:false,quick:false}],['Kono twists',{exit:true,star:true,quick:true}]],
 setup,act,recover:()=>({}),turn,bot,limit:gs=>gs.tm||0,render,rules:RULES,over:gs=>gs.phase==='over',_t:{TRACK,HOME,abs,legal}};
})();
