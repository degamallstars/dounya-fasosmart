/* Truth or Dare for 2 to 12 players: soft to extreme categories, an optional drinking rule, twist cards and spin the bottle. */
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
 flirty:{name:'Flirty 18+',sips:2,adult:true,t:[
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
'Pretend you are a cat until someone gives you a treat or a scratch.']},
 party:{name:'Party (drinks)',sips:2,drinks:true,t:[
'Take a sip for every person you have kissed this year, then say who the last one was.','What is the drunkest you have ever been, and what happened?','Have you ever texted an ex while drunk? What did you say?',
'Have you ever woken up somewhere with no idea how you got there?','Who here is most likely to get kicked out of a bar tonight?','Have you ever kissed a stranger at a party?',
'What is the most embarrassing thing you have done drunk?','Tell us about your worst night out in 30 seconds.','Who here would you pick as your drinking partner on holiday?',
'Have you ever been sick in public after drinking?','What is your most shameful drunk food order?','Have you ever lied about how much you drank? To who?','What drink have you sworn never to touch again, and why?',
'Who here do you think has the best party story? Make them tell it, or drink.'],
 d:['Everyone who has ever kissed someone in this room drinks.','Waterfall: everyone starts drinking with you, and nobody may stop until the person before them stops.','Take a sip without using your hands.',
'Make a toast to the player on your left; everyone drinks to it.','Pick a drinking buddy: until your next turn, whenever you drink they drink too.','Everyone with a crush right now drinks.',
'Never have I ever: say one. Everyone who has done it drinks.','Name a category (drinks, cars, rappers…). Going round, the first player who can\'t name one drinks.','Finish your drink, or do the next dare twice.',
'Last person to touch their nose drinks.','Mix a drink for the player on your right from what is on the table; they must taste it.','Everyone who is single drinks; everyone who is taken drinks twice.',
'Thumb master: until your next turn, when you put your thumb on the table, the last player to copy you drinks.','Speak in a fake accent until your next turn; every slip is a sip.',
'Rhyme time: say a word; going round, each player rhymes it. The first to fail drinks.','Link arms with a player of your choice and drink together.']},
 hot:{name:'Hot 18+',sips:3,adult:true,t:[
'What is your favourite position, and why?','What is the most times you have had sex in one day?','Have you ever had sex somewhere you could have been caught? Where?','What is the kinkiest thing you have ever done?',
'Have you ever been tied up, or tied someone up?','What is your go-to move to get someone into bed?','Have you ever hooked up with someone without knowing their name?','Morning, afternoon or night: when do you like it best?',
'What have you done in bed that you would never tell your family?','How many people have you sent nudes to?','What is the most embarrassing thing that has happened to you during sex?','Lights on or lights off, and why?',
'Who here do you think is the best kisser, and what makes you think so?','What is the wildest place you have had a quickie?','Which fantasy would you act out tonight if you could?','Have you ever role-played in bed? As who?',
'Rate your last time from 1 to 10, and explain the score.','Have you ever been walked in on? What happened next?','What is the biggest age gap you have had with a partner?','What part of your body do you most like being kissed?',
'Have you ever hooked up with two different people in the same week?','What is the sexiest thing someone has ever said to you?'],
 d:['Give a 30-second lap dance to a player who agrees.','Kiss the player of your choice for 5 seconds, if they agree.','Take off one item of clothing (jewellery and socks don\'t count).','Demonstrate your favourite position using a pillow.',
'Whisper your dirtiest thought to the player on your right.','Do a body shot off a player who agrees (water or juice works too).','Moan as convincingly as you can for 10 seconds.','Sit on the lap of the player to your right until your next turn, if they agree.',
'Kiss the neck of a player who agrees.','Show the group the flirtiest message conversation on your phone (names can be hidden).','Spend 60 seconds alone in another room with a player the group picks, if you both agree.',
'Blindfold yourself and guess who is kissing your cheek.','Describe out loud what you would do on a perfect night with your celebrity crush.','Give the player of your choice a slow kiss on the hand, wrist and arm, if they agree.',
'Swap one item of clothing with a player of your choice until the end of the round.','Let the group pick a player for you to flirt with, full effort, for 30 seconds.','Bite your lip and stare at the player of your choice until they look away or laugh.',
'Send a spicy text to your partner or crush, worded by the group.']},
 xxx:{name:'Extreme 18+',sips:4,adult:true,t:[
'Describe the best sex you have ever had.','Have you ever had a threesome? Would you?','How many people have you slept with?','What is your biggest kink that nobody here knows about?',
'Have you ever slept with a friend\'s ex?','Have you ever filmed yourself during sex?','What is the most adventurous toy you have used?','When did you last fake it, and why?',
'Which player here would you most like to see naked?','Have you ever had sex with someone the same day you met them?','What is the dirtiest message you have ever sent?','Who was your worst time in bed, and what went wrong?',
'Have you ever been in an open relationship or swapped partners?','What is one thing you have always wanted to try in bed but haven\'t?','What is the riskiest place you have had sex, with a real chance of getting caught?','What turns you on that you are a bit embarrassed about?',
'Have you ever had a sex dream about someone here? Describe it.','How long was your longest session?','What is your number one rule in bed?','Have you ever hooked up with someone at work? How far did it go?',
'What is the most people you have kissed in one night?','If you had to sleep with one player here, who would it be?'],
 d:['Take off two items of clothing.','Let the player to your left take off one item of your clothing, if you both agree.','Make out with a player of your choice for 15 seconds, if they agree.','Stay in your underwear until your next turn, or take the pass penalty.',
'Let the group choose a player to give you a 30-second lap dance, if they agree.','Kiss a player who agrees wherever they point to (above the underwear line).','Recreate your favourite position with a willing player, fully clothed, for 10 seconds.',
'Spend 2 minutes alone in another room with a player the group chooses, if you both agree.','Let the player on your right blindfold you and kiss you somewhere, if you both agree.','Strip one item of clothing as a tease, to music the group picks.',
'Show the group the last spicy photo you took, or take the pass penalty.','Lick a drop of drink, cream or chocolate off a willing player\'s neck or collarbone.','Describe in detail what you would do to a player of your choice if you were alone together.',
'Everyone votes on a player you must kiss; they choose cheek or lips.','Fake an orgasm as convincingly as you can for 10 seconds.','Swap tops with a player of your choice for the rest of the game.',
'Give a player of your choice a sensual massage for 60 seconds, where they say.','Let the group read your last 10 messages with your partner or crush.']}
};
const KEYS=Object.keys(C),ADULT=KEYS.filter(k=>C[k].adult);
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const order=(seed,len)=>{const r=rng(seed),a=[...Array(len).keys()];for(let i=len-1;i>0;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const hashS=s=>{let h=0;for(const ch of s)h=Math.imul(h^ch.charCodeAt(0),16777619);return h};
const TW={double:['Double or nothing','Do it for +2. Passing costs double.'],potato:['Hot potato','You may hand this card to another player instead. They can\'t pass it back.'],group:['Everyone plays','Everyone does this one too. Whoever refuses takes the pass penalty.']};
const TWK=Object.keys(TW);

function setup(n,o){
 o=o||{};const drinks=!!o.drinks;
 let cats=(Array.isArray(o.cats)?o.cats:['ice','deep','social']).filter(k=>C[k]&&(drinks||!C[k].drinks));if(!cats.length)cats=['ice'];
 return{gs:{n,cats,drinks,tw:o.twists!==false,spin:!!o.spin,cur:0,card:null,pt:Array(n).fill(0),sip:Array(n).fill(0),skp:Array(n).fill(0),ptr:{},seed:Math.random()*1e9|0,turns:0,sp:0,phase:'pick'},priv:{},log:'@0 goes first: truth or dare?'};
}
function nextUp(gs){
 if(gs.spin&&gs.n>2){let r;do{r=Math.random()*gs.n|0}while(r===gs.cur);gs.cur=r}else gs.cur=(gs.cur+1)%gs.n;
 gs.sp++;
}
function act(gs,P,s,a){
 if(a.t==='end'){gs.phase='over';return{gs,log:'Game over!'}}
 if(gs.phase==='over')return'The game is over';
 if(a.t==='skipturn'){gs.card=null;gs.phase='pick';nextUp(gs);return{gs,log:'Turn skipped. @'+gs.cur+' is up.'}}
 const doer=gs.card?gs.card.who:gs.cur;
 if(s!==gs.cur&&s!==doer)return'Not your turn';
 if(a.t==='pick'){
  if(gs.phase!=='pick')return'Finish this card first';
  let y=a.y==='r'?(Math.random()<.5?'t':'d'):a.y;if(y!=='t'&&y!=='d')return'Truth or dare?';
  const c=gs.cats.includes(a.c)?a.c:gs.cats[Math.random()*gs.cats.length|0];
  const key=c+y,list=C[c][y],p=gs.ptr[key]||0;gs.ptr[key]=p+1;
  const i=order(gs.seed^hashS(key),list.length)[p%list.length];
  const tw=gs.tw&&Math.random()<.2?TWK[Math.random()*TWK.length|0]:'';
  gs.card={c,y,i,tw,who:gs.cur};gs.phase='card';
  return{gs,log:'@'+gs.cur+' picks '+(y==='t'?'Truth':'Dare')+' ('+C[c].name+').'+(tw?' Twist: '+TW[tw][0]+'!':'')};
 }
 if(a.t==='give'){
  if(gs.phase!=='card'||gs.card.tw!=='potato')return'This card can\'t be handed on';
  if(!(a.to>=0&&a.to<gs.n)||a.to===gs.card.who)return'Pick another player';
  const from=gs.card.who;gs.card.who=a.to;gs.card.tw='given';return{gs,log:'@'+from+' hands the card to @'+a.to+'!'};
 }
 if(a.t==='done'||a.t==='skip'){
  if(gs.phase!=='card')return'Pick truth or dare first';
  const c=gs.card.c,d=gs.card.who,m=gs.card.tw==='double'?2:1;let log;
  if(a.t==='done'){gs.pt[d]+=m;log='@'+d+' did it! +'+m}
  else{gs.skp[d]++;if(gs.drinks){const n=C[c].sips*m;gs.sip[d]+=n;log='@'+d+' passes and drinks '+n+' sip'+(n>1?'s':'')+'.'}else{gs.pt[d]-=m;log='@'+d+' passes. −'+m}}
  gs.card=null;gs.phase='pick';gs.turns++;nextUp(gs);return{gs,log:log+' @'+gs.cur+' is up next.'};
 }
 return'Unknown move';
}
const turn=gs=>gs.phase==='over'?-1:gs.card?gs.card.who:gs.cur;
let pickCat='',ang=0,lastSp=-1,timerEnd=0,timerI=0,endArm=0,spinUntil=0,lastPt=null,timerLen=30;
const AVC=['#d9452b','#2f6fd6','#2f9e5b','#c4561f','#8e44ad','#d0466a','#1f8a8a','#b8860b'];
const FLAME='<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3-1-5 1-8z"/></svg>';
const heat=c=>`<span class="td-heat" aria-label="Heat ${c.sips} of 4">${[1,2,3,4].map(i=>`<i class="${i<=c.sips?'on':''}">${FLAME}</i>`).join('')}</span>`;
/* a green glass bottle: the neck points at whoever goes next */
const BOTTLE=`<svg class="bottle" viewBox="0 0 60 190" style="" aria-hidden="true"><defs>
<linearGradient id="tdG" x1="0" x2="1"><stop offset="0" stop-color="#0a3a22"/><stop offset=".3" stop-color="#2fae69"/><stop offset=".55" stop-color="#1d8a4f"/><stop offset="1" stop-color="#08311c"/></linearGradient>
<linearGradient id="tdC" x1="0" x2="1"><stop offset="0" stop-color="#a87400"/><stop offset=".45" stop-color="#ffd75e"/><stop offset="1" stop-color="#9a6a00"/></linearGradient></defs>
<path d="M23 8h14v32c0 11 17 19 17 38v96a12 12 0 0 1-12 12H18a12 12 0 0 1-12-12V78c0-19 17-27 17-38z" fill="url(#tdG)" stroke="#06261a" stroke-width="2"/>
<path d="M12 96h36v34H12z" fill="#f4e4c4"/><path d="M12 101h36M12 125h36" stroke="#d9452b" stroke-width="3"/>
<text x="30" y="118" text-anchor="middle" font-size="11" font-weight="800" fill="#3a1e10" font-family="Baloo 2,sans-serif">KONO</text>
<rect x="13" y="78" width="5" height="96" rx="2.5" fill="#fff" opacity=".28"/><rect x="26" y="14" width="3" height="26" rx="1.5" fill="#fff" opacity=".35"/>
<rect x="21" y="1" width="18" height="12" rx="3" fill="url(#tdC)" stroke="#6b4a00" stroke-width="1.2"/><path d="M23 5h14M23 9h14" stroke="#6b4a00" stroke-width=".8" opacity=".6"/></svg>`;
function render(el,gs,x){
 const my=x.my,N=x.names,doer=gs.card?gs.card.who:gs.cur,mine=my>=0&&(my===doer||(my===gs.cur&&!gs.card))&&gs.phase!=='over';
 const nm=i=>x.esc(N[i]);
 let main='';
 if(gs.phase==='pick'){
  let ring='';
  if(gs.spin){const R=43;ring=`<div class="ring"><div class="mat"></div>${N.map((n,i)=>{const a=i/gs.n*Math.PI*2-Math.PI/2;return`<span class="rn${i===gs.cur?' on':''}" style="left:${50+Math.cos(a)*R}%;top:${50+Math.sin(a)*R}%"><i>${x.esc(n.slice(0,1).toUpperCase())}</i>${x.esc(n)}</span>`}).join('')}${BOTTLE.replace('style=""',`style="transform:rotate(${ang}deg)"`)}</div>`}
  main=`<div class="td-card td-pick">${ring}<p class="td-who">${mine&&!x.local?'Your turn':nm(gs.cur)+'\'s turn'}</p><h2>Truth or dare?</h2>`;
  if(mine)main+=`<div class="td-cats" role="group" aria-label="Category"><button class="chip${!pickCat?' on':''}" data-c="">Any</button>${gs.cats.map(k=>`<button class="chip${pickCat===k?' on':''}${C[k].adult?' adult':''}" data-c="${k}">${C[k].name}</button>`).join('')}</div>
   <div class="td-choose"><button class="td-ch t" data-y="t"><span class="g">?</span><b>Truth</b><small>Answer honestly</small></button><button class="td-ch d" data-y="d"><span class="g">!</span><b>Dare</b><small>Do the challenge</small></button></div><button class="btn ghost td-rnd" data-y="r">Surprise me</button>`;
  else main+=`<p class="soft">Waiting for ${nm(gs.cur)} to choose…</p>`;
  main+='</div>';
 }else if(gs.phase==='card'){
  const k=gs.card,cat=C[k.c],text=cat[k.y][k.i],m=k.tw==='double'?2:1;
  const tw=TW[k.tw];
  main=`<div class="td-card show ${k.y==='t'?'is-t':'is-d'} cat-${k.c}"><span class="td-big" aria-hidden="true">${k.y==='t'?'?':'!'}</span><p class="td-who">${nm(k.who)}${k.who!==gs.cur?' (handed by '+nm(gs.cur)+')':''}</p><p class="td-type">${k.y==='t'?'Truth':'Dare'} · ${cat.name} ${heat(cat)}</p>
  ${tw?`<p class="td-tw"><b>${tw[0]}</b> ${tw[1]}</p>`:''}<h2>${x.esc(text)}</h2>
  ${k.y==='d'?`<div class="td-timer"><svg class="td-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" id="tdR" cx="50" cy="50" r="44"/></svg><span id="tdT">${timerEnd>Date.now()?'':'30s'}</span><button class="btn ghost" data-tm="30">${timerEnd>Date.now()?'Restart':'Start timer'}</button></div>`:''}
  ${mine?`<div class="td-btns"><button class="btn big td-ok" data-a="done"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>${k.y==='t'?'Answered':'Done it'}${m>1?' (+2)':''}</button><button class="btn big td-no" data-a="skip">${gs.drinks?'Pass: drink '+cat.sips*m:'Pass (−'+m+')'}</button></div>
   ${k.tw==='potato'?`<div class="td-give"><p>Hand it to:</p>${N.map((n,i)=>i===k.who?'':`<button class="chip" data-to="${i}">${x.esc(n)}</button>`).join('')}</div>`:''}`
   :`<p class="soft">${gs.drinks?'If '+nm(k.who)+' passes, they drink '+cat.sips*m+'.':'Everyone watches…'}</p>`}
  ${cat.adult?'<p class="td-note">Anyone can say no to a card that involves them, no explanation needed. Pick a different player instead.</p>':''}</div>`;
 }else{
  const order=N.map((n,i)=>i).sort((a,b)=>gs.pt[b]-gs.pt[a]);
  main=`<div class="panel lc-end"><div class="ribbon"><b>${nm(order[0])}</b><span>the most daring · ${gs.pt[order[0]]} points</span></div>${gs.drinks?`<p>Thirstiest: ${nm(N.map((n,i)=>i).sort((a,b)=>gs.sip[b]-gs.sip[a])[0])}</p>`:''}${x.endButtons}</div>`;
 }
 const gain={};if(lastPt&&lastPt.length===gs.pt.length)gs.pt.forEach((v,i)=>{if(v!==lastPt[i])gain[i]=v-lastPt[i]});lastPt=gs.pt.slice();
 const strip=`<div class="td-pls">${N.map((n,i)=>`<div class="td-pl${i===doer&&gs.phase!=='over'?' on':''}"><span class="av" style="background:${AVC[i%AVC.length]}">${x.esc(n.trim().charAt(0).toUpperCase())}</span><span class="nm"><b>${x.esc(n)}</b><small>${gs.pt[i]} pts${gs.drinks?' · '+gs.sip[i]+' sips':''}</small></span>${gain[i]?`<em class="td-gain${gain[i]<0?' neg':''}">${gain[i]>0?'+':''}${gain[i]}</em>`:''}</div>`).join('')}</div>`;
 const board=gs.phase!=='over'?'':`<table class="sc td-sc"><tr><th>Player</th><th>Points</th>${gs.drinks?'<th>Sips</th>':''}<th>Passes</th></tr>${N.map((n,i)=>`<tr${i===doer&&gs.phase!=='over'?' class="on"':''}><td>${x.esc(n)}</td><td>${gs.pt[i]}</td>${gs.drinks?`<td>${gs.sip[i]}</td>`:''}<td>${gs.skp[i]}</td></tr>`).join('')}</table>`;
 const oldB=el.querySelector('.bottle');
 el.innerHTML=`<div class="td">${strip}${main}<p class="log">${x.log}</p>${board}${gs.drinks?'<p class="soft small">Drinking mode: 18+ and legal drinking age only. Water counts, and nobody has to drink.</p>':''}${x.isHost&&gs.phase!=='over'?`<div class="row">${!mine&&!x.local?`<button class="btn ghost" data-a="skipturn">Skip ${nm(doer)}'s turn</button>`:''}<button class="btn ghost" data-a="end">${endArm?'Tap again to end the game':'End the game'}</button></div>`:''}</div>`;
 if(oldB&&Date.now()<spinUntil){const nb=el.querySelector('.bottle');if(nb)nb.replaceWith(oldB)}   /* keep a spinning bottle spinning */
 if(gs.spin&&gs.phase==='pick'&&gs.sp!==lastSp){
  const target=gs.cur/gs.n*360,base=ang-((ang%360)+360)%360;let to=base+target+(lastSp<0?0:1080);if(lastSp>=0)spinUntil=Date.now()+2300;if(to<ang)to+=360;lastSp=gs.sp;
  const b=el.querySelector('.bottle');ang=to;if(b)requestAnimationFrame(()=>requestAnimationFrame(()=>{b.style.transform=`rotate(${to}deg)`}));
 }
 const tick=()=>{const t=el.querySelector('#tdT'),r=el.querySelector('#tdR');const ms=timerEnd-Date.now(),left=Math.ceil(ms/1000);
  if(r)r.style.strokeDashoffset=String(276.5*(1-Math.max(0,ms)/(timerLen*1000)));
  if(!t||left<=0){clearInterval(timerI);if(t){t.textContent='Time!';t.parentNode.classList.add('up')}return}t.textContent=left+'s';t.parentNode.classList.toggle('low',left<=5)};
 if(timerEnd>Date.now()){clearInterval(timerI);timerI=setInterval(tick,250);tick()}
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tm){timerLen=+b.dataset.tm;timerEnd=Date.now()+timerLen*1000;b.textContent='Restart';const tw=b.parentNode;tw.classList.remove('up','low');clearInterval(timerI);timerI=setInterval(tick,250);tick();return}
  if(b.dataset.c!=null){pickCat=b.dataset.c;render(el,gs,x);return}
  if(b.dataset.y){x.send({t:'pick',y:b.dataset.y,c:pickCat||undefined});pickCat='';timerEnd=0;return}
  if(b.dataset.to!=null){x.send({t:'give',to:+b.dataset.to});return}
  if(b.dataset.a==='end'&&!endArm){endArm=1;render(el,gs,x);setTimeout(()=>{if(endArm){endArm=0;if(el.isConnected)render(el,gs,x)}},3000);return}
  if(b.dataset.a){timerEnd=0;endArm=0;x.send({t:b.dataset.a})}};
}
const RULES=`<p>Take turns. On your turn choose <b>Truth</b> (answer honestly) or <b>Dare</b> (do the challenge), and pick a category or leave it on Any. Everyone sees the same card.</p>
<ul><li>Answer or do it: +1 point. Pass: −1 point, or in drinking mode take the sips shown (1 to 4 depending on how hot the category is).</li>
<li>Soft categories: Icebreaker, Personal and deep, Social life, Wild. With drinking mode: Party, full of drinking games.</li>
<li>18+ categories, from mild to wild: <b>Flirty</b>, <b>Hot</b> and <b>Extreme</b> (stripping, kissing and very personal questions).</li>
<li><b>Twists</b> (if on) turn up on about one card in five: <b>Double or nothing</b> (+2, or a double penalty), <b>Hot potato</b> (hand the card to someone else) and <b>Everyone plays</b>.</li>
<li><b>Spin the bottle</b> (if on): the bottle picks who goes next instead of going round the circle.</li>
<li>Consent first: anyone can refuse a card that involves them, no explanation needed, and nobody has to drink.</li></ul>`;
(window.GAMES=window.GAMES||{}).dare={id:'dare',name:'Truth or Dare',min:2,max:12,bots:false,line:'From icebreakers to extreme 18+ dares',
 opts:[{k:'cats',label:'Categories',type:'multi',def:['ice','deep','social'],choices:KEYS.map(k=>[k,C[k].name])},
  {k:'drinks',label:'Drinking mode (passing means sips, unlocks Party)',type:'bool',def:false},
  {k:'twists',label:'Twist cards (double or nothing, hot potato…)',type:'bool',def:true},
  {k:'spin',label:'Spin the bottle to pick who goes next',type:'bool',def:false}],
 presets:[['Soft',{cats:['ice','deep','social','wild']},'Fun and deep questions for any group.'],['Spicy 18+',{cats:['flirty','hot','wild']},'Flirty and hot, for adults.'],['Extreme 18+',{cats:['hot','xxx']},'Explicit. Consenting adults only.'],['Party 18+',{cats:['party','flirty','hot','wild'],drinks:true,spin:true},'Drinking dares and spin the bottle.']],
 adultKeys:ADULT,setup,act,recover:()=>({}),turn,bot:()=>null,skipAway:{t:'skipturn'},render,rules:RULES,over:gs=>gs.phase==='over',_t:{C}};
})();
