'use strict';
/* Kono Club hub: home screen, game setup, and tables.
   Online tables: one player hosts. The host keeps the true game state and shares it through its presence
   in a room named after the table code; other players put their moves in their own presence, the host
   applies them in order and shares the new state. If the host leaves, the next seated player takes over. */
{
const GAMES=window.GAMES||{},ORDER=['cards','ludo','dice','dare'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const clone=o=>JSON.parse(JSON.stringify(o));
const store={get(k,d){try{const v=localStorage.getItem('kc.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('kc.'+k,JSON.stringify(v))}catch(e){}}};
const ses={get(k){try{return sessionStorage.getItem('kc.'+k)}catch(e){return null}},set(k,v){try{v==null?sessionStorage.removeItem('kc.'+k):sessionStorage.setItem('kc.'+k,v)}catch(e){}}};
const rid=(n,a='abcdefghjkmnpqrstuvwxyz23456789')=>{let s='';for(let i=0;i<n;i++)s+=a[Math.random()*a.length|0];return s};
const BADCH=new RegExp('['+[[0,31],[127,159],[8203,8207],[8232,8238],[8288,8303],[65279,65279]].map(([a,b])=>String.fromCharCode(a)+'-'+String.fromCharCode(b)).join('')+']','g');
const clean=s=>String(s||'').replace(BADCH,'').trim().slice(0,16);
const BOTN=['Awa','Moussa','Fanta','Issa','Salif','Mariam','Ousmane','Aminata','Karim','Rokia','Yacouba','Djeneba'];
const PID=/^[a-z][a-z0-9]{5,23}$/;
let pid=ses.get('pid');if(!pid||!PID.test(pid)){pid='p'+rid(9);ses.set('pid',pid)}  /* ids are object keys in the shared state: they must start with a letter */
const me={pid,name:clean(store.get('name',''))};
const TABLE_ACTS=['start','again','lobby','kick','bot','opts','stand'];

/* ---------------- sound ---------------- */
const SFX={c:null,mute:!!store.get('mute',false)};
function au(){if(!SFX.c){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;try{SFX.c=new A()}catch(e){return null}}if(SFX.c.state==='suspended')SFX.c.resume().catch(()=>{});return SFX.c}
function tone(f,d,type,v,slide,dl){const c=au();if(!c)return;const t=c.currentTime+(dl||0),o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(40,f+slide),t+d);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v||.12,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(c.destination);o.start(t);o.stop(t+d+.03)}
function noise(d,v,dl,fq){const c=au();if(!c)return;const t=c.currentTime+(dl||0),b=c.createBuffer(1,Math.ceil(c.sampleRate*d),c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length);
 const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=fq||2000;g.gain.value=v||.15;s.connect(f).connect(g).connect(c.destination);s.start(t)}
const PLAY={card:()=>{noise(.09,.22,0,2600);tone(520,.07,'triangle',.06)},draw:()=>noise(.14,.16,0,1300),dice:()=>{for(let i=0;i<6;i++)noise(.035,.2,i*.055,2400+i*200)},
 win:()=>[523,659,784,1046].forEach((f,i)=>tone(f,.28,'triangle',.13,0,i*.11)),bad:()=>tone(320,.32,'sawtooth',.07,-170),call:()=>{tone(880,.12,'square',.06);tone(1175,.2,'square',.06,0,.11)},
 flip:()=>tone(420,.16,'triangle',.1,320),turn:()=>{tone(660,.09,'sine',.1);tone(990,.14,'sine',.1,0,.09)},tick:()=>tone(700,.05,'sine',.05),move:()=>tone(500,.06,'triangle',.08,120)};
function sfx(k){if(SFX.mute)return;try{(PLAY[k]||PLAY.tick)()}catch(e){}}
const sndOf=m=>/wins|finished|out of cards|gets a token home|Five of a kind!|Bonus/.test(m)?'win':/caught|sent back|challenged|picks up|loses the turn|drinks \d|passes\. −|draws [2468]/.test(m)?'bad':/Last card!/.test(m)?'call':/rolls/.test(m)?'dice':/plays|jumps in/.test(m)?'card':/draws/.test(m)?'draw':/picks (Truth|Dare)|hands the card/.test(m)?'flip':/moves|brings/.test(m)?'move':'tick';
addEventListener('pointerdown',()=>au(),{once:true,capture:true});
function confetti(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const c=document.createElement('canvas'),g=c.getContext('2d'),W=c.width=innerWidth,H2=c.height=innerHeight;c.className='confetti';document.body.appendChild(c);
 const cols=['#f7c815','#d9452b','#2f9e5b','#2f6fd6','#fff8ec'],P=Array.from({length:140},()=>({x:W/2+(Math.random()-.5)*W*.3,y:H2*.35,vx:(Math.random()-.5)*14,vy:-Math.random()*16-4,r:Math.random()*6.3,s:5+Math.random()*7,c:cols[Math.random()*5|0]}));
 const t0=performance.now();(function f(t){g.clearRect(0,0,W,H2);for(const p of P){p.vy+=.45;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.r+=.2;g.save();g.translate(p.x,p.y);g.rotate(p.r);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);g.restore()}
  if(t-t0<2600)requestAnimationFrame(f);else c.remove()})(t0);
}
let toastT=0;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2600)}

/* ---------------- transport ---------------- */
const NET={kind:'none',room:null,ok:false,lobby:null};
function roomChan(r,onLost){
 /* keeps this page's whole presence object, sends it as one patch, and sends it again if the platform refused it */
 let fn=()=>{},mine={},sent='',rt=0,dead=false;const known=new Set();
 const un=r.onPeers(()=>fn(),e=>{dead=true;console.warn('room lost',e&&e.code);if(onLost)onLost(e)});
 const push=()=>{clearTimeout(rt);if(dead)return;const s=JSON.stringify(mine);if(s===sent)return;sent=s;
  const patch={};for(const k of known)patch[k]=k in mine?mine[k]:null;
  r.presence(patch).catch(e=>{console.warn('presence refused',e&&e.code,e&&e.message);if(sent===s)sent='';if(!dead)rt=setTimeout(push,1500)})};
 return{set(p){for(const k in p){known.add(k);if(p[k]==null)delete mine[k];else mine[k]=p[k]}push()},
  peers:()=>r.peers().map(x=>({id:x.peer,me:!!x.sameTab,p:x.presence||{}})),on(f){fn=f},get dead(){return dead},
  leave(){dead=true;clearTimeout(rt);try{un()}catch(e){}if(r.leave)r.leave().catch(()=>{})}};
}
/* the same interface between tabs of one browser, used when the page runs outside Claude */
/* the limits the Claude room puts on a presence object, checked here too so tests between tabs catch them */
function presenceProblem(o){const K=/^[A-Za-z_][A-Za-z0-9_-]*$/;let bad='';
 const walk=(v,d)=>{if(bad)return;if(d>8){bad='too deep';return}if(Array.isArray(v)){v.forEach(x=>walk(x,d+1));return}
  if(v&&typeof v==='object'){for(const k in v){if(!K.test(k)){bad='bad key '+k;return}walk(v[k],d+1)}return}if(typeof v==='string'&&v.length>1000)bad='long string'};
 walk(o,0);if(!bad&&new TextEncoder().encode(JSON.stringify(o)).length>4096)bad='over 4 KiB';return bad}
function bcChan(name){
 const bc=new BroadcastChannel(name),id=rid(8),others=new Map();let mine={},fn=()=>{};
 const send=x=>{try{bc.postMessage(Object.assign({id,p:mine},x))}catch(e){}};
 bc.onmessage=e=>{const m=e.data;if(!m||m.id===id)return;if(m.bye){others.delete(m.id);fn();return}
  const isNew=!others.has(m.id);others.set(m.id,{p:m.p||{},t:Date.now()});if(m.hello||isNew)send();fn()};
 const hb=setInterval(()=>{send();const now=Date.now();let ch=false;for(const[k,v]of others)if(now-v.t>5000){others.delete(k);ch=true}if(ch)fn()},1500);
 send({hello:1});
 return{set(p){const n=Object.assign({},mine);for(const k in p){if(p[k]==null)delete n[k];else n[k]=p[k]}if(JSON.stringify(n)===JSON.stringify(mine))return;const pr=presenceProblem(n);if(pr){console.error('presence would be refused: '+pr);return}mine=n;send();setTimeout(fn)},
  peers:()=>[{id,me:true,p:mine}].concat([...others].map(([k,v])=>({id:k,me:false,p:v.p}))),on(f){fn=f},
  leave(){send({bye:1});clearInterval(hb);bc.close()}};
}
async function initNet(){
 const cu=window.claude&&typeof window.claude.use==='function';
 if(cu){NET.kind='wait';drawNet();
  try{const r=await window.claude.use('room');
   if(r){NET.kind='room';NET.room=r;NET.lobby=roomChan(r);NET.lobby.on(drawOpen);
    r.onConnection(ok=>{NET.ok=ok;drawNet()},()=>{NET.kind='off';drawNet()});setLobby();drawNet();resume();return}}catch(e){}}
 if('BroadcastChannel' in window){NET.kind='bc';NET.ok=true;NET.lobby=bcChan('kc-lobby');NET.lobby.on(drawOpen);setLobby()}else NET.kind='off';
 drawNet();resume();
}
function drawNet(){
 const p=$('#net'),k=NET.kind;let t,c='';
 if(k==='room'){t=NET.ok?'Online':'Reconnecting…';c=NET.ok?'ok':'wait'}else if(k==='wait'){t='Connecting…';c='wait'}else if(k==='bc'){t='This device only';c='wait'}else t='Offline';
 p.className='pill '+c;p.lastElementChild.textContent=t;
 $('#netNote').textContent=k==='room'?'Everyone who opens this page can join a table with its code. Friends need the page shared with them and must be signed in to Claude.':
  k==='bc'?'Online tables only work from the shared Kono Club page in Claude. Here they link tabs of this browser. Playing on one device works everywhere.':
  k==='wait'?'Connecting to the online room…':'Online play is not available here. Play on this device instead.';
}
const canOnline=()=>NET.kind==='room'||NET.kind==='bc';
function setLobby(){
 if(!NET.lobby)return;
 const o=TB&&!TB.local&&TB.isHost&&TB.T&&TB.T.phase==='lobby'?{c:TB.code,g:TB.T.g,n:TB.T.seats.length,m:GAMES[TB.T.g].max}:null;
 NET.lobby.set({pid:me.pid,name:me.name||'Player',open:o});
}
function drawOpen(){
 if(!NET.lobby)return;
 const list=NET.lobby.peers().filter(x=>!x.me&&x.p&&x.p.open&&/^[A-Z0-9]{4}$/.test(x.p.open.c)&&GAMES[x.p.open.g]);
 $('#open').innerHTML=list.length?'<p class="soft" style="width:100%">Open tables right now:</p>'+list.map(x=>{const o=x.p.open;return`<button data-join="${o.c}"><b>${esc(clean(x.p.name)||'Someone')}</b>'s ${esc(GAMES[o.g].name)} · ${+o.n||1}/${+o.m||2} · Join</button>`}).join(''):'';
}

/* ---------------- screens ---------------- */
function show(id){
 $('#home').hidden=id!=='home';$('#setup').hidden=id!=='setup';$('#homeWrap').hidden=id==='table';$('#table').hidden=id!=='table';
 window.scrollTo(0,0);
}
const ART={
 kono:'<img src="icon.svg" alt="">',
 cards:'<svg viewBox="0 0 140 110" aria-hidden="true"><g stroke="#fff8ec" stroke-width="4"><rect x="22" y="22" width="48" height="72" rx="8" fill="#d9452b" transform="rotate(-16 46 58)"/><rect x="46" y="16" width="48" height="72" rx="8" fill="#f2b705"/><rect x="72" y="22" width="48" height="72" rx="8" fill="#2f9e5b" transform="rotate(16 96 58)"/></g><text x="70" y="62" font-size="28" font-weight="800" text-anchor="middle" fill="#3a1e10" font-family="Baloo 2,sans-serif">+2</text></svg>',
 ludo:'<svg viewBox="0 0 110 110" aria-hidden="true"><rect width="110" height="110" rx="12" fill="#fff8ec"/><rect x="4" y="4" width="42" height="42" rx="8" fill="#d9452b"/><rect x="64" y="4" width="42" height="42" rx="8" fill="#2f9e5b"/><rect x="64" y="64" width="42" height="42" rx="8" fill="#f2b705"/><rect x="4" y="64" width="42" height="42" rx="8" fill="#2f6fd6"/><path d="M46 46h18v18H46z" fill="#3a1e10"/><g fill="#fff8ec"><circle cx="25" cy="25" r="9"/><circle cx="85" cy="25" r="9"/><circle cx="85" cy="85" r="9"/><circle cx="25" cy="85" r="9"/></g></svg>',
 dice:'<svg viewBox="0 0 140 110" aria-hidden="true"><g transform="rotate(-12 45 60)"><rect x="12" y="28" width="62" height="62" rx="14" fill="#fff8ec"/><g fill="#3a1e10"><circle cx="28" cy="44" r="6"/><circle cx="58" cy="44" r="6"/><circle cx="43" cy="59" r="6"/><circle cx="28" cy="74" r="6"/><circle cx="58" cy="74" r="6"/></g></g><g transform="rotate(14 96 52)"><rect x="66" y="20" width="58" height="58" rx="13" fill="#fff8ec"/><g fill="#3a1e10"><circle cx="81" cy="35" r="5.5"/><circle cx="109" cy="35" r="5.5"/><circle cx="81" cy="49" r="5.5"/><circle cx="109" cy="49" r="5.5"/><circle cx="81" cy="63" r="5.5"/><circle cx="109" cy="63" r="5.5"/></g></g></svg>',
 dare:'<svg viewBox="0 0 150 110" aria-hidden="true"><path d="M14 18h66a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10H42l-16 14v-14H14A10 10 0 0 1 4 58V28a10 10 0 0 1 10-10z" fill="#2f6fd6" stroke="#fff8ec" stroke-width="4"/><text x="47" y="56" font-size="34" font-weight="800" text-anchor="middle" fill="#fff" font-family="Baloo 2,sans-serif">?</text><path d="M136 36H70a10 10 0 0 0-10 10v30a10 10 0 0 0 10 10h38l16 14V86h12a10 10 0 0 0 10-10V46a10 10 0 0 0-10-10z" fill="#f7c815" stroke="#fff8ec" stroke-width="4"/><text x="103" y="74" font-size="34" font-weight="800" text-anchor="middle" fill="#3a1e10" font-family="Baloo 2,sans-serif">!</text></svg>'
};
function drawTiles(){
 const t=[{id:'kono',name:'Kono',line:'Flap a weaver bird between mud towers',badge:'1 player'}].concat(ORDER.map(id=>{const G=GAMES[id];return{id,name:G.name,line:G.line,badge:G.min===G.max?G.min+' players':(G.min===1?'1':G.min)+'–'+G.max+' players'}}));
 $('#tiles').innerHTML=t.map(g=>`<button class="tile" data-g="${g.id}"><div class="art a-${g.id}">${ART[g.id]}</div><div class="tx"><h2>${g.name}</h2><p>${g.line}</p></div><span class="badge">${g.badge}</span></button>`).join('');
}

/* ---------------- options ---------------- */
function defOpts(G){const o={};for(const d of G.opts||[])o[d.k]=clone(d.def);return o}
function cleanOpts(G,v){const o=defOpts(G);if(!v||typeof v!=='object')return o;
 for(const d of G.opts||[]){const x=v[d.k];
  if(d.type==='select'&&d.choices.some(c=>c[0]===x))o[d.k]=x;
  else if(d.type==='bool')o[d.k]=!!x;
  else if(d.type==='multi'&&Array.isArray(x)){const ok=x.filter(k=>d.choices.some(c=>c[0]===k));if(ok.length)o[d.k]=ok}}
 return o}
function optsHTML(G,o,edit){
 const pre=G.presets?`<div class="opt"><span>Quick setup</span><div class="chips">${G.presets.map((p,i)=>`<button type="button" class="chip pre${preMatch(o,p[1])?' on':''}" data-pre="${i}"${edit?'':' disabled'}>${p[0]}</button>`).join('')}</div></div>`:'';
 return pre+(G.opts||[]).map(d=>{const v=o[d.k];
  if(d.type==='select')return`<label class="opt"><span>${d.label}</span><select data-o="${d.k}"${edit?'':' disabled'}>${d.choices.map(c=>`<option value="${c[0]}"${c[0]===v?' selected':''}>${c[1]}</option>`).join('')}</select></label>`;
  if(d.type==='bool')return`<label class="chk"><input type="checkbox" data-o="${d.k}"${v?' checked':''}${edit?'':' disabled'}>${d.label}</label>`;
  if(d.type==='multi')return`<div class="opt"><span>${d.label}</span><div class="chips">${d.choices.map(c=>`<button type="button" class="chip${v.includes(c[0])?' on':''}" data-m="${d.k}" data-v="${c[0]}"${edit?'':' disabled'} aria-pressed="${v.includes(c[0])}">${c[1]}</button>`).join('')}</div></div>`;
  return''}).join('');
}
function readOpts(root,G,o){
 const n=clone(o);
 root.querySelectorAll('[data-o]').forEach(i=>{const d=G.opts.find(x=>x.k===i.dataset.o);if(!d)return;n[d.k]=d.type==='bool'?i.checked:d.choices.find(c=>String(c[0])===i.value)[0]});
 return n;
}
const isAdult=(G,o)=>G.id==='dare'&&(o.drinks||(o.cats||[]).some(k=>(G.adultKeys||[]).includes(k)));
const preMatch=(o,v)=>Object.keys(v).every(k=>JSON.stringify(o[k])===JSON.stringify(v[k]));

/* ---------------- setup screen (choose online or this device) ---------------- */
let SET=null;
function openSetup(g){
 const G=GAMES[g];
 const saved=store.get('local.'+g,null);
 let pl=Array.isArray(saved)&&saved.length>=G.min&&saved.length<=G.max?saved.map(p=>({name:clean(p.name)||'Player',bot:!!p.bot&&G.bots})):null;
 if(!pl){pl=[{name:me.name||'Player 1'}];while(pl.length<Math.max(2,G.min))pl.push(G.bots?{name:BOTN[pl.length-1],bot:true}:{name:'Player '+(pl.length+1)});if(G.min===1&&G.bots)pl=[{name:me.name||'Player 1'},{name:'Awa',bot:true}]}
 SET={g,pl,opts:cleanOpts(G,store.get('opts.'+g,null)),adult:false};
 drawSetup();show('setup');
}
function drawSetup(){
 const G=GAMES[SET.g],s=SET;
 $('#setup').innerHTML=`<div class="setup"><button class="btn ghost back" data-s="home">‹ All games</button><div><h1>${G.name}</h1><p class="soft" style="font-size:18px;margin-top:6px">${G.line}. ${G.min===1?'1':G.min} to ${G.max} players.</p></div>
 <div class="modes">
  <article class="mode"><h2>Play online with friends</h2><p class="soft">Open a table and share its code. Your friends open Kono Club, type the code and sit at the same table, each on their own phone.</p>
   <button class="btn acc big" data-s="online"${canOnline()?'':' disabled'}>Open a table</button>${canOnline()?'':'<p class="soft small">Online play needs the shared Kono Club page in Claude.</p>'}</article>
  <article class="mode"><h2>Play on this device</h2><p class="soft">${G.hidden?'Pass the phone around: each player sees their own hand behind a cover screen. ':''}${G.bots?'Add computer players to fill seats.':'Everyone shares this screen.'}</p>
   <div class="plist">${s.pl.map((p,i)=>`<div class="prow"><input value="${esc(p.name)}" data-pn="${i}" maxlength="16" aria-label="Player ${i+1} name"${p.bot?' disabled':''}>${G.bots?`<button type="button" class="chip${p.bot?' on':''}" data-pb="${i}" aria-pressed="${!!p.bot}">${p.bot?'Computer':'Person'}</button>`:'<span></span>'}<button type="button" class="btn ghost" data-pr="${i}" aria-label="Remove player ${i+1}"${s.pl.length<=G.min?' disabled':''}>✕</button></div>`).join('')}</div>
   <div class="row" style="justify-content:flex-start">${s.pl.length<G.max?`<button type="button" class="btn" data-s="addp">+ Add player</button>`:''}${G.bots&&s.pl.length<G.max?`<button type="button" class="btn" data-s="addb">+ Add computer</button>`:''}</div>
   <div id="sOpts">${optsHTML(G,s.opts,true)}</div>
   ${isAdult(G,s.opts)?`<div class="warnbox"><label class="chk"><input type="checkbox" id="adult"${s.adult?' checked':''}>Everyone playing is 18 or older${s.opts.drinks?' and of legal drinking age':''}.</label></div>`:''}
   <button class="btn acc big" data-s="local">Start the game</button></article>
 </div>
 <details class="rules"${store.get('seen.'+SET.g,0)?'':' open'}><summary>How to play ${G.name}</summary><div class="rtext">${G.rules}</div></details></div>`;
 store.set('seen.'+SET.g,1);
}
function setupClick(e){
 const b=e.target.closest('button');if(!b||b.disabled)return;const s=SET,G=GAMES[s.g];
 syncSetup();
 if(b.dataset.pre!=null){Object.assign(s.opts,clone(G.presets[+b.dataset.pre][1]));drawSetup();return}
 if(b.dataset.m){const k=b.dataset.m,v=b.dataset.v,l=s.opts[k];const i=l.indexOf(v);if(i>=0){if(l.length>1)l.splice(i,1)}else l.push(v);drawSetup();return}
 if(b.dataset.pb!=null){const p=s.pl[+b.dataset.pb];p.bot=!p.bot;p.name=p.bot?botName(s.pl):(p.name&&!BOTN.includes(p.name)?p.name:'Player '+(+b.dataset.pb+1));drawSetup();return}
 if(b.dataset.pr!=null){s.pl.splice(+b.dataset.pr,1);drawSetup();return}
 const a=b.dataset.s;
 if(a==='home'){show('home');return}
 if(a==='addp'){s.pl.push({name:'Player '+(s.pl.length+1)});drawSetup();return}
 if(a==='addb'){s.pl.push({name:botName(s.pl),bot:true});drawSetup();return}
 if(a==='online'){if(!needName())return;if(isAdult(G,s.opts)&&!s.adult){toast('Confirm that everyone is 18 or older');return}store.set('opts.'+s.g,s.opts);openTable(newCode(),{host:true,g:s.g,opts:s.opts});return}
 if(a==='local'){
  if(isAdult(G,s.opts)&&!s.adult){toast('Confirm that everyone is 18 or older');return}
  if(s.pl.length<G.min){toast('Add more players');return}
  if(!G.bots&&s.pl.length<2){toast('Add another player');return}
  store.set('local.'+s.g,s.pl);store.set('opts.'+s.g,s.opts);startLocal(s.g,s.pl,s.opts);
 }
}
function syncSetup(){
 const r=$('#setup');if(!SET)return;
 r.querySelectorAll('[data-pn]').forEach(i=>{const p=SET.pl[+i.dataset.pn];if(p&&!p.bot)p.name=clean(i.value)||'Player '+(+i.dataset.pn+1)});
 SET.opts=readOpts(r.querySelector('#sOpts')||r,GAMES[SET.g],SET.opts);
 const ad=r.querySelector('#adult');if(ad)SET.adult=ad.checked;
}
function botName(seats){const used=new Set(seats.map(s=>s.name));return BOTN.find(n=>!used.has(n))||'Bot '+(seats.length+1)}
function needName(){
 me.name=clean($('#nm').value);
 if(me.name){store.set('name',me.name);return true}
 show('home');$('#nm').focus();toast('Type your name first, so friends know who you are');return false;
}
const newCode=()=>rid(4,'ABCDEFGHJKMNPQRSTUVWXYZ23456789');

/* ---------------- tables ---------------- */
let TB=null;
function freshTable(g,host,seats,opts){return{g,host,ver:1,phase:'lobby',seats,opts:cleanOpts(GAMES[g],opts),gs:null,ack:{},log:null,err:null}}
function startLocal(g,pl,opts){
 leaveTable(true);
 const seats=pl.map((p,i)=>({pid:'p'+i,name:p.name,bot:p.bot?1:0}));
 TB={local:true,isHost:true,code:'',T:freshTable(g,'local',seats,opts),priv:null,reveal:-1};
 applyAct('local',{t:'start'});show('table');commit();
}
function openTable(code,o){
 leaveTable(true);
 TB={local:false,isHost:!!o.host,code,T:o.host?freshTable(o.g,me.pid,[{pid:me.pid,name:me.name}],o.opts):null,priv:null,n:0,acts:[],seen:{},hbs:{},hb:1,tick:0,t0:Date.now(),ch:null};
 ses.set('table',code);show('table');render();
 setTimeout(()=>{if(TB&&TB.code===code&&!TB.T)render()},10500);
 connectTable(code,0);
}
async function connectTable(code,tries){
 let ch=null,err=null;
 try{ch=NET.kind==='room'?roomChan(await NET.room.join('kc-'+code.toLowerCase()),e=>roomLost(code,e)):NET.kind==='bc'?bcChan('kc-t-'+code):null}catch(e){err=e;ch=null}
 if(!TB||TB.code!==code){if(ch)ch.leave();return}
 if(!ch){
  if(tries<5&&NET.kind==='room'&&!(err&&err.code==='not_permitted')){setTimeout(()=>{if(TB&&TB.code===code&&!TB.ch)connectTable(code,tries+1)},1200*(tries+1));return}
  toast('Could not reach the online room. Try again in a moment.');leaveTable();return}
 if(TB.ch)TB.ch.leave();
 TB.ch=ch;ch.on(onPeers);pub();setLobby();onPeers();
}
function roomLost(code,e){
 if(!TB||TB.code!==code)return;TB.ch=null;
 if(e&&e.code==='not_permitted'){toast('This table is not available to you.');return}
 toast('Reconnecting to the table…');setTimeout(()=>{if(TB&&TB.code===code&&!TB.ch)connectTable(code,0)},800);
}
/* everything this page shares at the table, as one object */
function pub(){
 if(!TB||!TB.ch)return;
 TB.ch.set(TB.isHost?{pid:me.pid,name:me.name,sit:true,hb:TB.hb,st:TB.T,hv:null,acts:null}
  :{pid:me.pid,name:me.name,sit:true,hb:TB.hb,st:null,hv:TB.T?TB.T.ver:0,acts:TB.acts.length?TB.acts:null});
}
/* a player counts as here while their heartbeat keeps changing; a phone that is locked keeps its old one */
function track(ps){
 const now=Date.now();
 for(const x of ps){const p=x.p;if(!p||typeof p.pid!=='string')continue;
  if(TB.hbs[p.pid]!==p.hb||TB.seen[p.pid]==null){TB.hbs[p.pid]=p.hb;TB.seen[p.pid]=now}}
}
function leaveTable(quiet){
 if(!TB)return;const t=TB;TB=null;clearTimeout(t.bt);clearTimeout(t.lt);
 if(t.ch){t.ch.set({st:null,acts:null,sit:false});const c=t.ch;setTimeout(()=>c.leave(),300)}
 ses.set('table',null);setLobby();
 if(!quiet)show('home');
}
/* which of two shared states to follow: the latest handover (ep) first, then the most moves, then the lower host id */
const newer=(a,b)=>(a.ep||0)!==(b.ep||0)?(a.ep||0)>(b.ep||0):a.ver!==b.ver?a.ver>b.ver:a.host<b.host;
function onPeers(){
 if(!TB||!TB.ch)return;
 const ps=TB.ch.peers(),now=Date.now();
 track(ps);
 let best=null;
 for(const x of ps){const p=x.p,st=p&&p.st;
  if(!st||typeof st!=='object'||st.host!==p.pid||!Array.isArray(st.seats)||!GAMES[st.g]||typeof st.ver!=='number')continue;
  if(!best||newer(st,best))best=st}
 if(TB.isHost){
  /* two hosts (one came back after a pause): the newer state wins, ties go to the lower id */
  if(best&&best.host!==me.pid&&newer(best,TB.T)){TB.isHost=false;clearTimeout(TB.bt);clearTimeout(TB.lt);TB.T=clone(best);TB.priv=null;pub();render();toast('Another player is hosting the table now')}
  else hostPeers(ps);
 }else if(best){
  const changed=!TB.T||TB.T.ver!==best.ver||TB.T.host!==best.host;
  TB.T=best;
  const ack=(best.ack||{})[me.pid]||0;if(ack>TB.n)TB.n=ack;TB.acts=TB.acts.filter(a=>a.n>ack);
  pub();
  if(changed)render();
 }
 if(!TB.T||TB.T.phase==='lobby')renderSoon();
}
function hostPeers(ps){
 const T=TB.T,G=GAMES[T.g];let ch=false;
 for(const x of ps){const p=x.p;if(!p||typeof p.pid!=='string'||p.pid===me.pid||p.pid.length>24)continue;
  if(!PID.test(p.pid))continue;
  let si=T.seats.findIndex(s=>s.pid===p.pid);const nm=clean(p.name)||'Player';
  if(si<0&&T.phase==='lobby'&&p.sit&&T.seats.length<G.max&&Date.now()-(TB.seen[p.pid]||0)<9000){T.seats.push({pid:p.pid,name:nm});si=T.seats.length-1;log(T,'@'+si+' joined the table.');ch=true}
  if(si>=0&&!p.sit&&T.phase==='lobby'&&p.pid!==T.host){T.seats.splice(si,1);ch=true;continue}
  if(si>=0&&T.seats[si].name!==nm){T.seats[si].name=nm;ch=true}
  if(Array.isArray(p.acts))for(const a of p.acts.slice(-8)){if(a&&typeof a==='object'&&typeof a.n==='number'&&a.n>(T.ack[p.pid]||0)){T.ack[p.pid]=a.n;applyAct(p.pid,a);ch=true}}
 }
 if(ch)commit();
}
function log(T,m){T.log={m,k:(T.log?T.log.k:0)+1}}
function applyAct(pid,a){
 const T=TB.T,G=GAMES[T.g];if(!a||typeof a.t!=='string')return;
 const si=T.seats.findIndex(s=>s.pid===pid),host=pid===T.host;
 switch(a.t){
  case'kick':{const i=+a.i;if(host&&T.phase==='lobby'&&T.seats[i]&&T.seats[i].pid!==T.host)T.seats.splice(i,1);return}
  case'bot':if(host&&T.phase==='lobby'&&G.bots&&T.seats.length<G.max){T.seats.push({pid:'bot-'+rid(5),name:botName(T.seats),bot:1});log(T,'@'+(T.seats.length-1)+' (computer) joined.')}return;
  case'opts':if(host&&T.phase==='lobby')T.opts=cleanOpts(G,a.v);return;
  case'start':case'again':
   if(host&&(a.t==='start'?T.phase==='lobby':T.phase==='play')&&T.seats.length>=G.min&&(G.bots||T.seats.length>=2)){const r=G.setup(T.seats.length,T.opts);T.gs=r.gs;TB.priv=r.priv;T.phase='play';log(T,r.log||'');if(TB.local)TB.reveal=-1}
   return;
  case'lobby':if(host){T.phase='lobby';T.gs=null;TB.priv=null}return;
  case'stand':if(si>=0&&T.phase==='lobby'&&pid!==T.host)T.seats.splice(si,1);return;
 }
 if(T.phase!=='play'||si<0||!T.gs)return;
 const r=G.act(clone(T.gs),TB.priv,si,a);
 if(typeof r==='string'){T.err={p:pid,m:r,k:(T.err?T.err.k:0)+1};return}
 T.gs=r.gs;if(r.log)log(T,r.log);
}
function commit(){
 const T=TB.T;T.ver++;
 if(!TB.local&&TB.isHost&&TB.ch){pub();const n=JSON.stringify(T).length;if(n>3800)console.warn('table state is large',n)}
 setLobby();render();schedBots();schedLimit();
}
function send(a,as){
 if(!TB||!TB.T)return;
 if(TB.local){
  const T=TB.T,G=GAMES[T.g];let pid=T.host;
  if(!TABLE_ACTS.includes(a.t)){let s=as;
   if(s==null){if(a.t==='catch'){s=T.seats.findIndex((x,i)=>!x.bot&&i!==T.gs.vuln)}else s=TB.view}
   if(s==null||s<0)s=T.seats.findIndex(x=>!x.bot);if(!T.seats[s])return;pid=T.seats[s].pid}
  applyAct(pid,a);commit();return;
 }
 if(TB.isHost){applyAct(me.pid,a);commit();return}
 if(!TB.ch)return;
 a=Object.assign({},a,{n:++TB.n});TB.acts.push(a);TB.acts=TB.acts.slice(-6);
 pub();
}
/* computer players, and stand-ins for players who dropped out mid-game */
function schedBots(){
 if(!TB||!TB.isHost)return;clearTimeout(TB.bt);TB.bt=0;
 const T=TB.T;if(T.phase!=='play'||!T.gs)return;const G=GAMES[T.g];
 const v=T.ver;
 TB.bt=setTimeout(()=>{
  TB&&(TB.bt=0);
  if(!TB||!TB.isHost||TB.T!==T||T.ver!==v||T.phase!=='play')return;
  const now=Date.now(),turn=G.turn(T.gs);
  const order=T.seats.map((s,i)=>i).sort((a,b)=>(b===turn)-(a===turn));
  for(const i of order){const s=T.seats[i];
   const away=!TB.local&&!s.bot&&s.pid!==me.pid&&now-(TB.seen[s.pid]||0)>20000;
   if(!s.bot&&!(away&&i===turn&&(G.bots||G.skipAway)))continue;
   let a=null;try{a=G.bots?G.bot(T.gs,TB.priv,i):G.skipAway}catch(e){console.error('computer player',e)}
   if(!a)continue;
   if(away)log(T,'@'+i+(G.bots?' seems to have left; the computer plays for them.':' seems to have left; their turn is skipped.'));
   const before=T.gs,err=T.err;applyAct(s.pid,a);
   if(T.gs===before&&!TABLE_ACTS.includes(a.t)){T.err=err;continue}   /* refused: let another seat try */
   commit();return}
 },T.seats.some(s=>s.bot)?650+Math.random()*450:1500);
}
/* thinking time: when a person's time for a move runs out, the computer makes it for them */
function schedLimit(){
 if(!TB)return;clearTimeout(TB.lt);TB.lt=0;
 if(!TB.isHost)return;const T=TB.T,G=GAMES[T.g];
 if(T.phase!=='play'||!T.gs||!G.limit||G.over(T.gs))return;
 const sec=G.limit(T.gs),turn=G.turn(T.gs);if(!sec||turn<0||!T.seats[turn]||T.seats[turn].bot)return;
 const v=T.ver;
 TB.lt=setTimeout(()=>{
  if(!TB)return;TB.lt=0;if(!TB.isHost||TB.T!==T||T.ver!==v||T.phase!=='play')return;
  let a=null;try{a=G.bot(T.gs,TB.priv,turn)}catch(e){console.error('time out move',e)}if(!a)return;
  const before=T.gs,err=T.err;applyAct(T.seats[turn].pid,a);if(T.gs===before){T.err=err;return}
  if(T.log)T.log.m='@'+turn+' ran out of time. '+T.log.m;commit()},sec*1000+700);
}
/* the watchdog: every second, keep the table moving */
setInterval(()=>{
 if(!TB)return;
 const now=Date.now(),T=TB.T;
 if(T&&T.ver!==TB.wv){TB.wv=T.ver;TB.wt=now}
 if(TB.local){if(T.phase==='play'&&!TB.bt&&now-TB.wt>2500)schedBots();return}
 if(!TB.ch)return;
 const ps=TB.ch.peers();
 if(++TB.tick%2===0){TB.hb=TB.hb%9999+1;pub()}
 track(ps);
 if(!T)return;
 if(TB.isHost){
  if(T.phase==='lobby'){const n=T.seats.length;T.seats=T.seats.filter(s=>s.bot||s.pid===me.pid||now-(TB.seen[s.pid]||0)<12000);if(T.seats.length!==n)commit()}
  if(T.phase==='play'&&!TB.bt&&now-TB.wt>1500)schedBots();
  hostPeers(ps);
  return}
 /* host gone or frozen? the seated player still here holding the latest state takes over */
 if(now-(TB.seen[T.host]||TB.t0)<8000)return;
 const here=new Map(ps.filter(x=>x.p&&typeof x.p.pid==='string'&&now-(TB.seen[x.p.pid]||0)<8000).map(x=>[x.p.pid,x.p.pid===me.pid?T.ver:+x.p.hv||0]));
 const cand=T.seats.filter(s=>!s.bot&&s.pid!==T.host&&here.has(s.pid)&&here.get(s.pid)>0).sort((a,b)=>here.get(b.pid)-here.get(a.pid)||(a.pid<b.pid?-1:1));
 if(cand.length&&cand[0].pid===me.pid){
  TB.isHost=true;TB.T=clone(T);TB.T.host=me.pid;TB.T.ep=(T.ep||0)+1;TB.priv=TB.T.gs?GAMES[T.g].recover(TB.T.gs):null;log(TB.T,'The host left. @'+TB.T.seats.findIndex(s=>s.pid===me.pid)+' is hosting now.');
  const mine=TB.acts;TB.acts=[];for(const a of mine)applyAct(me.pid,a);   /* moves this player sent that the old host never applied */
  commit();toast('You are hosting the table now')}
},1000);

/* ---------------- table view ---------------- */
let rq=0;
function renderSoon(){if(!rq)rq=requestAnimationFrame(()=>{rq=0;render()})}
function fmtLog(T){if(!T.log)return'';return esc(T.log.m).replace(/@(\d+)/g,(m,i)=>T.seats[+i]?'<b>'+esc(T.seats[+i].name)+'</b>':'someone')}
let lastErr=0;
function render(){
 if(!TB)return;
 const T=TB.T,el=$('#tBody');
 $('#tCode').textContent=TB.local?'':TB.code;$('#tCode').hidden=TB.local;
 if(!T){$('#tName').textContent='Joining…';
  el.innerHTML=Date.now()-TB.t0>10000?`<div class="lobby"><h2>No table ${esc(TB.code)} found</h2><p class="soft">Check the code with your friend. Their page must stay open while you join.</p><div class="row"><button class="btn acc" data-hub="retry">Try again</button><button class="btn" data-hub="leave">Back</button></div></div>`
  :`<div class="lobby"><p class="soft">Looking for table</p><div class="bigcode">${esc(TB.code)}</div><p class="soft">Connecting to your friends…</p></div>`;return}
 const G=GAMES[T.g];$('#tName').textContent=G.name;
 if(T.err&&T.err.k!==lastErr){lastErr=T.err.k;if(TB.local||T.err.p===me.pid)toast(T.err.m)}
 if(T.phase==='lobby'){renderLobby(el,T,G);return}
 let my;
 if(TB.local){
  const humans=T.seats.map((s,i)=>s.bot?-1:i).filter(i=>i>=0),t=G.turn(T.gs);
  if(humans.length===1)my=humans[0];else my=t>=0&&!T.seats[t].bot?t:-1;
  TB.view=my;
  if(G.hidden&&humans.length>1&&my>=0&&TB.reveal!==my){
   el.innerHTML=`<div class="gate"><h2>Pass to ${esc(T.seats[my].name)}</h2><p class="soft">Only ${esc(T.seats[my].name)} should look at the screen now.</p><button class="btn acc big" data-hub="reveal" data-i="${my}">I'm ${esc(T.seats[my].name)}: show my cards</button><p class="log">${fmtLog(T)}</p></div>`;return}
 }else my=T.seats.findIndex(s=>s.pid===me.pid);
 const host=TB.local||TB.isHost;
 const endButtons=host?`<div class="endb"><button class="btn acc" data-hub="again">Play again</button><button class="btn" data-hub="lobby">${TB.local?'Change players':'Back to the table'}</button></div>`:`<p class="soft">Waiting for the host to start another game…</p><button class="btn" data-hub="leave">Leave</button>`;
 let gv=el.querySelector('#gview');
 if(!gv||gv.dataset.g!==T.g){el.innerHTML='<div id="gview"></div><div id="gfoot"></div>';gv=el.querySelector('#gview');gv.dataset.g=T.g}
 const ctx={my,bots:T.seats.map(s=>!!s.bot),names:T.seats.map(s=>s.name+(s.bot?' (cpu)':'')),esc,log:fmtLog(T),isHost:host,local:TB.local,send,endButtons};
 if(T.log&&T.log.k!==TB.logK){if(TB.logK!=null)sfx(sndOf(T.log.m));TB.logK=T.log.k}
 const tn=G.turn(T.gs);if(!TB.local&&tn===my&&my>=0&&TB.lastTurn!==tn+'|'+T.ver&&TB.lastTurn&&TB.lastTurn.split('|')[0]!=String(tn))setTimeout(()=>sfx('turn'),250);TB.lastTurn=tn+'|'+T.ver;
 const ov=!!G.over(T.gs);if(ov&&TB.wasOver===false){confetti();sfx('win')}TB.wasOver=ov;
 try{G.render(gv,T.gs,ctx)}catch(e){console.error(e);gv.innerHTML='<p class="hint">Something went wrong showing this game.</p>'}
 el.querySelector('#gfoot').innerHTML=!TB.local&&my<0?`<p class="hint" style="margin-top:16px">You're watching this game. You'll get a seat at the next one.</p>`:'';
}
function renderLobby(el,T,G){
 const host=TB.isHost,ps=TB.ch?TB.ch.peers():[],here=new Set(ps.map(x=>x.p&&x.p.pid));
 const mySeat=T.seats.findIndex(s=>s.pid===me.pid);
 const key=JSON.stringify([T.ver,[...here].sort(),host]);if(el.dataset.key===key&&el.querySelector('.lobby'))return;el.dataset.key=key;
 el.innerHTML=`<div class="lobby"><p class="soft">Table code</p><div class="bigcode">${esc(TB.code)}</div>
  <div class="row"><button class="btn" data-hub="copy">Copy invite</button></div>
  <p class="soft">Friends open Kono Club, type <b>${esc(TB.code)}</b> under “Join your friends”, and appear here.</p>
  <h2 style="font-size:24px;text-align:left">Players ${T.seats.length}/${G.max}</h2>
  <ul class="seats">${T.seats.map((s,i)=>`<li><i class="${s.bot||here.has(s.pid)?'on':'off'}"></i><b>${esc(s.name)}</b><span>${s.bot?'Computer':s.pid===T.host?'Host':''}${s.pid===me.pid?' · you':''}</span>${host&&s.pid!==T.host?`<button class="btn ghost" data-hub="kick" data-i="${i}" aria-label="Remove ${esc(s.name)}">✕</button>`:''}</li>`).join('')}</ul>
  ${host&&G.bots&&T.seats.length<G.max?'<div class="row"><button class="btn" data-hub="bot">+ Add a computer player</button></div>':''}
  ${(G.opts||[]).length?`<div id="tOpts" style="text-align:left;display:grid;gap:10px">${optsHTML(G,T.opts,host)}</div>`:''}
  ${isAdult(G,T.opts)?'<p class="warnbox">This table has adult content'+(T.opts.drinks?' and drinking':'')+'. Everyone must be 18 or older'+(T.opts.drinks?' and of legal drinking age':'')+'.</p>':''}
  ${host?`<button class="btn acc big" data-hub="start"${T.seats.length>=Math.max(G.min,G.bots?G.min:2)?'':' disabled'}>Start with ${T.seats.length} player${T.seats.length===1?'':'s'}</button>`:`<p class="soft">${mySeat>=0?'You\'re seated. Waiting for the host to start…':'The table is full. You can watch.'}</p>`}
  </div>`;
}
function hubClick(e){
 const b=e.target.closest('[data-hub]');if(b&&!b.disabled){const a=b.dataset.hub;
  if(a==='leave'){leaveTable();return}
  if(a==='retry'){const c=TB.code;openTable(c,{});return}
  if(a==='reveal'){TB.reveal=+b.dataset.i;render();return}
  if(a==='copy'){const G=GAMES[TB.T.g],txt=`Join my ${G.name} table on Kono Club: open the Kono Club page (signed in to Claude), tap Join and enter the code ${TB.code}`;
   (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>toast('Invite copied'),()=>toast('Code: '+TB.code));return}
  if(a==='lobby'&&TB.local){const g=TB.T.g;leaveTable(true);openSetup(g);return}
  if(a==='kick'){send({t:'kick',i:+b.dataset.i});return}
  if(a==='start'&&isAdult(GAMES[TB.T.g],TB.T.opts)&&!TB.adultOk){TB.adultOk=true;toast('Adult content: tap Start again to confirm everyone is 18+');return}
  send({t:a});return}
 const pr=e.target.closest('[data-pre]');
 if(pr&&TB&&TB.isHost&&TB.T.phase==='lobby'){const G=GAMES[TB.T.g];send({t:'opts',v:Object.assign(clone(TB.T.opts),clone(G.presets[+pr.dataset.pre][1]))});return}
 const m=e.target.closest('[data-m]');
 if(m&&TB&&TB.isHost&&TB.T.phase==='lobby'){const o=clone(TB.T.opts),k=m.dataset.m,v=m.dataset.v,l=o[k];const i=l.indexOf(v);if(i>=0){if(l.length>1)l.splice(i,1)}else l.push(v);send({t:'opts',v:o})}
}
function hubChange(e){
 if(!TB||!TB.isHost||TB.T.phase!=='lobby'||!e.target.closest('#tOpts'))return;
 send({t:'opts',v:readOpts($('#tOpts'),GAMES[TB.T.g],TB.T.opts)});
}

/* ---------------- Kono and rules ---------------- */
function openKono(){$('#kono').hidden=false;$('#kono iframe').src='kono.html';$('#konoX').focus()}
function closeKono(){$('#kono').hidden=true;$('#kono iframe').src='about:blank'}
function rules(g){const G=GAMES[g];$('#shH').textContent='How to play '+G.name;$('#shB').innerHTML=G.rules;$('#sheet').hidden=false;$('#shX').focus()}

/* ---------------- wiring ---------------- */
function resume(){const c=ses.get('table');if(c&&/^[A-Z0-9]{4}$/.test(c)&&!TB&&canOnline())openTable(c,{})}
$('#nm').value=me.name;
$('#nm').addEventListener('change',()=>{me.name=clean($('#nm').value);store.set('name',me.name);setLobby()});
$('#tiles').addEventListener('click',e=>{const t=e.target.closest('.tile');if(!t)return;if(t.dataset.g==='kono')openKono();else openSetup(t.dataset.g)});
$('#joinF').addEventListener('submit',e=>{e.preventDefault();const c=$('#code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(c.length!==4){toast('Table codes have 4 letters or digits');return}if(!canOnline()){toast('Online play is not available here');return}if(!needName())return;openTable(c,{})});
$('#open').addEventListener('click',e=>{const b=e.target.closest('[data-join]');if(b&&needName())openTable(b.dataset.join,{})});
$('#setup').addEventListener('click',setupClick);
$('#setup').addEventListener('change',()=>{const before=isAdult(GAMES[SET.g],SET.opts);syncSetup();if(isAdult(GAMES[SET.g],SET.opts)!==before)drawSetup()});
$('#tBody').addEventListener('click',hubClick);
$('#tBody').addEventListener('change',hubChange);
$('#leave').addEventListener('click',()=>leaveTable());
$('#tRules').addEventListener('click',()=>TB&&TB.T&&rules(TB.T.g));
const drawMute=()=>{const b=$('#mute');b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>'+(SFX.mute?'<path d="M17 9l5 6M22 9l-5 6"/>':'<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>')+'</svg>';b.setAttribute('aria-label',SFX.mute?'Turn sound on':'Turn sound off')};
$('#mute').addEventListener('click',()=>{SFX.mute=!SFX.mute;store.set('mute',SFX.mute);drawMute();sfx('tick')});drawMute();
$('#shX').addEventListener('click',()=>{$('#sheet').hidden=true});
$('#sheet').addEventListener('click',e=>{if(e.target.id==='sheet')$('#sheet').hidden=true});
$('#konoX').addEventListener('click',closeKono);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#sheet').hidden)$('#sheet').hidden=true;else if(!$('#kono').hidden)closeKono()}});
drawTiles();drawNet();initNet();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
window.__club={get TB(){return TB},me,send,NET};
}
