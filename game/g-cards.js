/* Last Card: a colour-matching shedding game for 2 to 8 players.
   Deck of 108: in each of four colours one 0, two each of 1-9, Skip, Reverse and Draw Two; plus 4 Wild and 4 Wild Draw Four.
   Cards are two-letter codes: colour (r y g b, k for wild) + value (0-9, S skip, R reverse, D draw two, W wild, F wild draw four).
   House rules (each optional): combos, stacking, jump-in, seven-zero, draw until you can play. */
(()=>{
const COLS=['r','y','g','b'],CN={r:'Red',y:'Gold',g:'Green',b:'Blue'};
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const cards=h=>h?h.match(/../g):[];
const pts=c=>c[0]==='k'?50:/\d/.test(c[1])?+c[1]:20;
function fullDeck(){const d=[];for(const c of COLS){d.push(c+'0');for(const v of'123456789SRD')d.push(c+v,c+v)}for(let i=0;i<4;i++)d.push('kW','kF');return d}
const canPlay=(gs,c)=>c[0]==='k'||c[0]===gs.col||(gs.top[0]!=='k'&&c[1]===gs.top[1]);
const nxt=(gs,i,k=1)=>((i+gs.dir*k)%gs.n+gs.n)%gs.n;
const VN={S:'Skip',R:'Reverse',D:'Draw Two',W:'Wild',F:'Wild Draw Four'};
const name=(c,col)=>{const b=VN[c[1]]||c[1];return c[0]==='k'?b+(col?' ('+CN[col]+')':''):CN[c[0]]+' '+b};
const RULES0={stack:false,combo:false,chain:false,jump:false,sz:false,dtm:false};
const ACT='SRD';
/* cards played together: the same number or symbol (combo), or one colour where every card but the last is a Skip, Reverse or Draw Two (chain) */
const isCombo=cs=>cs.every(c=>c[0]!=='k'&&c[1]===cs[0][1]);
const isChain=cs=>cs.every(c=>c[0]!=='k'&&c[0]===cs[0][0])&&cs.slice(0,-1).every(c=>ACT.includes(c[1]));
const groupOk=(R,cs)=>cs.length===1||(R.combo&&isCombo(cs))||(R.chain&&isChain(cs));

function drawOne(gs,P,s){
 if(!P.draw.length){P.draw=shuf(P.disc);P.disc=[]}
 if(!P.draw.length)return null;
 const c=P.draw.pop();gs.hands[s]+=c;gs.dn=P.draw.length;gs.pile=P.disc.length+1;return c;
}
const drawN=(gs,P,s,k)=>{let got=0;for(let i=0;i<k;i++)if(drawOne(gs,P,s))got++;return got};

function deal(gs,P){
 P.draw=shuf(fullDeck());P.disc=[];P.ill=false;
 gs.hands=Array(gs.n).fill('');for(let r=0;r<7;r++)for(let s=0;s<gs.n;s++)gs.hands[s]+=P.draw.pop();
 let c;while((c=P.draw.pop())==='kF'){P.draw.push(c);shuf(P.draw)}  /* a Wild Draw Four can't start the pile */
 gs.top=c;gs.col=c[0]==='k'?'':c[0];gs.dir=1;gs.drawn='';gs.pend=null;gs.vuln=-1;gs.phase='play';gs.rw=-1;gs.rs=0;gs.last=null;
 const first=nxt(gs,gs.dealer);gs.cur=first;
 let log='@'+gs.dealer+' deals. First card: '+name(c)+'.';
 if(c==='kW'){gs.pend={t:'pick'};log+=' @'+first+' picks the colour.'}
 else if(c[1]==='S'){gs.cur=nxt(gs,first);log+=' @'+first+' is skipped.'}
 else if(c[1]==='R'){if(gs.n===2){gs.cur=nxt(gs,first);log+=' @'+first+' is skipped.'}else{gs.dir=-1;gs.cur=gs.dealer;log+=' Play goes the other way; @'+gs.dealer+' starts.'}}
 else if(c[1]==='D'){drawN(gs,P,first,2);gs.cur=nxt(gs,first);log+=' @'+first+' draws 2 and is skipped.'}
 gs.dn=P.draw.length;gs.pile=1;return log;
}
function setup(n,o){
 o=o||{};const R={};for(const k in RULES0)R[k]=!!o[k];
 const gs={n,R,sc:Array(n).fill(0),tgt:o.tgt!=null?+o.tgt:500,round:1,dealer:Math.random()*n|0,gw:-1,k:0},P={};
 const log=deal(gs,P);return{gs,priv:P,log};
}
function endRound(gs,w){
 let s=0;for(let i=0;i<gs.n;i++)if(i!==w)for(const c of cards(gs.hands[i]))s+=pts(c);
 gs.sc[w]+=s;gs.rw=w;gs.rs=s;gs.pend=null;gs.vuln=-1;
 if(gs.tgt===0||gs.sc[w]>=gs.tgt){gs.phase='over';gs.gw=w}else gs.phase='round';
 return' @'+w+' is out of cards and scores '+s+'!';
}
/* which cards may start a play by seat s right now */
function firstOk(gs,s,c){
 if(gs.phase!=='play')return false;
 if(s!==gs.cur)return gs.R.jump&&!gs.pend&&gs.top[0]!=='k'&&c===gs.top;
 const p=gs.pend;
 if(p&&p.t==='stack')return(p.k==='D'&&c[1]==='D')||c==='kF';
 if(p)return false;
 if(gs.drawn)return c===gs.drawn;
 return canPlay(gs,c);
}

function act(gs,P,s,a){
 gs.k=(gs.k||0)+1;
 if(a.t==='next'){
  if(gs.phase!=='round')return'Nothing to do';
  gs.round++;gs.dealer=(gs.dealer+1)%gs.n;return{gs,log:deal(gs,P)};
 }
 if(gs.phase!=='play')return'The round is over';
 if(a.t==='catch'){
  if(gs.vuln<0||gs.vuln===s)return'Nobody to catch';
  const v=gs.vuln;gs.vuln=-1;drawN(gs,P,v,2);return{gs,log:'@'+s+' caught @'+v+' without a Last card call: @'+v+' draws 2.'};
 }
 if(a.t==='call'){
  if(gs.vuln!==s)return'Nothing to call';
  gs.vuln=-1;return{gs,log:'@'+s+' calls Last card!'};
 }
 const R=gs.R||RULES0;
 const jumping=a.t==='play'&&s!==gs.cur;
 if(s!==gs.cur&&!jumping)return'Not your turn';
 const hand=cards(gs.hands[s]);
 if(gs.vuln>=0&&gs.vuln!==s)gs.vuln=-1;   /* the next player began their turn: too late to catch */
 if(gs.pend&&gs.pend.t==='pick'){
  if(a.t!=='color'||!COLS.includes(a.c))return'Pick a colour';
  gs.col=a.c;gs.pend=null;return{gs,log:'@'+s+' picks '+CN[a.c]+'.'};
 }
 if(gs.pend&&gs.pend.t==='chal'){
  const by=gs.pend.by;
  if(a.t==='accept'){gs.pend=null;drawN(gs,P,s,4);gs.cur=nxt(gs,s);return{gs,log:'@'+s+' draws 4 and is skipped.'}}
  if(a.t==='challenge'){
   gs.pend=null;
   if(P.ill){drawN(gs,P,by,4);return{gs,log:'@'+s+' challenged and was right: @'+by+' had a '+CN[gs.prev]+' card and draws 4. @'+s+' plays on.'}}
   drawN(gs,P,s,6);gs.cur=nxt(gs,s);return{gs,log:'@'+s+' challenged but @'+by+' played it fairly: @'+s+' draws 6.'};
  }
  return'Take the 4 cards or challenge';
 }
 if(gs.pend&&gs.pend.t==='stack'&&(a.t==='accept'||a.t==='draw')){
  const n=gs.pend.n;gs.pend=null;drawN(gs,P,s,n);gs.cur=nxt(gs,s);gs.drawn='';return{gs,log:'@'+s+' picks up '+n+' cards.'};
 }
 if(a.t==='draw'){
  if(gs.drawn)return'You already drew';
  let c=drawOne(gs,P,s),k=1;
  if(R.dtm)while(c&&!canPlay(gs,c)){c=drawOne(gs,P,s);if(c)k++}
  if(c&&canPlay(gs,c)){gs.drawn=c;return{gs,log:'@'+s+' draws '+(k>1?k+' cards':'a card')+'.'}}
  gs.cur=nxt(gs,s);return{gs,log:'@'+s+' draws '+(k>1?k+' cards ':'')+'and passes.'};
 }
 if(a.t==='pass'){
  if(!gs.drawn)return'Draw a card first';
  gs.drawn='';gs.cur=nxt(gs,s);return{gs,log:'@'+s+' keeps the card and passes.'};
 }
 if(a.t!=='play')return'Unknown move';
 /* ---- play one card, or a combo of cards with the same value ---- */
 const cs=Array.isArray(a.cs)?a.cs.slice(0,12):typeof a.c==='string'?[a.c]:[];
 if(!cs.length)return'Pick a card';
 const left=hand.slice();for(const c of cs){const i=left.indexOf(c);if(i<0)return'You don\'t have that card';left.splice(i,1)}
 if(cs.length>1&&!groupOk(R,cs))return!R.combo&&!R.chain?'Playing several cards is off at this table':R.combo&&R.chain?'Play cards with the same number or symbol, or a chain of one colour after Skip, Reverse or Draw Two':R.combo?'A combo must be cards with the same number or symbol':'A chain is one colour, with a Skip, Reverse or Draw Two before each extra card';
 if(!firstOk(gs,s,cs[0]))return jumping?'You can only jump in with the exact same card':gs.pend?'Play a draw card or pick up':gs.drawn?'You can only play the card you just drew':'That card doesn\'t match '+(gs.col?CN[gs.col]:'')+' or '+name(gs.top);
 const lastC=cs[cs.length-1],lastV=lastC[1],k=cs.length;
 if(lastC[0]==='k'&&!COLS.includes(a.col))return'Pick a colour';
 const seven=R.sz&&lastV==='7'&&left.length>0;
 if(seven&&!(a.to>=0&&a.to<gs.n&&a.to!==s))return'Pick a player to swap hands with';
 if(lastC==='kF'&&!R.stack){P.ill=hand.some(h=>h[0]===gs.col&&h[0]!=='k');gs.prev=gs.col}
 const stackN=gs.pend&&gs.pend.t==='stack'?gs.pend.n:0;gs.pend=null;
 if(jumping){gs.drawn='';gs.cur=s}
 gs.hands[s]=left.join('');
 P.disc.push(gs.top);for(const c of cs.slice(0,-1))P.disc.push(c);
 gs.top=lastC;gs.col=lastC[0]==='k'?a.col:lastC[0];gs.drawn='';gs.pile=P.disc.length+1;gs.last={s,cs,k:gs.k};
 const what=k===1?name(lastC,lastC[0]==='k'?a.col:''):isCombo(cs)?k+'× '+(VN[cs[0][1]]||cs[0][1])+' ('+cs.map(c=>CN[c[0]]).join(', ')+')':'a chain: '+cs.map(c=>name(c)).join(', ');
 let log=(jumping?'@'+s+' jumps in with ':'@'+s+' plays ')+what+'.';
 /* every action in the play adds up */
 const n={S:0,R:0,D:0,F:0};for(const c of cs)if(n[c[1]]!=null)n[c[1]]++;
 let skips=n.S;
 if(n.R){if(gs.n===2)skips+=n.R;else{if(n.R%2)gs.dir*=-1;log+=n.R%2?' Direction reversed.':' Direction stays the same.'}}
 const draw=2*n.D+4*n.F,out=!left.length;
 if(skips)log+=skips===1?' @'+nxt(gs,s)+' is skipped.':' '+skips+' turns skipped.';
 let t=nxt(gs,s,1+skips);
 if(!draw)gs.cur=t;
 else{
  if(t===s)t=nxt(gs,s);   /* skips went all the way round: the draw still goes to the next player */
  const tot=stackN+draw;
  if(R.stack){if(out){drawN(gs,P,t,tot);log+=' @'+t+' draws '+tot+'.'}else{gs.pend={t:'stack',n:tot,k:n.F&&!n.D?'F':'D'};gs.cur=t;log+=' @'+t+(n.F&&!n.D?' must stack a +4 or pick up ':' must stack or pick up ')+tot+'.'}}
  else if(n.F){if(out){drawN(gs,P,t,4);log+=' @'+t+' draws 4.'}else{gs.pend={t:'chal',by:s};gs.cur=t}}
  else{drawN(gs,P,t,tot);gs.cur=nxt(gs,t);log+=' @'+t+' draws '+tot+' and is skipped.'}
 }
 if(!out&&R.sz&&lastV==='7'){const a2=gs.hands[s];gs.hands[s]=gs.hands[a.to];gs.hands[a.to]=a2;log+=' @'+s+' swaps hands with @'+a.to+'!'}
 if(!out&&R.sz&&lastV==='0'){const h=gs.hands.slice();for(let i=0;i<gs.n;i++)gs.hands[nxt(gs,i)]=h[i];log+=' Everyone passes their hand on!'}
 if(out)return{gs,log:log+endRound(gs,s)};
 if(cards(gs.hands[s]).length===1){if(a.call)log+=' Last card!';else gs.vuln=s}
 return{gs,log};
}

function recover(gs){
 const left=fullDeck();
 for(const h of gs.hands.concat(gs.top))for(const c of cards(h)){const i=left.indexOf(c);if(i>=0)left.splice(i,1)}
 return{draw:shuf(left),disc:[],ill:false};
}
const turn=gs=>gs.phase==='play'?gs.cur:-1;

function bot(gs,P,s){
 if(gs.phase!=='play')return null;
 const R=gs.R||RULES0;
 if(gs.vuln>=0&&gs.vuln!==s&&Math.random()<.3)return{t:'catch'};
 if(gs.vuln===s&&Math.random()<.6)return{t:'call'};
 const h=cards(gs.hands[s]),cnt={r:0,y:0,g:0,b:0};for(const c of h)if(c[0]!=='k')cnt[c[0]]++;
 const best=COLS.slice().sort((a,b)=>cnt[b]-cnt[a])[0];
 const fewest=()=>{let b=-1,bn=99;for(let i=0;i<gs.n;i++)if(i!==s){const n=cards(gs.hands[i]).length;if(n<bn){bn=n;b=i}}return b};
 const combo=c=>{if(c[0]==='k')return[c];let a=[c],b=[c];
  if(R.combo){const same=h.filter((x,i)=>x[1]===c[1]&&x[0]!=='k'&&i!==h.indexOf(c));a=[c].concat(same.sort((p,q)=>(p[0]===best)-(q[0]===best)))}
  if(R.chain&&ACT.includes(c[1])){const pool=h.slice();pool.splice(pool.indexOf(c),1);const mine=pool.filter(x=>x[0]===c[0]);
   const acts=mine.filter(x=>ACT.includes(x[1])),nums=mine.filter(x=>!ACT.includes(x[1])).sort((p,q)=>(+q[1]||0)-(+p[1]||0));
   b=[c].concat(acts,nums.slice(0,1))}
  return b.length>a.length?b:a};
 const playIt=cs=>{const a={t:'play',cs,col:best,call:cards(gs.hands[s]).length-cs.length===1&&Math.random()<.95};
  if(R.sz&&cs[cs.length-1][1]==='7'){const f=fewest();a.to=f>=0?f:nxt(gs,s)}return a};
 if(s!==gs.cur){
  if(R.jump&&!gs.pend&&gs.top[0]!=='k'&&h.includes(gs.top)&&Math.random()<.35)return playIt(combo(gs.top));
  return null;
 }
 if(gs.pend&&gs.pend.t==='pick')return{t:'color',c:best};
 if(gs.pend&&gs.pend.t==='chal')return{t:Math.random()<.2?'challenge':'accept'};
 if(gs.pend&&gs.pend.t==='stack'){const c=h.find(c=>firstOk(gs,s,c)&&c!=='kF')||h.find(c=>firstOk(gs,s,c));return c?playIt(combo(c)):{t:'accept'}}
 if(gs.drawn)return Math.random()<.9?playIt([gs.drawn]):{t:'pass'};
 const ok=h.filter(c=>canPlay(gs,c));
 if(!ok.length)return{t:'draw'};
 const nextLow=cards(gs.hands[nxt(gs,s)]).length<=2;
 const score=c=>c==='kF'?-50:c==='kW'?-20:(cnt[c[0]]*3+(/[SRD]/.test(c[1])?(nextLow?30:4):0)+(+c[1]||0)*.3+(R.combo?h.filter(x=>x[1]===c[1]).length*4:0)+(R.chain&&ACT.includes(c[1])&&c[0]!=='k'?h.filter(x=>x[0]===c[0]).length*3:0));
 const fair=ok.filter(c=>c!=='kF');const pick=(fair.length?fair:ok).sort((a,b)=>score(b)-score(a))[0];
 return playIt(combo(pick));
}

/* ---------- view ---------- */
const GL={S:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6.5 17.5l11-11" stroke="currentColor" stroke-width="3"/></svg>',
 R:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13l-3-3M20 15H7l3 3"/></svg>',
 D:'+2',F:'+4',W:'<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.6L21.5 9l-5.3 4.5L18 20.5 12 16.8 6 20.5l1.8-7L2.5 9l6.9-.4z" fill="currentColor"/></svg>'};
const glyph=v=>GL[v]||v;
function cardHTML(c,o={}){
 const v=c[1],k=c[0]==='k';
 return`<button class="lc c-${k?(o.col?'k k-'+o.col:'k'):c[0]}${o.cls?' '+o.cls:''}" data-c="${c}"${o.i!=null?` data-i="${o.i}"`:''}${o.dis?' disabled':''} aria-label="${name(c,o.col)}"><span class="cn">${glyph(v)}</span><span class="cm">${glyph(v)}</span><span class="cn cb">${glyph(v)}</span></button>`;
}
const ORDERV='0123456789SRDWF';
const AVC=['#d9452b','#2f6fd6','#2f9e5b','#c4561f','#8e44ad','#d0466a','#1f8a8a','#b8860b'];
const avc=n=>{let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const BOTSVG='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/></svg>';
/* can card j join the cards already picked (indexes into hand h)? */
function canAdd(R,h,sel,j){const c=h[j];if(c[0]==='k'||sel.includes(j))return false;const cs=sel.map(i=>h[i]).concat(c);
 return(R.combo&&isCombo(cs))||(R.chain&&isChain(cs))}
let arm=false,sel=[],ask=null,sorted=true,seenK=-1,ctxKey='';
let lastR=null,rzT=0;
if(typeof addEventListener==='function')addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if(lastR&&lastR[0].isConnected)render(...lastR)},150)});
function render(el,gs,x){
 lastR=[el,gs,x];
 const my=x.my,N=x.names,R=gs.R||RULES0,h=my>=0?cards(gs.hands[my]):[],myTurn=my===gs.cur&&gs.phase==='play';
 const key=my+'|'+gs.cur+'|'+gs.top+'|'+gs.hands[Math.max(my,0)]+'|'+(gs.pend&&gs.pend.t)+'|'+gs.drawn;
 if(key!==ctxKey){ctxKey=key;sel=[];ask=null}
 sel=sel.filter(i=>i>=0&&i<h.length);if(!sel.length)ask=null;
 if(h.length!==2)arm=false;
 const nm=i=>x.esc(N[i]);
 /* opponents in seating order after me */
 const opp=[];for(let k=1;k<gs.n;k++)opp.push((Math.max(my,0)+k)%gs.n);if(my<0)opp.unshift(0);
 /* seats around the table: the next player sits on my left, then round the far side to my right */
 const others=opp.filter(i=>i!==my),K=others.length;
 const seat=(i,k)=>{const n=cards(gs.hands[i]).length,on=i===gs.cur&&gs.phase==='play';
  const th=Math.PI+(k+1)*Math.PI/(K+1),px=50+47*Math.cos(th),py=K===1?4:50+50*Math.sin(th)+(Math.abs(Math.cos(th))>.6?6:0);
  const m=Math.min(n,K>4?4:8),fan=Array.from({length:m},(_,j)=>`<i style="--r:${((j-(m-1)/2)*(m>5?7:9)).toFixed(1)}deg;--x:${((j-(m-1)/2)*(K>4?3:5)).toFixed(1)}px"></i>`).join('');
  return`<div class="lc-seat${on?' on':''}${K>4?' sm':''}" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%"><span class="lc-av" style="--ac:${avc(N[i])}">${x.bots&&x.bots[i]?BOTSVG:x.esc(N[i].trim().slice(0,1).toUpperCase())}<em class="lc-cnt">${n}</em></span><b class="lc-nm">${nm(i)}</b>${gs.tgt&&gs.sc[i]&&K<=4?`<small class="lc-pts">${gs.sc[i]} pts</small>`:''}${n===1?'<em class="tag">Last card</em>':''}${gs.vuln===i?'<em class="tag bad">No call!</em>':''}<div class="lc-fan" aria-hidden="true">${fan}</div></div>`};
 const fresh=gs.last&&gs.last.k!==seenK;if(gs.last)seenK=gs.last.k;
 const pend=gs.pend;
 /* a short burst in the middle of the table for action cards */
 let fx='';
 if(fresh&&gs.last&&gs.last.cs){const cs=gs.last.cs,v=cs.map(c=>c[1]),plus=v.filter(c=>c==='D').length*2+v.filter(c=>c==='F').length*4,cc=gs.col||'k';
  if(plus)fx=`<div class="lc-fx plus c-${cc}">+${pend&&pend.t==='stack'?pend.n:plus}</div>`;
  else if(v.includes('S'))fx=`<div class="lc-fx c-${cc}">${GL.S}</div>`;
  else if(v.includes('R'))fx=`<div class="lc-fx rev c-${cc}">${GL.R}</div>`;
  else if(v.includes('W'))fx=`<div class="lc-fx c-${cc}">${GL.W}</div>`}
 const under=gs.pile>2?'<i class="under u2"></i><i class="under"></i>':gs.pile>1?'<i class="under"></i>':'';
 const center=`<div class="lc-mid"><svg class="lc-swirl ${gs.dir>0?'cw':'ccw'} s-${gs.col||'k'}" viewBox="0 0 200 200" aria-hidden="true"><g>${[0,90,180,270].map(a=>`<g transform="rotate(${a} 100 100)"><path d="M100 18a82 82 0 0 1 70 40"/><path class="hd" d="M160 42l14 22-26 2z"/></g>`).join('')}</g></svg>
  <button class="lc-deck" id="lcDraw"${myTurn&&!gs.drawn&&(!pend||pend.t==='stack')?'':' disabled'} aria-label="Draw a card, ${gs.dn} left"><i></i><i></i><span>${gs.dn}</span></button>
  <div class="lc-pile">${under}${cardHTML(gs.top,{col:gs.top[0]==='k'?gs.col:'',cls:fresh?'pop':''})}</div>
  ${pend&&pend.t==='stack'?`<p class="stack">+${pend.n}</p>`:''}${fx}</div>`;
 const colTag=`<p class="lc-col"><span class="dot d-${gs.col||'k'}"></span>${gs.col?CN[gs.col]:'Colour to pick'} · ${gs.dir>0?'clockwise':'counter-clockwise'}</p>`;
 let bar='';
 if(gs.phase==='play'){
  if(gs.vuln>=0&&gs.vuln!==my&&(my>=0||x.local))bar+=`<button class="btn warn" data-a="catch">Catch ${nm(gs.vuln)}!</button>`;
  if(myTurn){
   if(pend&&pend.t==='pick')bar+=`<p class="lc-ask">Pick the starting colour</p>`+COLS.map(c=>`<button class="btn col c-${c}" data-col="${c}">${CN[c]}</button>`).join('');
   else if(pend&&pend.t==='chal')bar+=`<p class="lc-ask">${nm(pend.by)} played Wild Draw Four. Take 4, or challenge: if they had a ${CN[gs.prev]} card they draw 4; if not, you draw 6.</p><button class="btn" data-a="accept">Take 4</button><button class="btn warn" data-a="challenge">Challenge</button>`;
   else if(ask&&ask.t==='col')bar+=`<p class="lc-ask">Choose the new colour</p>`+COLS.map(c=>`<button class="btn col c-${c}" data-wild="${c}">${CN[c]}</button>`).join('')+`<button class="btn ghost" data-a="cancel">Back</button>`;
   else if(ask&&ask.t==='to')bar+=`<p class="lc-ask">Seven: swap hands with…</p>`+opp.filter(i=>i!==my).map(i=>`<button class="btn" data-to="${i}">${nm(i)} (${cards(gs.hands[i]).length})</button>`).join('')+`<button class="btn ghost" data-a="cancel">Back</button>`;
   else if(sel.length)bar+=`<p class="lc-ask">${sel.length>1?(isCombo(sel.map(i=>h[i]))?'Combo: the last card picked sets the colour.':'Chain: cards play in the order you picked them.'):'Tap a glowing card to add it, or play this one.'}</p><button class="btn acc" data-a="go">Play ${sel.length} card${sel.length>1?'s':''}</button><button class="btn ghost" data-a="clear">Clear</button>`;
   else{
    if(pend&&pend.t==='stack')bar+=`<p class="lc-ask">Stack a ${pend.k==='D'?'+2 or +4':'+4'} to pass it on, or pick up ${pend.n}.</p><button class="btn warn" data-a="accept">Pick up ${pend.n}</button>`;
    else if(gs.drawn)bar+=`<p class="lc-ask">You drew ${name(gs.drawn)}. Play it or keep it.</p><button class="btn" data-a="pass">Keep it</button>`;
    else bar+=`<button class="btn" data-a="draw">Draw${R.dtm?' until I can play':' a card'}</button>`;
   }
  }else bar+=`<p class="lc-ask">${my>=0?'Waiting for '+nm(gs.cur):nm(gs.cur)+' is playing'}…${R.jump&&my>=0&&h.includes(gs.top)?' You can jump in!':''}</p>`;
 }
 let end='';
 if(gs.phase!=='play'){
  const rows=N.map((n,i)=>`<tr${i===gs.rw?' class="win"':''}><td>${x.esc(n)}</td><td>${cards(gs.hands[i]).length} left</td><td>${gs.sc[i]}</td></tr>`).join('');
  const wi=gs.phase==='over'?gs.gw:gs.rw;
  end=`<div class="panel lc-end"><div class="ribbon"><b>${wi===my&&!x.local?'You win!':nm(wi)+' wins!'}</b><span>${gs.phase==='over'?'the game':'round '+gs.round} · +${gs.rs}</span></div><p>${gs.rs} points from the cards left in other hands.${gs.tgt?' First to '+gs.tgt+' wins.':''}</p><table class="sc"><tr><th>Player</th><th>Hand</th><th>Score</th></tr>${rows}</table>
  ${gs.phase==='round'?(x.isHost?'<button class="btn acc" data-a="next">Deal the next round</button>':'<p class="soft">Waiting for the host to deal…</p>'):x.endButtons}</div>`;
 }
 const idx=h.map((c,i)=>i);if(sorted)idx.sort((a,b)=>(h[a][0]===h[b][0]?0:'rygbk'.indexOf(h[a][0])-'rygbk'.indexOf(h[b][0]))||ORDERV.indexOf(h[a][1])-ORDERV.indexOf(h[b][1]));
 const card=i=>{const c=h[i],si=sel.indexOf(i);
  const can=sel.length?(si>=0||canAdd(R,h,sel,i)):firstOk(gs,my,c);
  return cardHTML(c,{i,dis:!can||!!ask,cls:(si>=0?'sel':can?'ok':'')+(si>=0&&sel.length>1?' n'+Math.min(si+1,9):'')})};
 /* fit the whole hand on screen: overlap the cards, and use more rows when the hand is big */
 const W=Math.max(220,(el.clientWidth||innerWidth-24)-8);
 let CW=innerWidth>=700?68:60,rows=1,per=idx.length,small=false;
 const lay=()=>{for(rows=1;rows<6;rows++){per=Math.ceil(idx.length/rows);if(per<=1||(W-CW)/(per-1)>=(small?20:23))break}};
 lay();if(rows>2){small=true;CW=Math.round(CW*.84);lay()}   /* a very big hand: smaller cards */
 const step=per>1?Math.min(CW+6,(W-CW)/(per-1)):0,ov=Math.floor(step-CW);
 const chunks=[];for(let r=0;r<idx.length;r+=per)chunks.push(idx.slice(r,r+per));
 const hand=chunks.map(ch=>`<div class="lc-row">${ch.map(card).join('')}</div>`).join('');
 const callB=gs.phase!=='play'||my<0?'':gs.vuln===my?`<button class="lc-call hot" data-a="call"><span>Last<br>card!</span></button>`
  :myTurn&&!ask&&!(pend&&(pend.t==='pick'||pend.t==='chal'))&&(h.length===2||(sel.length&&h.length-sel.length===1))?`<button class="lc-call${arm?' on':''}" data-a="arm" aria-pressed="${arm}"><span>${arm?'Called':'Last<br>card!'}</span></button>`:'';
 const rulesOn=Object.keys(RULES0).filter(k=>R[k]).map(k=>({stack:'Stacking',combo:'Combos',chain:'Chains',jump:'Jump-in',sz:'7-0',dtm:'Draw to match'})[k]);
 el.innerHTML=`<div class="lc-wrap"><div class="lc-felt${K>4?' many':''}"><div class="lc-wood"></div>${others.map(seat).join('')}${center}</div>
  ${colTag}<p class="log">${x.log}</p>${rulesOn.length?`<p class="lc-rules">${rulesOn.join(' · ')}</p>`:''}
  ${my>=0?`<div class="lc-tray${myTurn?' turn':''}"><div class="lc-bar">${bar}</div>${callB}<div class="lc-hand${rows>1?' multi':''}${small?' small':''}" style="--ov:${ov}px">${hand}</div>
   <div class="lc-me"><span class="lc-av me${myTurn?' on':''}" style="--ac:${avc(N[my])}">${x.esc(N[my].trim().slice(0,1).toUpperCase())}</span><b>${myTurn?'Your turn':x.esc(N[my])}</b><span>${h.length} card${h.length===1?'':'s'}${gs.tgt?' · '+gs.sc[my]+' pts':''}</span><button class="lnk" data-a="sort">${sorted?'Sorted':'Sort'}</button></div></div>`:`<div class="lc-bar">${bar}</div>`}
  ${end}</div>`;
 const send=a=>{sel=[];ask=null;arm=false;x.send(a)};
 const finish=()=>{const cs=sel.map(i=>h[i]).filter(Boolean);if(!cs.length){sel=[];ask=null;render(el,gs,x);return}const lastC=cs[cs.length-1];
  if(lastC[0]==='k'&&!(ask&&ask.col)){ask={t:'col'};render(el,gs,x);return}
  if(R.sz&&cs[0][1]==='7'&&h.length>cs.length&&!(ask&&ask.to!=null)){ask=Object.assign(ask||{},{t:'to'});render(el,gs,x);return}
  send({t:'play',cs,col:ask&&ask.col,to:ask&&ask.to,call:arm})};
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.i!=null&&b.closest('.lc-hand')){const i=+b.dataset.i,c=h[i];
   const si=sel.indexOf(i);
   if(si>=0){sel.splice(si);render(el,gs,x);return}
   if(sel.length){sel.push(i);render(el,gs,x);return}
   const more=h.some((d,j)=>j!==i&&canAdd(R,h,[i],j));
   sel=[i];if(more){render(el,gs,x);return}finish();return}
  if(b.dataset.wild){ask={t:'col',col:b.dataset.wild};finish();return}
  if(b.dataset.to!=null){ask=Object.assign(ask||{},{t:'to',to:+b.dataset.to});finish();return}
  if(b.dataset.col){send({t:'color',c:b.dataset.col});return}
  const a=b.dataset.a;if(!a)return;
  if(a==='arm'){arm=!arm;render(el,gs,x);return}
  if(a==='sort'){sorted=!sorted;render(el,gs,x);return}
  if(a==='cancel'){ask=null;sel=[];render(el,gs,x);return}
  if(a==='clear'){sel=[];render(el,gs,x);return}
  if(a==='go'){finish();return}
  send({t:a});
 };
 const d=el.querySelector('#lcDraw');if(d)d.onclick=e=>{e.stopPropagation();send({t:pend&&pend.t==='stack'?'accept':'draw'})};
}

const RULES=`<p>Get rid of all your cards. On your turn, play a card that matches the top card by <b>colour</b>, <b>number</b> or <b>symbol</b>, or play a Wild. If you can't (or don't want to), draw one card: if it can be played you may play it straight away, otherwise your turn ends.</p>
<ul><li><b>Skip</b>: the next player misses their turn.</li><li><b>Reverse</b>: play changes direction (with 2 players it works as a Skip).</li><li><b>Draw Two</b>: the next player draws 2 and misses their turn.</li><li><b>Wild</b>: you choose the colour in play.</li><li><b>Wild Draw Four</b>: you choose the colour and the next player draws 4 and misses their turn. You may only play it when you have no card of the colour in play. The next player can challenge: if you had one, you draw 4 instead; if you didn't, they draw 6.</li></ul>
<p><b>Last card:</b> when you play your second-to-last card, call <b>Last card</b>. If you forget and someone catches you before the next player begins their turn, you draw 2.</p>
<p><b>Scoring:</b> the first player out of cards scores the cards left in everyone else's hand: number cards face value, Skip, Reverse and Draw Two 20, Wilds 50. First to the target score wins.</p>
<p><b>House rules</b> (switch them on when you set up the table, or pick <b>Party rules</b> for all of them):</p>
<ul><li><b>Combos</b>: play several cards with the same number or symbol at once, any colours. The first must match; the last one sets the colour. Two Skips skip two players, two Draw Twos make the next player draw 4.</li>
<li><b>Action chains</b>: after a Skip, Reverse or Draw Two you may keep going with more cards of the <b>same colour</b> in the same turn, for example Red Skip then Red 7, or Blue Draw Two, Blue Skip, Blue 4. Every card but the last must be a Skip, Reverse or Draw Two; the last can be any card of that colour. All the actions add up: each Skip skips one more player, each Draw Two adds 2 cards for the next player.</li>
<li><b>Stacking</b>: answer a Draw Two with a Draw Two or Wild Draw Four, and a Wild Draw Four with another, to pass the growing pile on. The player who can't stack picks it all up. (No Wild Draw Four challenge with stacking.)</li>
<li><b>Jump-in</b>: holding the exact same card as the top card (same colour and number)? Play it at any time, even out of turn; play continues from you.</li>
<li><b>7-0</b>: play a 7 and swap hands with a player of your choice; play a 0 and everyone passes their hand to the next player.</li>
<li><b>Draw to match</b>: when you draw, keep drawing until you get a card you can play.</li></ul>`;

(window.GAMES=window.GAMES||{}).cards={id:'cards',name:'Last Card',min:2,max:8,bots:true,hidden:true,
 line:'Match colours and numbers, then shout Last card',
 opts:[{k:'tgt',label:'Play to',type:'select',def:500,choices:[[500,'500 points'],[250,'250 points'],[0,'One round']]},
  {k:'combo',label:'Combos: play same numbers or symbols together',type:'bool',def:false},{k:'chain',label:'Action chains: after a Skip, Reverse or Draw Two, add more cards of that colour',type:'bool',def:false},{k:'stack',label:'Stacking +2 and +4',type:'bool',def:false},
  {k:'jump',label:'Jump-in with an identical card',type:'bool',def:false},{k:'sz',label:'7 swaps hands, 0 passes hands',type:'bool',def:false},
  {k:'dtm',label:'Draw until you can play',type:'bool',def:false}],
 presets:[['Classic rules',{combo:false,chain:false,stack:false,jump:false,sz:false,dtm:false},'One card a turn, the rules on the box.'],['Party rules',{combo:true,chain:true,stack:true,jump:true,sz:true,dtm:false},'Combos, chains, stacking, jump-in and 7-0.']],
 setup,act,recover,turn,bot,render,rules:RULES,over:gs=>gs.phase==='over',_t:{canPlay,cards,fullDeck,pts,firstOk,isChain,isCombo}};
})();
