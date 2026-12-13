/* Last Card: a colour-matching shedding game for 2 to 8 players.
   Deck of 108: in each of four colours one 0, two each of 1-9, Skip, Reverse and Draw Two; plus 4 Wild and 4 Wild Draw Four.
   Cards are two-letter codes: colour (r y g b, k for wild) + value (0-9, S skip, R reverse, D draw two, W wild, F wild draw four). */
(()=>{
const COLS=['r','y','g','b'],CN={r:'Red',y:'Gold',g:'Green',b:'Blue'};
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const cards=h=>h?h.match(/../g):[];
const pts=c=>c[0]==='k'?50:/\d/.test(c[1])?+c[1]:20;
function fullDeck(){const d=[];for(const c of COLS){d.push(c+'0');for(const v of'123456789SRD')d.push(c+v,c+v)}for(let i=0;i<4;i++)d.push('kW','kF');return d}
const canPlay=(gs,c)=>c[0]==='k'||c[0]===gs.col||(gs.top[0]!=='k'&&c[1]===gs.top[1]);
const nxt=(gs,i,k=1)=>((i+gs.dir*k)%gs.n+gs.n)%gs.n;
const name=(c,col)=>{const v=c[1];const base=v==='S'?'Skip':v==='R'?'Reverse':v==='D'?'Draw Two':v==='W'?'Wild':v==='F'?'Wild Draw Four':v;return c[0]==='k'?base+(col?' ('+CN[col]+')':''):CN[c[0]]+' '+base};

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
 const gs={n,sc:Array(n).fill(0),tgt:o&&o.tgt!=null?+o.tgt:500,round:1,dealer:Math.random()*n|0,gw:-1},P={};
 const log=deal(gs,P);return{gs,priv:P,log};
}

function endRound(gs,w){
 let s=0;for(let i=0;i<gs.n;i++)if(i!==w)for(const c of cards(gs.hands[i]))s+=pts(c);
 gs.sc[w]+=s;gs.rw=w;gs.rs=s;
 if(gs.tgt===0||gs.sc[w]>=gs.tgt){gs.phase='over';gs.gw=w}else gs.phase='round';
 return' @'+w+' is out of cards and scores '+s+'!';
}

function act(gs,P,s,a){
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
 if(s!==gs.cur)return'Not your turn';
 const hand=cards(gs.hands[s]);let log='';
 if(gs.vuln>=0)gs.vuln=-1;   /* the next player began their turn: too late to catch */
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
  return'Accept the 4 cards or challenge';
 }
 if(a.t==='draw'){
  if(gs.drawn)return'You already drew';
  const c=drawOne(gs,P,s);
  if(c&&canPlay(gs,c)){gs.drawn=c;return{gs,log:'@'+s+' draws a card.'}}
  gs.cur=nxt(gs,s);return{gs,log:'@'+s+' draws and passes.'};
 }
 if(a.t==='pass'){
  if(!gs.drawn)return'Draw a card first';
  gs.drawn='';gs.cur=nxt(gs,s);return{gs,log:'@'+s+' keeps the card and passes.'};
 }
 if(a.t!=='play')return'Unknown move';
 const c=a.c;
 if(typeof c!=='string'||!hand.includes(c))return'You don\'t have that card';
 if(gs.drawn&&c!==gs.drawn)return'You can only play the card you just drew';
 if(!canPlay(gs,c))return'That card doesn\'t match '+CN[gs.col]+' or '+name(gs.top);
 if(c[0]==='k'&&!COLS.includes(a.col))return'Pick a colour';
 if(c==='kF'){P.ill=hand.some(h=>h[0]===gs.col);gs.prev=gs.col}
 hand.splice(hand.indexOf(c),1);gs.hands[s]=hand.join('');
 P.disc.push(gs.top);gs.top=c;gs.col=c[0]==='k'?a.col:c[0];gs.drawn='';gs.pile=P.disc.length+1;gs.last={s,c};
 log='@'+s+' plays '+name(c,c[0]==='k'?a.col:'')+'.';
 const t=nxt(gs,s),out=!hand.length;
 if(c[1]==='S'){gs.cur=nxt(gs,s,2);log+=' @'+t+' is skipped.'}
 else if(c[1]==='R'){if(gs.n===2){gs.cur=s;log+=' @'+t+' is skipped.'}else{gs.dir*=-1;gs.cur=nxt(gs,s);log+=' Direction reversed.'}}
 else if(c[1]==='D'){drawN(gs,P,t,2);gs.cur=nxt(gs,s,2);log+=' @'+t+' draws 2 and is skipped.'}
 else if(c==='kF'){if(out){drawN(gs,P,t,4);log+=' @'+t+' draws 4.'}else{gs.pend={t:'chal',by:s};gs.cur=t}}
 else gs.cur=t;
 if(out)return{gs,log:log+endRound(gs,s)};
 if(hand.length===1){if(a.call)log+=' Last card!';else gs.vuln=s}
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
 if(gs.vuln>=0&&gs.vuln!==s&&Math.random()<.3)return{t:'catch'};
 if(gs.vuln===s&&Math.random()<.6)return{t:'call'};
 if(s!==gs.cur)return null;
 const h=cards(gs.hands[s]),cnt={r:0,y:0,g:0,b:0};for(const c of h)if(c[0]!=='k')cnt[c[0]]++;
 const best=COLS.slice().sort((a,b)=>cnt[b]-cnt[a])[0];
 if(gs.pend&&gs.pend.t==='pick')return{t:'color',c:best};
 if(gs.pend&&gs.pend.t==='chal')return{t:Math.random()<.2?'challenge':'accept'};
 const call=h.length===2&&Math.random()<.95;
 if(gs.drawn)return Math.random()<.9?{t:'play',c:gs.drawn,col:best,call}:{t:'pass'};
 const ok=h.filter(c=>canPlay(gs,c));
 if(!ok.length)return{t:'draw'};
 const nextLow=cards(gs.hands[nxt(gs,s)]).length<=2;
 const score=c=>c==='kF'?-50:c==='kW'?-20:(cnt[c[0]]*3+(/[SRD]/.test(c[1])?(nextLow?30:4):0)+(+c[1]||0)*.3);
 /* a Wild Draw Four is only played when nothing else is legal (a fair play can't be challenged) */
 const fair=ok.filter(c=>c!=='kF');const pick=(fair.length?fair:ok).sort((a,b)=>score(b)-score(a))[0];
 return{t:'play',c:pick,col:best,call};
}

/* ---------- view ---------- */
const GL={S:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6.5 17.5l11-11" stroke="currentColor" stroke-width="3"/></svg>',
 R:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13l-3-3M20 15H7l3 3"/></svg>',
 D:'+2',F:'+4',W:'<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.6L21.5 9l-5.3 4.5L18 20.5 12 16.8 6 20.5l1.8-7L2.5 9l6.9-.4z" fill="currentColor"/></svg>'};
const glyph=v=>GL[v]||v;
function cardHTML(c,o={}){
 const v=c[1],k=c[0]==='k';
 return`<button class="lc c-${k?(o.col?'k k-'+o.col:'k'):c[0]}${o.cls?' '+o.cls:''}" data-c="${c}"${o.dis?' disabled':''} aria-label="${name(c,o.col)}"><span class="cn">${glyph(v)}</span><span class="cm">${glyph(v)}</span><span class="cn cb">${glyph(v)}</span></button>`;
}
let arm=false,wildFor='',seenLast=null;
function render(el,gs,x){
 const my=x.my,N=x.names,h=my>=0?cards(gs.hands[my]):[],myTurn=my===gs.cur&&gs.phase==='play';
 if(!myTurn){wildFor='';if(h.length!==2)arm=false}
 const opp=[];for(let k=1;k<=gs.n;k++){const i=(Math.max(my,0)+k)%gs.n;if(i===my)continue;opp.push(i)}
 if(my<0)opp.unshift(opp.pop());
 const nm=i=>x.esc(N[i]);
 const seat=i=>`<div class="lc-opp${i===gs.cur&&gs.phase==='play'?' on':''}"><b>${nm(i)}</b><span class="backs">${'<i></i>'.repeat(Math.min(cards(gs.hands[i]).length,9))}</span><small>${cards(gs.hands[i]).length} card${cards(gs.hands[i]).length===1?'':'s'}${gs.vuln===i?' · no call!':''}</small>${gs.tgt?`<em>${gs.sc[i]} pts</em>`:''}</div>`;
 let center='';
 const fresh=gs.last&&JSON.stringify(gs.last)!==seenLast;seenLast=JSON.stringify(gs.last);
 center=`<div class="lc-mid"><button class="lc-deck" id="lcDraw"${myTurn&&!gs.drawn&&!gs.pend?'':' disabled'} aria-label="Draw a card"><span>${gs.dn}</span></button>
  <div class="lc-pile">${cardHTML(gs.top,{col:gs.top[0]==='k'?gs.col:'',cls:fresh?'pop':''})}</div>
  <div class="lc-info"><span class="dot d-${gs.col||'k'}"></span>${gs.col?CN[gs.col]:'Colour to pick'}<br><span class="dir">${gs.dir>0?'↻':'↺'}</span> ${gs.dir>0?'Clockwise':'Counter-clockwise'}</div></div>`;
 let bar='';
 if(gs.phase==='play'){
  if(gs.vuln>=0&&gs.vuln!==my&&(my>=0||x.local))bar+=`<button class="btn warn" data-a="catch">Catch ${nm(gs.vuln)}!</button>`;
  if(gs.vuln===my&&my>=0)bar+=`<button class="btn acc" data-a="call">Last card!</button>`;
  if(myTurn){
   if(gs.pend&&gs.pend.t==='pick')bar+=`<span class="lc-ask">Pick the starting colour</span>`+COLS.map(c=>`<button class="btn col c-${c}" data-col="${c}">${CN[c]}</button>`).join('');
   else if(gs.pend&&gs.pend.t==='chal')bar+=`<span class="lc-ask">${nm(gs.pend.by)} played Wild Draw Four. Take 4 cards, or challenge: if they had a ${CN[gs.prev]} card they draw 4 instead; if not, you draw 6.</span><button class="btn" data-a="accept">Take 4</button><button class="btn warn" data-a="challenge">Challenge</button>`;
   else if(wildFor)bar+=`<span class="lc-ask">Choose a colour</span>`+COLS.map(c=>`<button class="btn col c-${c}" data-wild="${c}">${CN[c]}</button>`).join('')+`<button class="btn ghost" data-a="nowild">Cancel</button>`;
   else{
    if(gs.drawn)bar+=`<span class="lc-ask">You drew ${name(gs.drawn)}. Play it or keep it.</span><button class="btn" data-a="pass">Keep it</button>`;
    else bar+=`<button class="btn" data-a="draw">Draw a card</button>`;
    if(h.length===2)bar+=`<button class="btn${arm?' acc':' ghost'}" data-a="arm" aria-pressed="${arm}">${arm?'Last card called ✓':'Call Last card'}</button>`;
   }
  }else if(gs.phase==='play')bar+=`<span class="lc-ask">${my>=0?'Waiting for '+nm(gs.cur):nm(gs.cur)+' is playing'}…</span>`;
 }
 let end='';
 if(gs.phase!=='play'){
  const rows=N.map((n,i)=>`<tr${i===gs.rw?' class="win"':''}><td>${x.esc(n)}</td><td>${cards(gs.hands[i]).length} left</td><td>${gs.sc[i]}</td></tr>`).join('');
  end=`<div class="panel"><h2>${gs.phase==='over'?nm(gs.gw)+' wins the game!':nm(gs.rw)+' wins round '+gs.round}</h2><p>${gs.rs} points from the cards left in other hands.${gs.tgt?' First to '+gs.tgt+' wins.':''}</p><table class="sc"><tr><th>Player</th><th>Hand</th><th>Score</th></tr>${rows}</table>
  ${gs.phase==='round'?(x.isHost?'<button class="btn acc" data-a="next">Deal the next round</button>':'<p class="soft">Waiting for the host to deal…</p>'):x.endButtons}</div>`;
 }
 const hand=h.map(c=>cardHTML(c,{dis:!myTurn||!!gs.pend||!canPlay(gs,c)||(gs.drawn&&c!==gs.drawn),cls:myTurn&&!gs.pend&&canPlay(gs,c)&&(!gs.drawn||c===gs.drawn)?'ok':''})).join('');
 el.innerHTML=`<div class="lc-wrap"><div class="lc-opps">${opp.map(seat).join('')}</div>${center}<p class="log">${x.log}</p>
  <div class="lc-bar">${bar}</div>${my>=0?`<div class="lc-hand${myTurn?' turn':''}">${hand}</div><p class="soft mine">${x.esc(N[my])}${my===gs.cur&&gs.phase==='play'?' · your turn':''} · ${h.length} card${h.length===1?'':'s'}${gs.tgt?' · '+gs.sc[my]+' pts':''}</p>`:''}${end}</div>`;
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.c&&b.closest('.lc-hand')){const c=b.dataset.c;if(c[0]==='k'){wildFor=c;render(el,gs,x);return}x.send({t:'play',c,call:arm});arm=false;return}
  if(b.dataset.wild){x.send({t:'play',c:wildFor,col:b.dataset.wild,call:arm});wildFor='';arm=false;return}
  if(b.dataset.col){x.send({t:'color',c:b.dataset.col});return}
  const a=b.dataset.a;if(!a)return;
  if(a==='arm'){arm=!arm;render(el,gs,x);return}
  if(a==='nowild'){wildFor='';render(el,gs,x);return}
  x.send({t:a});
 };
 const d=el.querySelector('#lcDraw');if(d)d.onclick=e=>{e.stopPropagation();x.send({t:'draw'})};
}

const RULES=`<p>Get rid of all your cards. On your turn, play one card that matches the top card by <b>colour</b>, <b>number</b> or <b>symbol</b>, or play a Wild. If you can't (or don't want to), draw one card: if it can be played you may play it straight away, otherwise your turn ends.</p>
<ul><li><b>Skip</b>: the next player misses their turn.</li><li><b>Reverse</b>: play changes direction (with 2 players it works as a Skip).</li><li><b>Draw Two</b>: the next player draws 2 and misses their turn.</li><li><b>Wild</b>: you choose the colour in play.</li><li><b>Wild Draw Four</b>: you choose the colour and the next player draws 4 and misses their turn. You may only play it when you have no card of the colour in play. The next player can challenge: if you had one, you draw 4 instead; if you didn't, they draw 6.</li></ul>
<p><b>Last card:</b> when you play your second-to-last card, call <b>Last card</b>. If you forget and someone catches you before the next player begins their turn, you draw 2. No stacking of draw cards.</p>
<p><b>Scoring:</b> the first player out of cards scores the cards left in everyone else's hand: number cards face value, Skip, Reverse and Draw Two 20, Wilds 50. First to the target score wins.</p>`;

(window.GAMES=window.GAMES||{}).cards={id:'cards',name:'Last Card',min:2,max:8,bots:true,hidden:true,
 line:'Match colours and numbers, then shout Last card',
 opts:[{k:'tgt',label:'Play to',type:'select',def:500,choices:[[500,'500 points'],[250,'250 points'],[0,'One round']]}],
 setup,act,recover,turn,bot,render,rules:RULES,over:gs=>gs.phase==='over',_t:{canPlay,cards,fullDeck,pts}};
})();
