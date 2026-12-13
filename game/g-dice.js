/* Five Dice: the classic 13-round dice scoring game for 1 to 6 players. */
(()=>{
const CATS=[['Ones','Total of 1s'],['Twos','Total of 2s'],['Threes','Total of 3s'],['Fours','Total of 4s'],['Fives','Total of 5s'],['Sixes','Total of 6s'],
 ['Three of a kind','Total of all dice'],['Four of a kind','Total of all dice'],['Full house','25'],['Small straight','30'],['Large straight','40'],['Five of a kind','50'],['Chance','Total of all dice']];
const sum=d=>d.reduce((a,b)=>a+b,0);
const counts=d=>{const c=[0,0,0,0,0,0,0];for(const v of d)c[v]++;return c};
const run=d=>{const u=new Set(d);let best=0,cur=0;for(let v=1;v<=6;v++){cur=u.has(v)?cur+1:0;best=Math.max(best,cur)}return best};
/* score of dice d in category k for sheet sc; joker: five of a kind with its box already filled */
function value(d,k,sc){
 const c=counts(d),mx=Math.max(...c),five=mx===5,joker=five&&sc[11]!=null;
 if(k<6)return c[k+1]*(k+1);
 switch(k){case 6:return mx>=3?sum(d):0;case 7:return mx>=4?sum(d):0;
  case 8:return joker||(c.includes(3)&&c.includes(2))?25:0;case 9:return joker||run(d)>=4?30:0;case 10:return joker||run(d)>=5?40:0;
  case 11:return five?50:0;case 12:return sum(d)}
}
/* which boxes may be used: under the joker rule the matching upper box first, then any lower box, then any upper box */
function allowed(d,sc){
 const open=sc.map((v,i)=>v==null?i:-1).filter(i=>i>=0),c=counts(d),five=Math.max(...c)===5;
 if(!five||sc[11]==null)return open;
 const face=d[0]-1;if(sc[face]==null)return[face];
 const low=open.filter(i=>i>=6);return low.length?low:open;
}
const upper=sc=>sc.slice(0,6).reduce((a,v)=>a+(v||0),0);
const total=(sc,yb)=>sc.reduce((a,v)=>a+(v||0),0)+(upper(sc)>=63?35:0)+yb*100;

function setup(n,o){o=o||{};return{gs:{n,lk:Array(n).fill(o.lucky?1:0),sc:Array.from({length:n},()=>Array(13).fill(null)),yb:Array(n).fill(0),cur:0,dice:[1,2,3,4,5],held:[0,0,0,0,0],rolls:0,round:1,phase:'play',k:0},priv:{},log:'@0 starts. Up to three rolls a turn.'}}
function act(gs,P,s,a){
 if(gs.phase!=='play')return'The game is over';
 if(s!==gs.cur)return'Not your turn';
 if(a.t==='roll'){
  const lucky=gs.rolls>=3&&gs.lk&&gs.lk[s]>0;
  if(gs.rolls>=3&&!lucky)return'No rolls left: pick a box';
  if(lucky){gs.lk[s]--;gs.rolls=2}
  const keep=gs.rolls&&Array.isArray(a.keep)?a.keep.map(v=>v?1:0).slice(0,5):[0,0,0,0,0];
  gs.dice=gs.dice.map((v,i)=>keep[i]?v:1+(Math.random()*6|0));gs.held=keep;gs.rolls++;gs.k++;
  return{gs,log:'@'+s+(lucky?' uses the Lucky roll!':' rolls'+(gs.rolls>1?' again':'')+'.')+(Math.max(...counts(gs.dice))===5?' Five of a kind!':'')};
 }
 if(a.t==='score'){
  if(!gs.rolls)return'Roll first';
  const k=a.k,sc=gs.sc[s];
  if(!(k>=0&&k<13)||sc[k]!=null)return'That box is already used';
  if(!allowed(gs.dice,sc).includes(k))return'Five of a kind again: the joker rule says which box to use';
  const five=Math.max(...counts(gs.dice))===5;let log='';
  if(five&&sc[11]===50){gs.yb[s]++;log=' Bonus 100!'}
  const v=value(gs.dice,k,sc);sc[k]=v;
  log='@'+s+' scores '+v+' in '+CATS[k][0]+'.'+log;
  gs.rolls=0;gs.held=[0,0,0,0,0];
  gs.cur=(s+1)%gs.n;if(gs.cur===0)gs.round++;
  if(gs.round>13){gs.phase='over';gs.round=13}
  return{gs,log};
 }
 return'Unknown move';
}
const turn=gs=>gs.phase==='play'?gs.cur:-1;
function bot(gs,P,s){
 if(gs.phase!=='play'||s!==gs.cur)return null;
 const sc=gs.sc[s],d=gs.dice;
 if(!gs.rolls)return{t:'roll'};
 const ok=allowed(d,sc);
 const want=k=>{const v=value(d,k,sc);let w=v;
  if(k<6)w=v-(k+1)*3+(v>=(k+1)*3?4:0);
  else if(k===6||k===7)w=v-(k===6?15:8);else if(k===12)w=v-24;else if(k===11)w=v?80:-20;else w=v?v+8:-14;
  return w};
 const bestK=ok.slice().sort((a,b)=>want(b)-want(a))[0];
 const c=counts(d),mx=Math.max(...c);
 if(gs.rolls===3&&gs.lk&&gs.lk[s]&&want(bestK)<-6&&gs.round>4){let face=6,b=-1;for(let v=6;v>=1;v--){const w=c[v]*10+(sc[v-1]==null?3:0)+v*.3;if(w>b){b=w;face=v}}return{t:'roll',keep:d.map(v=>v===face?1:0)}}
 const done=(sc[11]==null&&mx===5)||(sc[10]==null&&run(d)>=5)||(sc[8]==null&&value(d,8,sc)===25&&mx<4);
 if(gs.rolls<3&&!done){
  let keep=[0,0,0,0,0];
  const r=run(d);
  if(r>=3&&(sc[9]==null||sc[10]==null)&&mx<3){const seen=new Set();keep=d.map(v=>{if(seen.has(v))return 0;seen.add(v);return 1});
   /* keep only the longest run */const u=[...new Set(d)].sort();let bs=[],cur=[];for(const v of u){if(cur.length&&v!==cur[cur.length-1]+1)cur=[];cur.push(v);if(cur.length>bs.length)bs=cur.slice()}
   const used=new Set();keep=d.map(v=>bs.includes(v)&&!used.has(v)?(used.add(v),1):0)}
  else{let face=6,b=-1;for(let v=6;v>=1;v--){const w=c[v]*10+(sc[v-1]==null?3:0)+v*.3;if(w>b){b=w;face=v}}
   keep=d.map(v=>v===face?1:0);
   if(c.includes(3)&&c.includes(2)&&sc[8]==null)keep=[1,1,1,1,1]}
  if(keep.some(v=>!v))return{t:'roll',keep};
 }
 return{t:'score',k:bestK};
}

/* ---------- view ---------- */
const PIPS={1:[[50,50]],2:[[28,28],[72,72]],3:[[28,28],[50,50],[72,72]],4:[[28,28],[72,28],[28,72],[72,72]],5:[[28,28],[72,28],[50,50],[28,72],[72,72]],6:[[28,24],[72,24],[28,50],[72,50],[28,76],[72,76]]};
const dieSVG=(v,blank)=>`<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="fdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#efe2cc"/></linearGradient></defs><rect x="5" y="8" width="90" height="90" rx="22" fill="#00000030"/><rect x="5" y="4" width="90" height="88" rx="22" fill="${blank?'#ffffff40':'url(#fdg)'}" stroke="#d8c6a8" stroke-width="2"/>${blank?'':PIPS[v].map(([x,y])=>`<circle cx="${x}" cy="${y-2}" r="9.5" fill="#2a1a10"/><circle cx="${x-2.5}" cy="${y-4.5}" r="3" fill="#ffffff40"/>`).join('')}</svg>`;
const AVC=['#d9452b','#2f6fd6','#2f9e5b','#c4561f','#8e44ad','#d0466a'];
const ICON={6:'3x',7:'4x',8:'FH',9:'SS',10:'LS',11:'5x',12:'?'};
const SHORT=['Ones','Twos','Threes','Fours','Fives','Sixes','3 of a kind','4 of a kind','Full house','Small straight','Large straight','Five of a kind','Chance'];
function combo(d){const c=counts(d),mx=Math.max(...c),r=run(d);
 return mx===5?'Five of a kind!':r>=5?'Large straight!':c.includes(3)&&c.includes(2)?'Full house!':r>=4?'Small straight':mx===4?'Four of a kind':''}
let hold=[0,0,0,0,0],holdK=-1,lastK=-1,viewS=-1,viewK=-1,full=false;
function render(el,gs,x){
 const my=x.my,N=x.names,myTurn=my===gs.cur&&gs.phase==='play',ck=gs.cur*100+gs.round;
 if(holdK!==ck||!gs.rolls){hold=[0,0,0,0,0];holdK=ck}
 if(viewK!==ck){viewK=ck;viewS=gs.cur}
 const V=gs.phase==='play'?viewS:(viewS>=0?viewS:0),isCur=V===gs.cur&&gs.phase==='play';
 const lockAll=gs.rolls>=3&&!(gs.lk&&gs.lk[gs.cur]);
 const rolled=gs.k!==lastK;lastK=gs.k;
 const sc=gs.sc[V],ok=isCur&&gs.rolls?allowed(gs.dice,sc):[];
 /* players and their running totals */
 const pl=N.map((n,s)=>`<button class="fd-pl${s===gs.cur&&gs.phase==='play'?' on':''}${s===V?' view':''}" data-v="${s}" aria-label="Show ${x.esc(n)}'s card"><span class="av" style="background:${AVC[s%AVC.length]}">${x.bots&&x.bots[s]?'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/></svg>':x.esc(n.trim().charAt(0).toUpperCase())}</span><span class="nm"><b>${s===my&&!x.local?'You':x.esc(n)}</b><small>${total(gs.sc[s],gs.yb[s])} pts</small></span></button>`).join('');
 const dice=gs.dice.map((v,i)=>`<button class="fd${hold[i]&&myTurn?' held':''}${rolled&&gs.rolls&&!gs.held[i]?' roll':''}" style="--d:${i*60}ms" data-h="${i}"${!myTurn||!gs.rolls||lockAll?' disabled':''} aria-pressed="${!!hold[i]}" aria-label="Die showing ${v}${hold[i]?', kept':''}">${dieSVG(v,!gs.rolls)}</button>`).join('');
 const cb=rolled&&gs.rolls?combo(gs.dice):'';
 const left=3-gs.rolls,lucky=gs.lk&&gs.lk[gs.cur];
 const pips=[0,1,2].map(i=>`<i class="${i<left?'on':''}"></i>`).join('');
 const canRoll=myTurn&&(gs.rolls<3||(lucky&&gs.lk[my]));
 const rollB=`<button class="fd-roll${canRoll?'':' off'}${gs.rolls>=3&&lucky?' lucky':''}" data-a="roll"${canRoll?'':' disabled'}><b>${gs.rolls>=3&&lucky?'Lucky':'Roll'}</b><span class="pp">${pips}</span></button>`;
 /* the score card as tiles: tap a glowing tile to score it */
 const best=ok.length?Math.max(...ok.map(k=>value(gs.dice,k,sc))):0;
 const tile=k=>{const v=sc[k],can=ok.includes(k),p=can?value(gs.dice,k,sc):0;
  const ic=k<6?`<span class="ic">${dieSVG(k+1)}</span>`:`<span class="ic t">${ICON[k]}</span>`;
  if(v!=null)return`<div class="tl done">${ic}<span class="lb">${SHORT[k]}</span><b>${v}</b></div>`;
  if(can&&myTurn)return`<button class="tl opt${p===best&&p>0?' best':''}${p?'':' zero'}" data-k="${k}">${ic}<span class="lb">${SHORT[k]}</span><b>${p}</b></button>`;
  if(can)return`<div class="tl ghost">${ic}<span class="lb">${SHORT[k]}</span><b>${p}</b></div>`;
  return`<div class="tl">${ic}<span class="lb">${SHORT[k]}</span><b class="e">${CATS[k][1].replace('Total of all dice','sum').replace(/^Total of (\d)s$/,'$1s')}</b></div>`};
 const up=upper(sc),pct=Math.min(100,up/63*100);
 const card=`<div class="fd-card"><div class="fd-ch"><b>${V===my&&!x.local?'Your card':x.esc(N[V])+'\'s card'}</b><span>Round ${gs.round} of 13</span></div>
  <div class="fd-grid">${[0,1,2,3,4,5].map(tile).join('')}</div>
  <div class="fd-bonus"><span>Upper bonus</span><div class="bar"><i style="width:${pct}%"></i></div><b>${up>=63?'+35':up+'/63'}</b></div>
  <div class="fd-grid">${[6,7,8,9,10,11,12].map(tile).join('')}</div>
  <div class="fd-tot">${gs.yb[V]?`<span>Five of a kind bonus +${gs.yb[V]*100}</span>`:''}<span class="sp"></span><span>Total</span><b>${total(sc,gs.yb[V])}</b></div></div>`;
 const head=N.map((n,s)=>`<th class="${s===gs.cur&&gs.phase==='play'?'on':''}${s===my?' me':''}">${x.esc(n)}</th>`).join('');
 const row=k=>`<tr><td>${SHORT[k]}</td>${N.map((n,s)=>`<td>${gs.sc[s][k]??''}</td>`).join('')}</tr>`;
 const table=full?`<div class="scroll"><table class="fd-sheet"><thead><tr><th>Box</th>${head}</tr></thead><tbody>${[0,1,2,3,4,5].map(row).join('')}<tr class="sum"><td>Upper bonus</td>${N.map((n,s)=>`<td>${upper(gs.sc[s])>=63?'+35':''}</td>`).join('')}</tr>${[6,7,8,9,10,11,12].map(row).join('')}<tr class="sum tot"><td>Total</td>${N.map((n,s)=>`<td>${total(gs.sc[s],gs.yb[s])}</td>`).join('')}</tr></tbody></table></div>`:'';
 let hint='';
 if(gs.phase==='play')hint=`${lucky?'<span class="lk">Lucky roll ready</span> ':''}${myTurn?(gs.rolls?(gs.rolls<3?'Tap dice to keep them, roll again, or score a glowing box.':'Score a glowing box.'):'Your turn: roll!'):x.esc(N[gs.cur])+' is rolling…'}`;
 let end='';
 if(gs.phase==='over'){const order=N.map((n,s)=>s).sort((a,b)=>total(gs.sc[b],gs.yb[b])-total(gs.sc[a],gs.yb[a]));
  end=`<div class="panel lc-end"><div class="ribbon"><b>${order[0]===my&&!x.local?'You win!':x.esc(N[order[0]])+' wins!'}</b><span>${total(gs.sc[order[0]],gs.yb[order[0]])} points</span></div><ol class="rank">${order.map(s=>`<li>${x.esc(N[s])} <b>${total(gs.sc[s],gs.yb[s])}</b></li>`).join('')}</ol>${x.endButtons}</div>`}
 el.innerHTML=`<div class="fdw"><div class="fd-pls">${pl}</div>
  <div class="fd-tray"><div class="fd-dice">${dice}</div>${cb?`<div class="fd-fx">${cb}</div>`:''}</div>
  <div class="fd-ctl">${gs.phase==='play'?rollB:''}<div class="fd-msg"><p class="hint">${hint}</p><p class="log">${x.log}</p></div></div>
  ${card}<button class="lnk" data-a="full">${full?'Hide the full score sheet':'Compare all players'}</button>${table}${end}</div>`;
 el.onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.h!=null){const i=+b.dataset.h;hold[i]=hold[i]?0:1;render(el,gs,x);return}
  if(b.dataset.v!=null){viewS=+b.dataset.v;render(el,gs,x);return}
  if(b.dataset.k!=null){x.send({t:'score',k:+b.dataset.k});return}
  if(b.dataset.a==='full'){full=!full;render(el,gs,x);return}
  if(b.dataset.a==='roll')x.send({t:'roll',keep:hold})};
}
const RULES=`<p>Thirteen rounds. On your turn roll the five dice up to three times: after each roll, keep any dice you like and roll the rest. Then write a score in one empty box of your column. Every box is used once, so sometimes you must take a 0.</p>
<ul><li><b>Ones to Sixes</b>: the total of that number. If these six boxes add up to 63 or more you get a <b>35 bonus</b>.</li>
<li><b>Three / Four of a kind</b>: at least 3 or 4 dice the same, scores the total of all five dice.</li><li><b>Full house</b>: three of one number and two of another, 25.</li>
<li><b>Small straight</b>: four in a row, 30. <b>Large straight</b>: five in a row, 40.</li><li><b>Five of a kind</b>: all five dice the same, 50. <b>Chance</b>: any dice, scores their total.</li>
<li>Each extra five of a kind scores a <b>100 bonus</b> if your Five of a kind box holds 50. It also works as a joker: you must use the matching upper box if it's free, otherwise any lower box at full value (25, 30, 40), otherwise take 0 in an upper box.</li></ul><p>Highest total after 13 rounds wins.</p><p><b>Kono twist</b> (optional): each player has one <b>Lucky roll</b> per game, a fourth roll to use on any turn.</p>`;
(window.GAMES=window.GAMES||{}).dice={id:'dice',name:'Five Dice',min:1,max:6,bots:true,line:'Roll, keep, roll again: fill 13 boxes for the best score',
 opts:[{k:'lucky',label:'Lucky roll: one extra roll per player, once a game',type:'bool',def:false}],
 presets:[['Classic rules',{lucky:false},'Three rolls a turn, thirteen rounds.'],['Kono twist',{lucky:true},'One extra Lucky roll per game.']],
 setup,act,recover:()=>({}),turn,bot,render,rules:RULES,over:gs=>gs.phase==='over',_t:{value,allowed,total}};
})();
