/* Truth or Dare for 2 to 12 players, with categories and an optional drinking rule. */
(()=>{
const C={
 ice:{name:'Icebreaker',sips:1,t:[
'What is the most embarrassing song on your phone?','What was your nickname as a kid, and who gave it to you?','What is the strangest food you have ever eaten?','Which celebrity would you swap lives with for a week?',
'What is the silliest thing you were scared of as a child?','What is the worst gift you have ever received?','If you could only eat one dish for the rest of your life, what would it be?','What is your most useless talent?',
'What is the last thing you searched for on your phone?','Who in this room would survive longest in the wild, and why?','What is the worst haircut you have ever had?','Which cartoon character do you secretly relate to?',
'What is the most childish thing you still do?','What is a smell you love that other people find weird?','What is the funniest thing that happened to you at school?','What is one thing you would never do, even for a lot of money?',
'Have you ever pretended to know a song and sung the wrong words? Which one?','What was your first job, and were you any good at it?','If you were an animal, which would you be and why?','What is your guilty-pleasure TV show?',
'What is the longest you have gone without showering?','What app do you waste the most time on?'],
 d:['Talk in a fake accent until your next turn.','Do your best impression of someone in the room and let them guess who it is.','Sing the chorus of the last song you listened to.','Dance with no music for 20 seconds.',
'Speak only in questions until your next turn.','Show the group the last photo in your camera roll (you can skip one private photo).','Do 10 squats while saying the alphabet backwards.','Tell a joke. If nobody laughs, do another dare.',
'Let the group choose a new ringtone-style sound you must make every time you laugh, until your next turn.','Act out your morning routine in 30 seconds, with no words.','Balance a spoon (or anything small) on your nose for 10 seconds.',
'Narrate what the person to your left is doing, like a nature documentary, for 30 seconds.','Make up a 4-line rap about the person to your right.','Hold a plank for 30 seconds.','Text a friend "I know what you did" and show the group the reply later.',
'Walk like a model across the room and back.','Say the names of everyone here backwards.','Pretend to be a news reporter announcing a funny fact about the group.']},
 deep:{name:'Personal and deep',sips:2,t:[
'What is something you have never forgiven yourself for?','When did you last cry, and why?','What is a fear you have never told anyone about?','What is the biggest lie you have ever told?',
'What is one thing you wish your parents had done differently?','What do you think people misunderstand most about you?','Which decision in your life do you most regret?','What is the hardest thing you have ever been through?',
'What does a perfect life look like for you in ten years?','Who do you miss the most right now?','What is something you are secretly proud of?','When did you feel most alone?',
'What is a dream you have given up on?','Is there someone you need to apologise to? Who?','What do you like least about yourself, and what do you like most?','What was the moment you felt most loved?',
'Have you ever felt jealous of someone in this room? What about?','If you had one year left to live, what would you change today?','What is a belief you held strongly that you changed your mind about?','What keeps you awake at night?',
'What part of your childhood shaped you the most?','What would you tell your 15-year-old self?'],
 d:['Tell the person to your right one thing you genuinely admire about them.','Share the story behind a scar, tattoo or meaningful object.','Call or text someone you have not spoken to in a long time and tell them you were thinking of them.',
'Look someone in the eyes for 30 seconds without laughing.','Write down one secret, fold it, and let the group decide if you must read it out next round.','Describe yourself in three honest words, then let the group add one.',
'Tell the group about your first heartbreak in under a minute.','Give a 30-second speech about the person you are most grateful for.','Let the group ask you one follow-up question about anything you have said tonight; you must answer.',
'Read out the last message you sent to a family member.','Say one thing you have never said out loud before.','Tell everyone here one thing you have learned from them.','Share your proudest moment, with the full story.',
'Name one habit you want to quit, and let the group set you a challenge for it.']},
 social:{name:'Social life',sips:2,t:[
'Who in this room do you text the most?','Have you ever ghosted someone? Why?','What is the most cringe thing you have ever posted online?','Who was the last person you stalked on social media?',
'Have you ever pretended to be busy to avoid someone here?','Which friend would you call at 3 a.m. in an emergency?','What is the worst date you have ever been on?','Have you ever read someone else\'s messages without permission?',
'Who is the most dramatic person you know?','What is the pettiest reason you stopped talking to someone?','Have you ever had a crush on a friend\'s partner?','What rumour have you heard about yourself?',
'Who here would you trust with your phone unlocked for a day?','What is the biggest argument you have had with a friend?','Have you ever lied about your age or job to impress someone?','Whose wedding or party would you never want to attend?',
'What is something you have done at work that you hope your boss never finds out?','Who here gives the worst advice?','Which ex do you still think about?','Have you ever screenshotted a conversation to send to someone else? What was it?',
'Who is the friend you have known the longest, and how did you meet?','What group chat are you most embarrassed to be in?'],
 d:['Let the person to your left post a harmless status or story on your account.','Send a voice note to the third person in your contacts singing "happy birthday".','Show the group your most recent search on a social app.',
'Like the oldest photo on a friend\'s profile.','Read your last three sent messages out loud (you can skip one).','Call a friend and tell them a made-up exciting news story; reveal it is a dare after 30 seconds.',
'Change your profile picture to one the group picks for one hour.','Text your crush or partner a compliment the group writes.','Let the group read your most recent group chat for 30 seconds.',
'Do your best impression of how someone here texts.','Write a short, funny review of the person to your right as if they were a restaurant.','Send "we need to talk" to a friend, then explain it is a game.',
'Let someone send one emoji of their choice to anyone in your contacts.','Show your screen time for today.']},
 spicy:{name:'Spicy (18+)',sips:3,adult:true,t:[
'What is your biggest turn-on?','What is the most adventurous place you have ever been intimate?','Have you ever had a dream about someone in this room?','What is a fantasy you have never told anyone?',
'What is the first thing you notice about someone you are attracted to?','Who here would you most like to kiss?','What is the most daring thing you have done in the bedroom?','Have you ever sent a risky photo? Did you regret it?',
'What is your biggest turn-off?','How old were you when you had your first kiss, and how did it go?','Have you ever been caught in an intimate moment?','What is the longest you have gone without sex?',
'Would you rather have a one-night stand or a friends-with-benefits arrangement? Why?','What is the cheesiest pick-up line that has actually worked on you?','Have you ever faked it?','Which body part of yours are you most confident about?',
'What is your ideal date that ends in a night together?','Have you ever had a crush on a teacher or boss?','What is something you would like to try but have been too shy to ask for?','Rate your kissing skills from 1 to 10, honestly.',
'Who was your most memorable hook-up and why?','What is the most attractive quality in a partner for you?'],
 d:['Give the person of your choice a 20-second shoulder massage, if they agree.','Whisper something flirty in the ear of the player to your left, if they are comfortable with it.','Do your most seductive dance for 20 seconds.',
'Describe your last kiss in detail without naming the person.','Send a flirty text to someone of your choice (or the person you are dating).','Let the group pick someone here for you to give a sincere, flirty compliment to.',
'Act out your best flirting technique on a pillow.','Read the last flirty message you sent, out loud.','Show the group your most flattering photo and explain why.','Kiss the person of your choice on the cheek, if they agree.',
'Give your best "come here" look to the player opposite you for 10 seconds.','Describe your dream partner using only three words, then pick who here comes closest.','Do a slow-motion hair flip and wink at the person to your right.',
'Let the player to your right choose a pet name you must call them until the end of the game.']},
 wild:{name:'Wild',sips:2,t:[
'What is the craziest thing you have ever done on a night out?','What is the most illegal thing you have ever done (that you can say out loud)?','Have you ever been kicked out of somewhere? What happened?','What is the weirdest place you have fallen asleep?',
'What is the most money you have wasted in one go?','Have you ever pretended to be sick to get out of something big?','What is the wildest rumour you have started?','What is the dumbest way you have hurt yourself?',
'What is the most impulsive thing you have ever bought?','Have you ever snuck out? Did you get caught?','What is the worst thing you have done while angry?','What is the most dangerous dare you have ever accepted?',
'What would you do if you were invisible for a day?','Who here would you take with you to rob a bank, and what would their job be?','What is the strangest thing you have done to get someone\'s attention?','What is your most chaotic travel story?',
'Have you ever crashed a party or event you were not invited to?','What is the longest you have stayed awake, and why?','What is the most out-of-character thing you have done?','What would your wildest friend say is your wildest moment?'],
 d:['Let the group draw a small moustache on you with a pen (or a filter).','Eat a spoonful of a condiment the group chooses.','Wear your clothes inside out until your next turn.','Do your best animal impression until someone guesses the animal.',
'Try to lick your elbow for 10 seconds.','Let the person to your left style your hair however they like.','Do 15 seconds of your most dramatic crying.','Speak in slow motion until your next turn.',
'Call a takeaway or shop and ask if they sell something ridiculous the group chooses, then hang up politely.','Let the group give you a new name that everyone must use until your next turn.','Hop on one foot until your next turn starts.',
'Put an ice cube (or something cold) down your shirt.','Do a dramatic reading of the terms and conditions of any app for 30 seconds.','Have a 30-second conversation with your shoe.','Swap one item of clothing with the person to your right.',
'Pretend you are a cat until someone gives you a treat or a scratch.']}
};
const KEYS=Object.keys(C);
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const order=(seed,len)=>{const r=rng(seed),a=[...Array(len).keys()];for(let i=len-1;i>0;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const hashS=s=>{let h=0;for(const ch of s)h=Math.imul(h^ch.charCodeAt(0),16777619);return h};

function setup(n,o){
 let cats=(o&&Array.isArray(o.cats)?o.cats:['ice','deep','social']).filter(k=>C[k]);if(!cats.length)cats=['ice'];
 return{gs:{n,cats,drinks:!!(o&&o.drinks),cur:0,card:null,pt:Array(n).fill(0),sip:Array(n).fill(0),skp:Array(n).fill(0),ptr:{},seed:Math.random()*1e9|0,turns:0,phase:'pick'},priv:{},log:'@0 goes first: truth or dare?'};
}
function act(gs,P,s,a){
 if(a.t==='end'){gs.phase='over';return{gs,log:'Game over!'}}
 if(gs.phase==='over')return'The game is over';
 if(a.t==='skipturn'){gs.card=null;gs.phase='pick';gs.cur=(gs.cur+1)%gs.n;return{gs,log:'Turn skipped. @'+gs.cur+' is up.'}}
 if(s!==gs.cur)return'Not your turn';
 if(a.t==='pick'){
  if(gs.phase!=='pick')return'Finish this card first';
  let y=a.y==='r'?(Math.random()<.5?'t':'d'):a.y;if(y!=='t'&&y!=='d')return'Truth or dare?';
  let c=gs.cats.includes(a.c)?a.c:gs.cats[Math.random()*gs.cats.length|0];
  const key=c+y,list=C[c][y],p=gs.ptr[key]||0;gs.ptr[key]=p+1;
  const i=order(gs.seed^hashS(key),list.length)[p%list.length];
  gs.card={c,y,i};gs.phase='card';return{gs,log:'@'+s+' picks '+(y==='t'?'Truth':'Dare')+' ('+C[c].name+').'};
 }
 if(a.t==='done'||a.t==='skip'){
  if(gs.phase!=='card')return'Pick truth or dare first';
  const c=gs.card.c;let log;
  if(a.t==='done'){gs.pt[s]++;log='@'+s+' did it! +1'}
  else{gs.skp[s]++;if(gs.drinks){gs.sip[s]+=C[c].sips;log='@'+s+' passes and drinks '+C[c].sips+' sip'+(C[c].sips>1?'s':'')+'.'}else{gs.pt[s]--;log='@'+s+' passes. −1'}}
  gs.card=null;gs.phase='pick';gs.cur=(s+1)%gs.n;gs.turns++;return{gs,log:log+' @'+gs.cur+' is up next.'};
 }
 return'Unknown move';
}
const turn=gs=>gs.phase==='over'?-1:gs.cur;
function render(el,gs,x){
 const my=x.my,N=x.names,mine=my===gs.cur&&gs.phase!=='over';
 const nm=i=>x.esc(N[i]);
 let main='';
 if(gs.phase==='pick'){
  main=`<div class="td-card td-pick"><p class="td-who">${mine?'Your turn':nm(gs.cur)+'\'s turn'}</p><h2>Truth or dare?</h2>`;
  if(mine)main+=`<div class="td-cats" role="group" aria-label="Category"><button class="chip${!pickCat?' on':''}" data-c="">Any</button>${gs.cats.map(k=>`<button class="chip${pickCat===k?' on':''}" data-c="${k}">${C[k].name}</button>`).join('')}</div>
   <div class="td-btns"><button class="btn big t" data-y="t">Truth</button><button class="btn big d" data-y="d">Dare</button></div><button class="btn ghost" data-y="r">Surprise me</button>`;
  else main+=`<p class="soft">Waiting for ${nm(gs.cur)} to choose…</p>`;
  main+='</div>';
 }else if(gs.phase==='card'){
  const k=gs.card,cat=C[k.c],text=cat[k.y][k.i];
  main=`<div class="td-card show ${k.y==='t'?'is-t':'is-d'} cat-${k.c}"><p class="td-who">${nm(gs.cur)}</p><p class="td-type">${k.y==='t'?'Truth':'Dare'} · ${cat.name}</p><h2>${x.esc(text)}</h2>
  ${mine?`<div class="td-btns"><button class="btn acc big" data-a="done">${k.y==='t'?'Answered':'Done it'}</button><button class="btn big" data-a="skip">${gs.drinks?'Pass: drink '+cat.sips+' sip'+(cat.sips>1?'s':''):'Pass (−1 point)'}</button></div>`:`<p class="soft">${gs.drinks?'If '+nm(gs.cur)+' passes, they drink '+cat.sips+'.':'Everyone watches…'}</p>`}
  ${cat.adult?'<p class="td-note">Anyone can say no to a card that involves them, no explanation needed.</p>':''}</div>`;
 }else{
  const order=N.map((n,i)=>i).sort((a,b)=>gs.pt[b]-gs.pt[a]);
  main=`<div class="panel"><h2>Most daring: ${nm(order[0])}</h2>${x.endButtons}</div>`;
 }
 const board=`<table class="sc td-sc"><tr><th>Player</th><th>Points</th>${gs.drinks?'<th>Sips</th>':''}<th>Passes</th></tr>${N.map((n,i)=>`<tr${i===gs.cur&&gs.phase!=='over'?' class="on"':''}><td>${x.esc(n)}</td><td>${gs.pt[i]}</td>${gs.drinks?`<td>${gs.sip[i]}</td>`:''}<td>${gs.skp[i]}</td></tr>`).join('')}</table>`;
 el.innerHTML=`<div class="td">${main}<p class="log">${x.log}</p>${board}${gs.drinks?'<p class="soft small">Drinking mode: 18+ and legal drinking age only. Water counts as a drink, and nobody has to drink.</p>':''}${x.isHost&&gs.phase!=='over'?`<div class="row">${!mine&&!x.local?`<button class="btn ghost" data-a="skipturn">Skip ${nm(gs.cur)}'s turn</button>`:''}<button class="btn ghost" data-a="end">End the game</button></div>`:''}</div>`;
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.c!=null){pickCat=b.dataset.c;render(el,gs,x);return}
  if(b.dataset.y){x.send({t:'pick',y:b.dataset.y,c:pickCat||undefined});pickCat='';return}
  if(b.dataset.a)x.send({t:b.dataset.a})};
}
let pickCat='';
const RULES=`<p>Take turns. On your turn choose <b>Truth</b> (answer the question honestly) or <b>Dare</b> (do the challenge), and pick a category or leave it on Any. Everyone sees the same card.</p>
<ul><li>Answer or do it: +1 point.</li><li>Pass: −1 point, or in drinking mode take the sips shown (1 to 3 depending on the category).</li>
<li>Categories: Icebreaker, Personal and deep, Social life, Wild, and Spicy (adults only).</li><li>Anyone can refuse a card that involves them. Play kind: the point is fun, not embarrassment.</li></ul>`;
(window.GAMES=window.GAMES||{}).dare={id:'dare',name:'Truth or Dare',min:2,max:12,bots:false,line:'Deep questions, social secrets, spicy dares',
 opts:[{k:'cats',label:'Categories',type:'multi',def:['ice','deep','social'],choices:KEYS.map(k=>[k,C[k].name])},
  {k:'drinks',label:'Drinking mode (passing means sips)',type:'bool',def:false}],
 adultNote:'Spicy and drinking mode are for adults only (18+, and legal drinking age for drinks).',
 setup,act,recover:()=>({}),turn,bot:()=>null,render,rules:RULES,over:gs=>gs.phase==='over',_t:{C}};
})();
