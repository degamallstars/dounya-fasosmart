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
 /* an ordinary website: tables meet through the internet relay in net.js (tabs of one browser with ?local) */
 const forceBC=/[?&]local\b/.test(location.search);
 if(!forceBC&&window.KCNet&&KCNet.usable()){NET.kind='mq';NET.ok=false;drawNet();
  KCNet.probe(ok=>{NET.ok=ok;NET.probed=true;drawNet()});resume();return}
 if('BroadcastChannel' in window){NET.kind='bc';NET.ok=true;NET.lobby=bcChan('kc-lobby');NET.lobby.on(drawOpen);setLobby()}else NET.kind='off';
 drawNet();resume();
}
function drawNet(){
 const p=$('#net'),k=NET.kind;let t,c='';
 if(k==='room'||k==='mq'){t=NET.ok?'Online':k==='mq'&&NET.probed?'No connection':'Connecting…';c=NET.ok?'ok':'wait'}else if(k==='wait'){t='Connecting…';c='wait'}else if(k==='bc'){t='This device only';c='wait'}else t='Offline';
 p.className='pill '+c;p.lastElementChild.textContent=t;
 $('#netNote').textContent=k==='room'?'Friends need this Kono Club page shared with them, signed in to Claude.':
  k==='mq'?(NET.ok||!NET.probed?'Anyone with the link can join from any phone with internet. No account needed.':'Can\'t reach the game servers right now. Check the internet connection, or play on this phone.'):
  k==='bc'?'Here, tables link the tabs of this browser only. Playing on one phone works everywhere.':
  k==='wait'?'Connecting…':'Online play is not available here. Play on this phone instead.';
}
const canOnline=()=>NET.kind==='room'||NET.kind==='bc'||NET.kind==='mq';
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
 $('#topbar').hidden=id==='setup';
 document.body.dataset.g=id==='home'?'':(id==='setup'&&SET?SET.g:TB&&TB.T?TB.T.g:document.body.dataset.g);
 if(id==='home')drawResume();
 window.scrollTo(0,0);
}
const AVC=['#d9452b','#2f6fd6','#2f9e5b','#c4561f','#8e44ad','#d0466a','#1f8a8a','#b8860b'];
const avColor=n=>{let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const avHTML=(n,bot)=>`<span class="av" style="background:${bot?'#5b4636':avColor(n)}" aria-hidden="true">${bot?'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/></svg>':esc((n||'?').trim().charAt(0).toUpperCase())}</span>`;
function drawMe(){$('#me').innerHTML=me.name?avHTML(me.name)+'<span>'+esc(me.name)+'</span>':'<span class="av" style="background:#ffffff26">+</span><span>Your name</span>';$('#me').setAttribute('aria-label',me.name?'Change your name, now '+me.name:'Set your name')}
let nameThen=null;
function askName(then){nameThen=then||null;$('#nm').value=me.name;$('#nameSheet').hidden=false;setTimeout(()=>$('#nm').focus(),30)}
function saveName(){const n=clean($('#nm').value);if(!n){toast('Type a name first');$('#nm').focus();return}
 me.name=n;store.set('name',n);$('#nameSheet').hidden=true;drawMe();setLobby();if(TB&&TB.ch)pub();const f=nameThen;nameThen=null;if(f)f()}
const ART={
 kono:'<img src="icon.svg" alt="">',
 cards:'<svg viewBox="0 0 140 110" aria-hidden="true"><g stroke="#fff8ec" stroke-width="4"><rect x="22" y="22" width="48" height="72" rx="8" fill="#d9452b" transform="rotate(-16 46 58)"/><rect x="46" y="16" width="48" height="72" rx="8" fill="#f2b705"/><rect x="72" y="22" width="48" height="72" rx="8" fill="#2f9e5b" transform="rotate(16 96 58)"/></g><text x="70" y="62" font-size="28" font-weight="800" text-anchor="middle" fill="#3a1e10" font-family="Baloo 2,sans-serif">+2</text></svg>',
 ludo:'<svg viewBox="0 0 110 110" aria-hidden="true"><rect width="110" height="110" rx="12" fill="#fff8ec"/><rect x="4" y="4" width="42" height="42" rx="8" fill="#d9452b"/><rect x="64" y="4" width="42" height="42" rx="8" fill="#2f9e5b"/><rect x="64" y="64" width="42" height="42" rx="8" fill="#f2b705"/><rect x="4" y="64" width="42" height="42" rx="8" fill="#2f6fd6"/><path d="M46 46h18v18H46z" fill="#3a1e10"/><g fill="#fff8ec"><circle cx="25" cy="25" r="9"/><circle cx="85" cy="25" r="9"/><circle cx="85" cy="85" r="9"/><circle cx="25" cy="85" r="9"/></g></svg>',
 dice:'<svg viewBox="0 0 140 110" aria-hidden="true"><g transform="rotate(-12 45 60)"><rect x="12" y="28" width="62" height="62" rx="14" fill="#fff8ec"/><g fill="#3a1e10"><circle cx="28" cy="44" r="6"/><circle cx="58" cy="44" r="6"/><circle cx="43" cy="59" r="6"/><circle cx="28" cy="74" r="6"/><circle cx="58" cy="74" r="6"/></g></g><g transform="rotate(14 96 52)"><rect x="66" y="20" width="58" height="58" rx="13" fill="#fff8ec"/><g fill="#3a1e10"><circle cx="81" cy="35" r="5.5"/><circle cx="109" cy="35" r="5.5"/><circle cx="81" cy="49" r="5.5"/><circle cx="109" cy="49" r="5.5"/><circle cx="81" cy="63" r="5.5"/><circle cx="109" cy="63" r="5.5"/></g></g></svg>',
 dare:'<svg viewBox="0 0 150 110" aria-hidden="true"><path d="M14 18h66a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10H42l-16 14v-14H14A10 10 0 0 1 4 58V28a10 10 0 0 1 10-10z" fill="#2f6fd6" stroke="#fff8ec" stroke-width="4"/><text x="47" y="56" font-size="34" font-weight="800" text-anchor="middle" fill="#fff" font-family="Baloo 2,sans-serif">?</text><path d="M136 36H70a10 10 0 0 0-10 10v30a10 10 0 0 0 10 10h38l16 14V86h12a10 10 0 0 0 10-10V46a10 10 0 0 0-10-10z" fill="#ffc531" stroke="#fff8ec" stroke-width="4"/><text x="103" y="74" font-size="34" font-weight="800" text-anchor="middle" fill="#3a1e10" font-family="Baloo 2,sans-serif">!</text></svg>'
};
const players=G=>G.min===G.max?G.min+' players':(G.min===1?'1':G.min)+'–'+G.max+' players';
function drawTiles(){
 const t=[{id:'kono',name:'Kono',line:'Flap a weaver bird between mud towers',badge:'1 player · arcade'}].concat(ORDER.map(id=>{const G=GAMES[id];return{id,name:G.name,line:G.line,badge:players(G)+(G.id==='dare'?' · 18+ decks':'')}}));
 $('#tiles').innerHTML=t.map(g=>`<button class="tile" data-g="${g.id}"><div class="art a-${g.id}">${ART[g.id]}</div><div class="tx"><h2>${g.name}</h2><p>${g.line}</p><span class="badge">${g.badge}</span></div></button>`).join('');
}
/* a game saved on this device that can be carried on */
function savedGame(){const s=store.get('saved',null);if(!s||!s.T||!GAMES[s.T.g]||s.T.phase!=='play'||!s.T.gs)return null;
 if(Date.now()-(s.t||0)>3*864e5)return null;try{if(GAMES[s.T.g].over(s.T.gs))return null}catch(e){return null}return s}
function drawResume(){
 const s=savedGame(),el=$('#resume');if(!s){el.hidden=true;return}
 const G=GAMES[s.T.g];el.hidden=false;
 el.innerHTML=`<div class="resume"><div class="art a-${G.id}" style="width:54px;height:54px;border-radius:14px;display:grid;place-items:center;overflow:hidden">${ART[G.id].replace('<svg','<svg style="width:44px;height:auto"')}</div><div class="sp"><b>Carry on your ${esc(G.name)} game</b><p class="soft small">${s.T.seats.map(x=>esc(x.name)).join(', ')}</p></div><button class="btn acc" data-res="go">Continue</button><button class="btn ghost" data-res="drop" aria-label="Forget this game">Forget</button></div>`;
}

/* ---------------- options ---------------- */
function defOpts(G){const o={};for(const d of G.opts||[])o[d.k]=clone(d.def);return o}
function cleanOpts(G,v){const o=defOpts(G);if(!v||typeof v!=='object')return o;
 for(const d of G.opts||[]){const x=v[d.k];
  if((d.type==='select'||d.type==='swatch')&&d.choices.some(c=>c[0]===x))o[d.k]=x;
  else if(d.type==='bool')o[d.k]=!!x;
  else if(d.type==='multi'&&Array.isArray(x)){const ok=x.filter(k=>d.choices.some(c=>c[0]===k));if(ok.length)o[d.k]=ok}}
 return o}
let MORE=false,LR=false;
function optsHTML(G,o,edit){
 const dis=edit?'':' disabled';
 const pre=G.presets?`<div class="presets" role="group" aria-label="Game style">${G.presets.map((p,i)=>{const on=preMatch(o,p[1]);return`<button type="button" class="preset${on?' on':''}" data-pre="${i}" aria-pressed="${on}"${dis}><b>${p[0]}</b>${p[2]?`<span>${p[2]}</span>`:''}</button>`}).join('')}</div>`:'';
 const sw=(G.opts||[]).filter(d=>d.type==='swatch').map(d=>`<div class="opt"><span>${d.label}</span><div class="sws" role="radiogroup" aria-label="${d.label}">${d.choices.map(c=>`<label class="sw"><input type="radio" name="o-${d.k}" data-o="${d.k}" value="${c[0]}"${c[0]===o[d.k]?' checked':''}${dis}><i style="--sc:${c[2]}"></i><span>${c[1]}</span></label>`).join('')}</div></div>`).join('');
 const list=(G.opts||[]).map(d=>{const v=o[d.k];
  if(d.type==='select')return`<label class="opt"><span>${d.label}</span><select data-o="${d.k}"${dis}>${d.choices.map(c=>`<option value="${c[0]}"${c[0]===v?' selected':''}>${c[1]}</option>`).join('')}</select></label>`;
  if(d.type==='bool')return`<label class="chk"><input type="checkbox" data-o="${d.k}"${v?' checked':''}${dis}>${d.label}</label>`;
  if(d.type==='multi')return`<div class="opt"><span>${d.label}</span><div class="chips">${d.choices.map(c=>{const ad=(G.adultKeys||[]).includes(c[0]);return`<button type="button" class="chip${ad?' adult':''}${v.includes(c[0])?' on':''}" data-m="${d.k}" data-v="${c[0]}"${dis} aria-pressed="${v.includes(c[0])}">${c[1]}</button>`}).join('')}</div></div>`;
  return''}).join('');
 if(!list)return sw+pre;
 return sw+pre+(pre?`<details class="more"${MORE?' open':''}><summary>${edit?'Fine-tune the rules':'All the rules for this table'}</summary><div class="optlist">${list}</div></details>`:`<div class="optlist">${list}</div>`);
}
function readOpts(root,G,o){
 const n=clone(o);
 root.querySelectorAll('[data-o]').forEach(i=>{const d=G.opts.find(x=>x.k===i.dataset.o);if(!d||i.type==='radio'&&!i.checked)return;n[d.k]=d.type==='bool'?i.checked:d.choices.find(c=>String(c[0])===i.value)[0]});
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
 const mode=store.get('mode','online');
 SET={g,pl,opts:cleanOpts(G,store.get('opts.'+g,null)),adult:false,mode:canOnline()?mode:'local'};
 drawSetup();show('setup');
}
function drawSetup(){
 const G=GAMES[SET.g],s=SET,on=s.mode==='online';
 const adult=isAdult(G,s.opts);
 const seatsHTML=`<div class="plist">${s.pl.map((p,i)=>`<div class="prow">${avHTML(p.name,p.bot)}<input value="${esc(p.name)}" data-pn="${i}" maxlength="16" aria-label="Player ${i+1} name"${p.bot?' disabled':''}>${G.bots?`<button type="button" class="chip${p.bot?' on':''}" data-pb="${i}" aria-pressed="${!!p.bot}" aria-label="Player ${i+1}: ${p.bot?'computer':'person'}. Tap to switch">${p.bot?'Computer':'Person'}</button>`:'<span></span>'}<button type="button" class="btn ghost" data-pr="${i}" aria-label="Remove player ${i+1}"${s.pl.length<=G.min?' disabled':''}>✕</button></div>`).join('')}</div>
   <div class="row" style="justify-content:flex-start">${s.pl.length<G.max?`<button type="button" class="btn" data-s="addp">+ Add a person</button>`:''}${G.bots&&s.pl.length<G.max?`<button type="button" class="btn" data-s="addb">+ Add a computer</button>`:''}</div>`;
 $('#setup').innerHTML=`<div class="shead g-${G.id}"><div class="wrap"><button class="btn back" data-s="home">‹ All games</button><div><h1>${G.name}</h1><p>${G.line}. ${players(G)}.</p></div><div class="art">${ART[G.id]}</div></div></div><div class="fani"></div>
 <div class="wrap setup"><div class="sbody">
  <div class="seg" role="tablist" aria-label="Where to play"><button type="button" role="tab" data-mode="online" aria-selected="${on}" class="${on?'on':''}"${canOnline()?'':' disabled'}>Online with friends</button><button type="button" role="tab" data-mode="local" aria-selected="${!on}" class="${on?'':'on'}">On this phone</button></div>
  ${on?`<div class="card"><h3>Each on your own phone</h3><ol class="steps"><li><i>1</i><span>Open a table: you get a 4-letter code.</span></li><li><i>2</i><span>Send the code or invite link to your friends.</span></li><li><i>3</i><span>Start when everyone has a seat${G.bots?'. Fill empty seats with computers':''}.</span></li></ol>${NET.kind==='room'?'<p class="soft small">Friends need this page shared with them, signed in to Claude.</p>':NET.kind==='bc'?'<p class="soft small">On this copy of the page, online tables only link tabs of this browser.</p>':''}</div>`
  :`<div class="card"><h3>Players</h3><p class="soft">${G.hidden?'Pass the phone around. A cover screen hides each hand from the others. ':''}${G.bots?'Computers can fill seats.':'Everyone shares this screen.'}</p>${seatsHTML}</div>`}
  <div class="card" id="sOpts"><h3>Game style</h3>${optsHTML(G,s.opts,true)}</div>
  ${adult?`<div class="warnbox"><label class="chk"><input type="checkbox" id="adult"${s.adult?' checked':''}>Everyone playing is 18 or older${s.opts.drinks?' and of legal drinking age':''}.</label></div>`:''}
  <details class="rules"${store.get('seen.'+SET.g,0)?'':' open'}><summary>How to play ${G.name}</summary><div class="rtext">${G.rules}</div></details>
 </div></div>
 <div class="cta"><button class="btn acc big" data-s="${on?'online':'local'}">${on?'Open a table':'Start the game'}</button></div>`;
 store.set('seen.'+SET.g,1);
}
function setupClick(e){
 const b=e.target.closest('button');if(!b||b.disabled)return;const s=SET,G=GAMES[s.g];
 syncSetup();
 if(b.dataset.mode){s.mode=b.dataset.mode;store.set('mode',s.mode);drawSetup();return}
 if(b.dataset.pre!=null){Object.assign(s.opts,clone(G.presets[+b.dataset.pre][1]));drawSetup();return}
 if(b.dataset.m){const k=b.dataset.m,v=b.dataset.v,l=s.opts[k];const i=l.indexOf(v);if(i>=0){if(l.length>1)l.splice(i,1)}else l.push(v);drawSetup();return}
 if(b.dataset.pb!=null){const p=s.pl[+b.dataset.pb];p.bot=!p.bot;p.name=p.bot?botName(s.pl):(p.name&&!BOTN.includes(p.name)?p.name:'Player '+(+b.dataset.pb+1));drawSetup();return}
 if(b.dataset.pr!=null){s.pl.splice(+b.dataset.pr,1);drawSetup();return}
 const a=b.dataset.s;
 if(a==='home'){show('home');return}
 if(a==='addp'){s.pl.push({name:'Player '+(s.pl.length+1)});drawSetup();return}
 if(a==='addb'){s.pl.push({name:botName(s.pl),bot:true});drawSetup();return}
 if(a==='online'){if(isAdult(G,s.opts)&&!s.adult){toast('Confirm that everyone is 18 or older');return}if(!needName(()=>b.click()))return;store.set('opts.'+s.g,s.opts);openTable(newCode(),{host:true,g:s.g,opts:s.opts});return}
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
function needName(then){
 if(me.name)return true;
 askName(then);return false;
}
const newCode=()=>rid(4,'ABCDEFGHJKMNPQRSTUVWXYZ23456789');

/* ---------------- tables ---------------- */
let TB=null;
function freshTable(g,host,seats,opts){return{g,host,ver:1,phase:'lobby',seats,opts:cleanOpts(GAMES[g],opts),gs:null,ack:{},log:null,err:null}}
function startLocal(g,pl,opts){
 leaveTable(true);
 const seats=pl.map((p,i)=>({pid:'p'+i,name:p.name,bot:p.bot?1:0}));
 TB={local:true,isHost:true,code:'',T:freshTable(g,'local',seats,opts),priv:null,reveal:-1};
 applyAct('local',{t:'start'});ses.set('active','local');show('table');commit();
}
/* carry on a game saved on this device (after a reload, or from the home screen) */
function resumeLocal(s){
 leaveTable(true);const G=GAMES[s.T.g];let priv=s.priv;
 if(priv==null&&G.recover)try{priv=G.recover(s.T.gs)}catch(e){priv=null}
 TB={local:true,isHost:true,code:'',T:s.T,priv,reveal:-1};
 ses.set('active','local');show('table');render();schedBots();schedLimit();
}
/* save the table after every move, so a reload or a phone that drops the page does not end the game */
function saveTable(){
 if(!TB||!TB.T)return;
 try{
  if(TB.local){if(TB.T.phase==='play')store.set('saved',{T:TB.T,priv:TB.priv,t:Date.now()});return}
  ses.set('tstate',JSON.stringify({code:TB.code,T:TB.T,priv:TB.isHost?TB.priv:null,t:Date.now()}));
 }catch(e){}
}
function openTable(code,o){
 leaveTable(true);
 TB={local:false,isHost:!!o.host,code,T:o.host?freshTable(o.g,me.pid,[{pid:me.pid,name:me.name}],o.opts):null,priv:null,n:0,acts:[],seen:{},hbs:{},hb:1,tick:0,t0:Date.now(),ch:null};
 const r=o.resume;
 if(r&&r.T&&GAMES[r.T.g]&&Array.isArray(r.T.seats)){
  /* this page was reloaded mid-game: pick up where it was. If it was the host, it hosts again;
     if someone else has taken over since, their newer state wins as soon as it is seen */
  TB.T=r.T;
  if(r.T.host===me.pid){TB.isHost=true;TB.priv=r.priv!=null?r.priv:(r.T.gs&&GAMES[r.T.g].recover?GAMES[r.T.g].recover(r.T.gs):null)}
  else{const ack=(r.T.ack||{})[me.pid]||0;TB.n=ack}
 }
 ses.set('table',code);ses.set('active','table');show('table');render();
 setTimeout(()=>{if(TB&&TB.code===code&&!TB.T)render()},12500);
 connectTable(code,0);
}
async function connectTable(code,tries){
 let ch=null,err=null;
 try{ch=NET.kind==='room'?roomChan(await NET.room.join('kc-'+code.toLowerCase()),e=>roomLost(code,e)):NET.kind==='bc'?bcChan('kc-t-'+code)
  :NET.kind==='mq'?KCNet.mqChan(code,ok=>{NET.ok=ok||NET.ok;if(ok){NET.probed=true;drawNet()}if(TB&&TB.code===code){TB.up=ok;renderSoon()}}):null}catch(e){err=e;ch=null}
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
 ses.set('table',null);ses.set('tstate',null);ses.set('active',null);setLobby();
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
  if(best&&best.host!==me.pid&&newer(best,TB.T)){TB.isHost=false;clearTimeout(TB.bt);clearTimeout(TB.lt);TB.T=clone(best);TB.priv=null;pub();saveTable();render();toast('Another player is hosting the table now')}
  else hostPeers(ps);
 }else if(best){
  const changed=!TB.T||TB.T.ver!==best.ver||TB.T.host!==best.host;
  TB.T=best;
  const ack=(best.ack||{})[me.pid]||0;if(ack>TB.n)TB.n=ack;TB.acts=TB.acts.filter(a=>a.n>ack);
  pub();
  if(changed){saveTable();render()}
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
 setLobby();saveTable();render();schedBots();schedLimit();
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
 $('#tCode').textContent=TB.local?'':TB.code;$('#tCode').hidden=TB.local;if(T)document.body.dataset.g=T.g;
 if(!T){$('#tName').textContent='Joining…';
  el.innerHTML=Date.now()-TB.t0>12000?`<div class="lobby" style="text-align:center"><div class="card invite"><h2>No table ${esc(TB.code)} found</h2><p class="soft">Check the code with your friend. The host's page must stay open while you join.</p><div class="row"><button class="btn acc" data-hub="retry">Try again</button><button class="btn" data-hub="leave">Back</button></div></div></div>`
  :`<div class="lobby" style="text-align:center"><div class="card invite"><p class="soft">Looking for table</p><div class="bigcode">${esc(TB.code)}</div><p class="soft">${TB.ch&&TB.up===false?'Connecting to the game servers…':'Finding your friends…'}</p></div></div>`;return}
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
 const key=JSON.stringify([T.ver,[...here].sort(),host,MORE,TB.up]);if(el.dataset.key===key&&el.querySelector('.lobby'))return;el.dataset.key=key;
 const need=Math.max(G.min,2),empty=Math.max(0,Math.min(G.max,Math.max(need,T.seats.length+1))-T.seats.length);
 const canStart=T.seats.length>=Math.max(G.min,G.bots?G.min:2);
 const link=inviteLink();
 el.innerHTML=`<div class="lobby">
  <div class="lhead"><div class="art">${ART[G.id]}</div><div><h2>${G.name}</h2><p class="soft">${T.seats.length<need?'Waiting for players':'Ready when you are'} · ${T.seats.length}/${G.max} seated</p></div></div>
  <div class="card invite"><p class="soft">Table code</p><div class="bigcode">${esc(TB.code)}</div>
   <p>${link?'Send the link, or have friends tap <b>Join</b> on Kono Club and type the code.':'Friends open Kono Club, tap <b>Join</b> and type the code.'}</p>
   <div class="row">${navigator.share?'<button class="btn acc" data-hub="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/></svg>Share invite</button>':''}<button class="btn${navigator.share?'':' acc'}" data-hub="copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>${link?'Copy link':'Copy invite'}</button></div>
   ${TB.ch&&TB.up===false?'<p class="soft small">Connecting to the game servers…</p>':''}</div>
  <div class="card"><h3>Players</h3><ul class="seats">${T.seats.map((s,i)=>{const on=s.bot||here.has(s.pid);return`<li>${avHTML(s.name,s.bot)}<b>${esc(s.name)}</b><span class="st">${s.bot?'Computer':s.pid===T.host?'Host':'Player'}${s.pid===me.pid?' · you':''}<br><span style="display:inline-flex;gap:5px;align-items:center"><i class="dot${on?'':' off'}"></i>${on?'here':'away'}</span></span>${host&&s.pid!==T.host?`<button class="btn ghost" data-hub="kick" data-i="${i}" aria-label="Remove ${esc(s.name)}">✕</button>`:''}</li>`}).join('')}${'<li class="empty"><span class="av">?</span><span>Waiting for a friend…</span></li>'.repeat(empty)}</ul>
   ${host&&G.bots&&T.seats.length<G.max?'<div class="row" style="justify-content:flex-start"><button class="btn" data-hub="bot">+ Add a computer</button></div>':''}</div>
  ${(G.opts||[]).length?`<div class="card" id="tOpts"><h3>Game style</h3>${host?'':'<p class="soft small">The host picks the rules.</p>'}${optsHTML(G,T.opts,host)}</div>`:''}
  ${isAdult(G,T.opts)?'<p class="warnbox">This table has adult content'+(T.opts.drinks?' and drinking':'')+'. Everyone must be 18 or older'+(T.opts.drinks?' and of legal drinking age':'')+'.</p>':''}
  <details class="rules lr"${LR?' open':''}><summary>How to play ${G.name}</summary><div class="rtext">${G.rules}</div></details>
  </div>
  <div class="cta">${host?`<button class="btn acc big" data-hub="start"${canStart?'':' disabled'}>${canStart?`Start with ${T.seats.length} player${T.seats.length===1?'':'s'}`:'Waiting for one more player'}</button>`:`<button class="btn big ghost" disabled>${mySeat>=0?'Seated. The host starts the game':'Table full. You can watch'}</button>`}</div>`;
}
/* an invite link works on an ordinary website; inside Claude the page cannot see its own address */
function inviteLink(){
 if(NET.kind==='room'||!/^https?:$/.test(location.protocol)||!TB)return'';
 return location.origin+location.pathname+location.search.replace(/([?&])t=[^&]*&?/,'$1').replace(/[?&]$/,'')+'#t-'+TB.code;
}
function inviteText(){const G=GAMES[TB.T.g],l=inviteLink();
 return l?`Join my ${G.name} table on Kono Club: ${l} (code ${TB.code})`:`Join my ${G.name} table on Kono Club: open Kono Club, tap Join and type the code ${TB.code}`}
function copyInvite(){const l=inviteLink(),txt=l||inviteText();
 (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>toast(l?'Invite link copied':'Invite copied'),()=>toast('Table code: '+TB.code))}
function hubClick(e){
 const b=e.target.closest('[data-hub]');if(b&&!b.disabled){const a=b.dataset.hub;
  if(a==='leave'){leaveTable();return}
  if(a==='retry'){const c=TB.code;openTable(c,{});return}
  if(a==='reveal'){TB.reveal=+b.dataset.i;render();return}
  if(a==='copy'){copyInvite();return}
  if(a==='share'){const l=inviteLink(),G=GAMES[TB.T.g];navigator.share(Object.assign({title:'Kono Club: '+G.name,text:inviteText()},l?{url:l}:{})).catch(()=>{});return}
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
function resume(){
 if(TB)return;
 if(ses.get('active')==='local'){const s=savedGame();if(s){resumeLocal(s);return}}
 const c=ses.get('table');if(!c||!/^[A-Z0-9]{4}$/.test(c)||!canOnline())return;
 let st=null;try{st=JSON.parse(ses.get('tstate')||'null')}catch(e){}
 openTable(c,{resume:st&&st.code===c&&Date.now()-(st.t||0)<6*36e5?st:null});
}
/* an invite link (#t-CODE) fills in the join card */
function readInvite(){
 const m=/^#t-([A-Za-z0-9]{4})$/.exec(location.hash)||/[?&]t=([A-Za-z0-9]{4})\b/.exec(location.search);if(!m)return;
 const c=m[1].toUpperCase();$('#code').value=c;$('#joinCard').classList.add('invited');
 $('#joinH').textContent='You\'re invited to table '+c;$('#joinTx').textContent=me.name?'Tap Join to sit down as '+me.name+'.':'Tap Join, tell us your name, and you\'re in.';
 try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
 setTimeout(()=>$('#joinCard').scrollIntoView({block:'center',behavior:'smooth'}),400);
}
$('#me').addEventListener('click',()=>askName());
$('#nmF').addEventListener('submit',e=>{e.preventDefault();saveName()});
$('#nmX').addEventListener('click',()=>{$('#nameSheet').hidden=true;nameThen=null});
$('#nameSheet').addEventListener('click',e=>{if(e.target.id==='nameSheet'){$('#nameSheet').hidden=true;nameThen=null}});
$('#resume').addEventListener('click',e=>{const b=e.target.closest('[data-res]');if(!b)return;if(b.dataset.res==='go'){const s=savedGame();if(s)resumeLocal(s)}else{store.set('saved',null);drawResume()}});
$('#topbar').addEventListener('click',e=>{if(e.target.closest('[data-home]')){e.preventDefault();show('home')}});
$('#tCode').addEventListener('click',()=>TB&&!TB.local&&TB.T&&copyInvite());
document.addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('details.more'))MORE=e.target.open;if(e.target.matches&&e.target.matches('details.lr'))LR=e.target.open},true);
$('#tiles').addEventListener('click',e=>{const t=e.target.closest('.tile');if(!t)return;if(t.dataset.g==='kono')openKono();else openSetup(t.dataset.g)});
$('#joinF').addEventListener('submit',e=>{e.preventDefault();const c=$('#code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(c.length!==4){toast('Table codes have 4 letters or digits');$('#code').focus();return}if(!canOnline()){toast('Online play is not available here');return}if(!needName(()=>openTable(c,{})))return;openTable(c,{})});
$('#code').addEventListener('input',e=>{const v=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);if(v!==e.target.value)e.target.value=v});
$('#open').addEventListener('click',e=>{const b=e.target.closest('[data-join]');if(b&&needName(()=>openTable(b.dataset.join,{})))openTable(b.dataset.join,{})});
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
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#nameSheet').hidden){$('#nameSheet').hidden=true;nameThen=null}else if(!$('#sheet').hidden)$('#sheet').hidden=true;else if(!$('#kono').hidden)closeKono()}});
addEventListener('hashchange',readInvite);
drawTiles();drawMe();drawResume();readInvite();drawNet();initNet();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
window.__club={get TB(){return TB},me,send,NET};
}
