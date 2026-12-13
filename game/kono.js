/* Kono: Sahel flight. A one-tap flyer drawn on a 2D canvas.
   Every piece of scenery is painted once into an off-screen image when a stage is prepared;
   each frame only copies those images at their scroll positions, so it stays smooth on phones. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
requestAnimationFrame(()=>setTimeout(()=>{try{main()}catch(e){console.error(e);$('load').textContent='Something went wrong while loading. Please reload.'}},20));

function main(){
/* ================= constants ================= */
const W=420,H=740,GY=650,TW=74,CAP=22,BX=120;
const G=1750,FLAP=-520,MAXF=820;
const TAU=Math.PI*2;

/* ================= small helpers ================= */
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const toHex=a=>'#'+a.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const A=hex(a),B=hex(b);return toHex([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t])};
const shade=(c,k)=>k>0?mix(c,'#ffffff',k):mix(c,'#000000',-k);
const rgba=(c,a)=>{const A=hex(c);return`rgba(${A[0]},${A[1]},${A[2]},${a})`};
const mkR=s=>()=>(s=(s*16807)%2147483647)/2147483647;
/* a smooth wavy line that repeats exactly every P units, so scenery tiles without seams */
function ridge(P,seed,amp){const R=mkR(seed),hs=[];let sum=0;
 for(let k=1;k<=6;k++){const q=[k+(k>2?Math.floor(R()*3):0),R()*TAU,(R()*.6+.4)/k];hs.push(q);sum+=q[2]}
 return x=>{let v=0;for(const q of hs)v+=Math.sin(x/P*TAU*q[0]+q[1])*q[2];return v/sum*amp}}
const mkC=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c};

/* ================= stages =================
   Gameplay values are unchanged from earlier versions. p is the look of each time of day. */
const STAGES=[
 {at:0,  name:'Dawn',      note:'Gentle start',        speed:150,gap:194,space:244,amp:0, mv:0, p:{
  sky:['#5b7fc2','#e9a9a6','#ffd6a0'],sun:{x:.72,y:520,r:26,col:'#fff2d0',glow:'#ffc58a',gr:270,ga:.8},moon:0,stars:0,rays:.35,rim:'#ffd8b0',
  cloud:['#ffe4cc','#c08aa0',.95],far:['#a493b8','#e6bdb0'],mid:['#8f9a68','#6a7650','#c8906a'],near:['#6c8f38','#4a6e28','#34561c','#a8c058'],
  ground:['#b0623a','#6a3420','#d8956a'],grass:['#3e5e1c','#6e9230','#b8c868'],mud:['#f6b880','#d08654','#965230','#5c2c16'],win:0,
  haze:['#ffd8b8',.5],dust:0,bird:['#ff9a5a',.05],fire:0,wind:.5,leaves:1,flock:1,shoot:0}},
 {at:10, name:'Noon',      note:'Faster, tighter',     speed:168,gap:184,space:234,amp:0, mv:0, p:{
  sky:['#2a72d0','#5ea8ec','#c4e4f6'],sun:{x:.8,y:105,r:22,col:'#ffffff',glow:'#fff6d8',gr:210,ga:.6},moon:0,stars:0,rays:0,rim:'#ffffff',
  cloud:['#ffffff','#aec2da',1],far:['#7f9ac0','#bcd2e4'],mid:['#82a656','#5d8240','#cc9066'],near:['#6a9c30','#4a7a22','#335a18','#b2d058'],
  ground:['#b8663c','#723822','#e0a072'],grass:['#447018','#76a82a','#c4dc64'],mud:['#f8bc84','#d48a56','#9a5630','#5e2e18'],win:0,
  haze:['#e2f1ff',.4],dust:0,bird:null,fire:0,wind:.6,leaves:1,flock:1,shoot:0}},
 {at:20, name:'Harmattan', note:'Towers start to move',speed:182,gap:176,space:228,amp:30,mv:.45, p:{
  sky:['#b49a7a','#dcc096','#f2dcb0'],sun:{x:.3,y:150,r:19,col:'#fff6e2',glow:'#ffeac4',gr:250,ga:.55},moon:0,stars:0,rays:.15,rim:'#fff0d0',
  cloud:['#f0dab4','#c8a880',.45],far:['#cfb28e','#e8cea6'],mid:['#b29c6a','#948258','#c89874'],near:['#969248','#787636','#5c5e2c','#ccbc66'],
  ground:['#aa623a','#6c3e28','#d09868'],grass:['#6a6628','#9a8e38','#d6c064'],mud:['#f0b47e','#ca8650','#905230','#5a2e18'],win:0,
  haze:['#f2dcb6',.62],dust:.2,dustCol:'#e8cc9a',bird:['#d8a060',.08],fire:0,wind:1.4,leaves:1,flock:0,shoot:0}},
 {at:35, name:'Dusk',      note:'More movement',       speed:196,gap:168,space:220,amp:42,mv:.55, p:{
  sky:['#2a2a6a','#c25a78','#ffa050'],sun:{x:.62,y:548,r:34,col:'#ffdc98',glow:'#ff8a40',gr:330,ga:.9},moon:0,stars:.25,rays:.45,rim:'#ffb070',
  cloud:['#ffa878','#6a3a70',.95],far:['#7a5a8a','#cc7c7a'],mid:['#5e4856','#4a3a46','#8a5850'],near:['#3c3c2e','#2c2e22','#20241a','#9a7238'],
  ground:['#72392a','#3c1c14','#a0603e'],grass:['#283018','#4a4a22','#b0843a'],mud:['#ffae6c','#c4723e','#703824','#3e1e12'],win:.55,
  haze:['#ffa070',.5],dust:0,bird:['#ff7030',.12],fire:.2,wind:.7,leaves:.6,flock:1,shoot:0}},
 {at:50, name:'Night',     note:'Dark and quick',      speed:210,gap:162,space:214,amp:50,mv:.65, p:{
  sky:['#050b22','#10204e','#26396e'],sun:{x:.26,y:150,r:19,col:'#f6f4e8',glow:'#9fb2ff',gr:230,ga:.4},moon:1,stars:1,rays:0,rim:'#9ab0ff',
  cloud:['#4a5a8a','#1a2244',.55],far:['#1f2b54','#2e3e70'],mid:['#17233f','#111a32','#2c2c48'],near:['#101b2a','#0c1520','#081018','#2e4448'],
  ground:['#3c2622','#1e1210','#5c3c32'],grass:['#0c1610','#17271b','#3e523e'],mud:['#8c7290','#604c68','#3c2e46','#221828'],win:1,
  haze:['#3c4e8c',.38],dust:0,bird:['#203a80',.28],fire:1,wind:.4,leaves:0,flock:0,shoot:.3}},
 {at:75, name:'Starfall',  note:'Narrow, restless',    speed:224,gap:156,space:208,amp:58,mv:.75, p:{
  sky:['#030216','#160f44','#3c2666'],sun:{x:.78,y:118,r:15,col:'#f4eeff',glow:'#b8a8ff',gr:200,ga:.38},moon:1,stars:1.3,rays:0,rim:'#b0a0ff',
  cloud:['#3a3070','#120c30',.4],far:['#231a48','#352a60'],mid:['#18132f','#130e27','#2c2242'],near:['#0f0c1f','#0b0817','#070511','#2c2650'],
  ground:['#301d26','#170c12','#4c303c'],grass:['#0c0a18','#1a1630','#3c3264'],mud:['#806c9a','#564872','#362c4e','#1e182e'],win:1,
  haze:['#5c3c8c',.36],dust:0,bird:['#2a2070',.28],fire:.7,wind:.5,leaves:0,flock:0,shoot:1}},
 {at:100,name:'Legend',    note:'Only the best',       speed:240,gap:150,space:202,amp:66,mv:.85, p:{
  sky:['#1e0a3a','#9a2a50','#ffb050'],sun:{x:.45,y:536,r:46,col:'#ffe2a4',glow:'#ff6a30',gr:430,ga:.95},moon:0,stars:.4,rays:.55,rim:'#ffb060',
  cloud:['#ffb474','#5a2050',1],far:['#6c2c5c','#c4545c'],mid:['#4c2438','#3c1a2e','#743444'],near:['#2c1622','#200e18','#160a10','#9a5230'],
  ground:['#5c2618','#300e0a','#8e4c2c'],grass:['#1e0e10','#3a1a16','#aa602c'],mud:['#ffa064','#c2623a','#6c2c22','#3a1210'],win:.7,
  haze:['#ff8c52',.55],dust:0,bird:['#ff5a2a',.14],fire:.3,wind:1,leaves:.8,flock:1,shoot:0}}
];

/* Birds, painted after the field marks of each species (breeding male). */
const SKINS=[
 {id:'weaver',name:'Weaver',need:0,
  belly:'#f7c916',back:'#c6a51c',spots:'#2a2010',bib:'#141110',bibLen:.2,band:'#8c3f14',
  head:'#1a1512',crown:'#26201a',mask:'hood',face:'#141110',nape:'#9a4a18',throat:'#141110',
  wing:'#2a2216',edge:'#f0d040',covert:'#3a2e18',covertEdge:'#ecc92c',tail:'#7a7028',tailEdge:'#d8c040',
  bill:'#1c1a18',billL:.6,billR:.2,curve:.05,eye:'#e0341a',ring:null},
 {id:'beeeater',name:'Bee-eater',need:15,
  belly:'#e0903e',back:'#4aa63a',spots:null,bib:null,bibLen:.14,band:'#111a14',
  head:'#56ae3c',crown:'#6ab83e',mask:'stripe',face:'#0e1410',nape:null,throat:'#f4d42e',
  wing:'#3c9434',edge:'#86d062',covert:'#44a03a',covertEdge:'#72c254',tail:'#3a9638',tailEdge:'#1c2a18',
  bill:'#181818',billL:.95,billR:.1,curve:.2,eye:'#cc2018',ring:null},
 {id:'roller',name:'Roller',need:30,
  belly:'#5cbee2',back:'#a06c3c',spots:null,bib:null,bibLen:.18,band:null,
  head:'#62c2e6',crown:'#74ccee',mask:'line',face:'#1c2a3a',nape:null,throat:'#8ad6f0',
  wing:'#2448b8',edge:'#58d4f2',covert:'#38aede',covertEdge:'#72dcf6',tail:'#2d6ac6',tailEdge:'#5acff0',streamers:1,
  bill:'#1e1e22',billL:.72,billR:.16,curve:.1,eye:'#3a2214',ring:null},
 {id:'finch',name:'Firefinch',need:50,
  belly:'#cc2e28',back:'#8a5a44',spots:'#fff4f0',spotSide:1,bib:null,bibLen:.18,band:null,
  head:'#d6322a',crown:'#8c5c46',mask:'none',face:'#d2302a',nape:null,throat:null,
  wing:'#6e4634',edge:'#a27058',covert:'#7e5242',covertEdge:'#aa7e64',tail:'#5a2a24',tailEdge:'#c4302a',
  bill:'#e04a3c',billL:.42,billR:.17,curve:0,eye:'#241410',ring:'#f2d84a'},
 {id:'gold',name:'Golden',need:100,metal:1,
  belly:'#ffd84e',back:'#f2b82c',spots:'#b8700a',bib:'#9a5a08',bibLen:.2,band:'#c07010',
  head:'#b06a0a',crown:'#c47c10',mask:'hood',face:'#a86408',nape:'#e09a1a',throat:'#a86408',
  wing:'#c48614',edge:'#fff2a8',covert:'#cc8e18',covertEdge:'#ffeaa0',tail:'#d29c20',tailEdge:'#fff2a8',
  bill:'#fff2cc',billL:.6,billR:.2,curve:.05,eye:'#ff4a20',ring:null}
];
const MEDALS=[{at:100,name:'Sun',c:'#ffd84a'},{at:50,name:'Gold',c:'#f2b31b'},{at:25,name:'Silver',c:'#cfd8e2'},{at:10,name:'Bronze',c:'#cf8a52'}];

const store={
 get(k,d){try{const v=localStorage.getItem('kono.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
 set(k,v){try{localStorage.setItem('kono.'+k,JSON.stringify(v))}catch(e){}}
};
let best=store.get('best',0),games=store.get('games',0),bestStage=store.get('bestStage',0);
let skinId=store.get('skin','weaver');
if(!SKINS.some(s=>s.id===skinId&&s.need<=best))skinId='weaver';
let muted=store.get('muted',false);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const skin=()=>SKINS.find(s=>s.id===skinId)||SKINS[0];

/* ================= canvas ================= */
const stage=$('stage'),cvs=$('c');
const ctx=cvs.getContext('2d',{alpha:false});
if(!ctx){$('load').textContent='Your browser cannot draw this game.';return}
/* Two device pixels per CSS pixel is already sharp on phones; three would make every frame over twice the work. */
const DPR=Math.min(window.devicePixelRatio||1,2);
let cw=1,ch=1,S=1,VW=W;

/* ================= scenery painters (logical units, y grows downward) ================= */
/* A layer is a strip that repeats every P units. It is painted three times, shifted by one period,
   so shapes crossing an edge continue on the other side. Two spare pixels on each side stop seams. */
function mkLayer(P,y0,h,sc,seed,paint){
 const s=Math.max(.2,Math.round(P*S*sc))/P,pad=2,c=mkC(P*s+pad*2,h*s),g=c.getContext('2d');
 for(const dx of[-P,0,P]){g.setTransform(s,0,0,s,pad+dx*s,-y0*s);paint(g,mkR(seed))}
 return{c,P,y0,s,pad};
}
function fillRidge(g,P,f,base,yBot,fill){g.fillStyle=fill;g.beginPath();g.moveTo(-2,yBot);for(let x=-2;x<=P+2;x+=4)g.lineTo(x,base+f(x));g.lineTo(P+2,yBot);g.closePath();g.fill()}
/* a canopy painted as many small leaf dabs in three tones, light from the upper left */
function crown(g,R,cx,cy,rx,ry,cols,n,lr){
 for(let L=0;L<3;L++){
  g.fillStyle=cols[L];g.beginPath();
  const m=Math.round(n*(L===0?1:L===1?.75:.4)),sh=L===0?1:L===1?.82:.55;
  for(let i=0;i<m;i++){const a=R()*TAU,d=Math.sqrt(R());
   const x=cx+Math.cos(a)*d*rx*sh-rx*(L===1?.08:L===2?.2:0),y=cy+Math.sin(a)*d*ry*sh-ry*(L===1?.1:L===2?.28:0),r=lr*(.55+R()*.6)*(L===2?.8:1);
   g.moveTo(x+r,y);g.ellipse(x,y,r,r*.78,R()*3,0,TAU)}
  g.fill()}
}
function acacia(g,R,x,y,s,col,lit){
 g.strokeStyle=col;g.lineCap='round';g.lineWidth=2.6*s;
 const tx=x+(R()-.5)*6*s;
 g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+3*s,y-20*s,tx,y-33*s);g.stroke();
 g.lineWidth=1.4*s;g.beginPath();
 g.moveTo(tx,y-30*s);g.lineTo(tx-17*s,y-39*s);g.moveTo(tx,y-31*s);g.lineTo(tx+15*s,y-38*s);g.moveTo(tx,y-33*s);g.lineTo(tx+3*s,y-41*s);g.stroke();
 g.fillStyle=col;g.beginPath();
 for(let i=0;i<11;i++){const ex=tx+(-28+i*5.6)*s+(R()-.5)*3*s,ey=y-(40+R()*3)*s-(1-Math.abs(i-5)/5)*4*s,rx=(7+R()*4)*s,ry=(3+R()*1.6)*s;g.moveTo(ex+rx,ey);g.ellipse(ex,ey,rx,ry,0,0,TAU)}
 g.fill();
 g.fillStyle=lit;g.globalAlpha=.45;g.beginPath();
 for(let i=0;i<7;i++){const ex=tx+(-24+i*7)*s,ey=y-(43+R()*2)*s-(1-Math.abs(i-3)/3)*3*s,rx=(5+R()*3)*s,ry=1.6*s;g.moveTo(ex+rx,ey);g.ellipse(ex,ey,rx,ry,0,0,TAU)}
 g.fill();g.globalAlpha=1;
}
function baobab(g,R,x,y,s,col,lit){
 g.fillStyle=col;g.beginPath();g.moveTo(x-10*s,y);g.bezierCurveTo(x-13*s,y-15*s,x-7*s,y-27*s,x-5.5*s,y-36*s);g.lineTo(x+5.5*s,y-36*s);g.bezierCurveTo(x+7*s,y-27*s,x+13*s,y-15*s,x+10*s,y);g.closePath();g.fill();
 g.strokeStyle=col;g.lineCap='round';
 for(let b=0;b<6;b++){const a=-2.55+b*.38+(R()-.5)*.2,l=(11+R()*6)*s,bx=x+(b-2.5)*1.8*s,by=y-35*s,ex=bx+Math.cos(a)*l,ey=by+Math.sin(a)*l*.9;
  g.lineWidth=(2.6-Math.abs(b-2.5)*.25)*s;g.beginPath();g.moveTo(bx,by);g.lineTo(ex,ey);g.lineTo(ex+Math.cos(a-.5)*4*s,ey+Math.sin(a-.5)*4*s);g.stroke();
  g.beginPath();g.moveTo(ex+3*s,ey);g.ellipse(ex,ey-1*s,3*s,2.2*s,0,0,TAU);g.fill()}
 g.strokeStyle=lit;g.globalAlpha=.4;g.lineWidth=1.6*s;g.beginPath();g.moveTo(x-9*s,y-1*s);g.bezierCurveTo(x-12*s,y-15*s,x-6.5*s,y-27*s,x-5*s,y-35*s);g.stroke();g.globalAlpha=1;
}
function palm(g,R,x,y,s,col,lit){
 const top=y-(54+R()*10)*s,cx=x+3*s;
 g.fillStyle=col;g.beginPath();g.moveTo(x-2.2*s,y);g.quadraticCurveTo(x-1*s,(y+top)/2,cx-1.4*s,top);g.lineTo(cx+1.4*s,top);g.quadraticCurveTo(x+3.4*s,(y+top)/2+6*s,x+2.2*s,y);g.closePath();g.fill();
 g.beginPath();
 for(let i=0;i<15;i++){const a=-Math.PI*1.02+i/14*Math.PI*1.04,L=(13+R()*5)*s,tx=cx+Math.cos(a)*L,ty=top+Math.sin(a)*L*.75+Math.abs(Math.cos(a))*4*s;
  const nx=-Math.sin(a)*1.3*s,ny=Math.cos(a)*1.3*s;g.moveTo(cx+nx,top+ny);g.lineTo(tx,ty);g.lineTo(cx-nx,top-ny)}
 g.fill();
 g.strokeStyle=col;g.lineWidth=1.2*s;g.beginPath();for(let i=0;i<3;i++){g.moveTo(cx-2*s+i*2*s,top+1*s);g.lineTo(cx-4*s+i*4*s,top+(10+R()*3)*s)}g.stroke();
 g.fillStyle=lit;g.globalAlpha=.35;g.fillRect(x-2*s,top+4*s,1.2*s,(y-top)*.8);g.globalAlpha=1;
}
function roundTree(g,R,x,y,s,col,lit){
 g.fillStyle=col;g.fillRect(x-1.6*s,y-14*s,3.2*s,14*s);
 g.beginPath();for(let i=0;i<9;i++){const a=i/9*TAU,ex=x+Math.cos(a)*9*s,ey=y-24*s+Math.sin(a)*7*s,r=(6+R()*3)*s;g.moveTo(ex+r,ey);g.ellipse(ex,ey,r,r*.85,0,0,TAU)}g.fill();
 g.fillStyle=lit;g.globalAlpha=.35;g.beginPath();for(let i=0;i<4;i++){const ex=x-(4+R()*5)*s,ey=y-(27+R()*6)*s,r=(3+R()*2)*s;g.moveTo(ex+r,ey);g.ellipse(ex,ey,r,r*.8,0,0,TAU)}g.fill();g.globalAlpha=1;
}
function hut(g,R,x,y,s,wall,roof,lit,win){
 const w=(17+R()*6)*s,h=(11+R()*3)*s,rh=(13+R()*5)*s;
 g.fillStyle=wall;g.fillRect(x-w/2,y-h,w,h);
 g.fillStyle=lit;g.globalAlpha=.3;g.fillRect(x-w/2,y-h,w*.32,h);g.globalAlpha=.25;g.fillStyle='#000';g.fillRect(x+w*.2,y-h,w*.3,h);g.globalAlpha=1;
 g.strokeStyle=shade(wall,-.45);g.lineWidth=.8*s;g.beginPath();for(let i=0;i<6;i++){const zx=x-w/2+1.5*s+i*(w-3*s)/6;g.moveTo(zx,y-h*.45);g.lineTo(zx+w/12,y-h*.62);g.lineTo(zx+w/6,y-h*.45)}g.stroke();
 const dx=x-w*.15,dw=w*.24,dh=h*.62;
 g.fillStyle=win>0?mix('#1e120a','#ffb44a',win):'#1e120a';g.beginPath();g.moveTo(dx-dw/2,y);g.lineTo(dx-dw/2,y-dh+dw/2);g.arc(dx,y-dh+dw/2,dw/2,Math.PI,0);g.lineTo(dx+dw/2,y);g.fill();
 if(win>0){const gr=g.createRadialGradient(dx,y-dh/2,0,dx,y-dh/2,12*s);gr.addColorStop(0,`rgba(255,170,70,${.45*win})`);gr.addColorStop(1,'rgba(255,170,70,0)');g.fillStyle=gr;g.fillRect(dx-12*s,y-dh/2-12*s,24*s,24*s)}
 g.fillStyle=roof;g.beginPath();g.moveTo(x-w/2-3*s,y-h+1.5*s);g.quadraticCurveTo(x-w*.22,y-h-rh*.4,x,y-h-rh);g.quadraticCurveTo(x+w*.22,y-h-rh*.4,x+w/2+3*s,y-h+1.5*s);g.closePath();g.fill();
 g.strokeStyle=shade(roof,-.35);g.globalAlpha=.5;g.lineWidth=.6*s;g.beginPath();for(let i=1;i<7;i++){const t=i/7;g.moveTo(x,y-h-rh+1*s);g.lineTo(x-w/2-3*s+t*(w+6*s),y-h+1.5*s)}g.stroke();
 g.fillStyle=lit;g.globalAlpha=.3;g.beginPath();g.moveTo(x-w/2-3*s,y-h+1.5*s);g.quadraticCurveTo(x-w*.22,y-h-rh*.4,x,y-h-rh);g.lineTo(x-w*.1,y-h+1.5*s);g.fill();g.globalAlpha=1;
}
function mosque(g,R,x,y,s,wall,lit,wood,win){
 const shp=()=>{g.beginPath();g.moveTo(x-38*s,y);g.lineTo(x-38*s,y-28*s);
  for(const[tx,tw,th]of[[-30,13,20],[0,18,36],[30,13,20]]){g.lineTo(x+(tx-tw/2)*s,y-28*s);g.lineTo(x+(tx-tw/2)*s,y-(28+th*.6)*s);g.quadraticCurveTo(x+(tx-tw*.3)*s,y-(28+th)*s,x+tx*s,y-(29+th)*s);g.quadraticCurveTo(x+(tx+tw*.3)*s,y-(28+th)*s,x+(tx+tw/2)*s,y-(28+th*.6)*s);g.lineTo(x+(tx+tw/2)*s,y-28*s)}
  g.lineTo(x+38*s,y-28*s);g.lineTo(x+38*s,y);g.closePath()};
 g.fillStyle=wall;shp();g.fill();
 for(let i=0;i<10;i++){const px=x+(-36+i*8)*s;g.beginPath();g.moveTo(px-2.2*s,y-27.5*s);g.quadraticCurveTo(px,y-34*s,px+2.2*s,y-27.5*s);g.fill()}
 g.save();shp();g.clip();
 g.fillStyle=lit;g.globalAlpha=.28;g.fillRect(x-40*s,y-80*s,26*s,80*s);g.globalAlpha=.2;g.fillStyle='#000';g.fillRect(x+12*s,y-80*s,30*s,80*s);g.globalAlpha=1;g.restore();
 g.fillStyle=wood;for(const ry of[10,20])for(let i=0;i<9;i++)g.fillRect(x+(-34+i*8.5)*s,y-ry*s,1.4*s,1.4*s);
 for(const tx of[-30,0,30])for(let k=0;k<2;k++){g.fillRect(x+(tx-1)*s,y-(34+k*7)*s,2*s,1.2*s)}
 g.fillStyle=win>0?mix('#1e120a','#ffb44a',win):'#1e120a';g.beginPath();g.moveTo(x-4*s,y);g.lineTo(x-4*s,y-9*s);g.arc(x,y-9*s,4*s,Math.PI,0);g.lineTo(x+4*s,y);g.fill();
 g.fillStyle='#f4efe4';g.globalAlpha=.85;g.beginPath();g.arc(x,y-66*s,1.4*s,0,TAU);g.fill();g.globalAlpha=1;
}
function mound(g,x,y,s,col,lit){
 g.fillStyle=col;g.beginPath();g.moveTo(x-10*s,y);g.quadraticCurveTo(x-8*s,y-14*s,x-3*s,y-24*s);g.quadraticCurveTo(x,y-29*s,x+3*s,y-22*s);g.quadraticCurveTo(x+5*s,y-14*s,x+7*s,y-12*s);g.quadraticCurveTo(x+10*s,y-9*s,x+11*s,y);g.closePath();g.fill();
 g.fillStyle=lit;g.globalAlpha=.3;g.beginPath();g.moveTo(x-10*s,y);g.quadraticCurveTo(x-8*s,y-14*s,x-3*s,y-24*s);g.lineTo(x-3*s,y);g.fill();g.globalAlpha=1;
}
function tufts(g,R,x0,x1,yf,n,cols,hmin,hmax,w){
 g.lineCap='round';g.lineWidth=w;
 for(const c of cols){g.strokeStyle=c;g.beginPath();
  for(let i=0;i<n/cols.length;i++){const x=x0+R()*(x1-x0),y=yf(x)+R()*3,h=hmin+R()*(hmax-hmin),l=(R()-.4)*h*.5;g.moveTo(x,y);g.quadraticCurveTo(x+l*.3,y-h*.6,x+l,y-h)}
  g.stroke()}
}
/* far: blue rock needles and mesas in the haze */
function buildFar(p){
 const P=900,y0=290,h=340,f0=p.far[0],f1=p.far[1],lit=mix(f0,p.rim,.3);
 return mkLayer(P,y0,h,.6,7,(g,R)=>{
  const r1=ridge(P,11,22);
  fillRidge(g,P,r1,552,y0+h,mix(f0,f1,.62));
  const gr=g.createLinearGradient(0,400,0,612);gr.addColorStop(0,f0);gr.addColorStop(1,f1);
  const rock=(x,w,ht,flat)=>{const b=612;g.beginPath();
   if(flat){g.moveTo(x-w/2-ht*.35,b);g.lineTo(x-w/2,b-ht+6);g.quadraticCurveTo(x-w/2,b-ht,x-w/2+6,b-ht);g.lineTo(x+w/2-6,b-ht);g.quadraticCurveTo(x+w/2,b-ht,x+w/2,b-ht+6);g.lineTo(x+w/2+ht*.35,b)}
   else{g.moveTo(x-w/2,b);g.quadraticCurveTo(x-w*.48,b-ht*.6,x-w*.36,b-ht*.88);g.quadraticCurveTo(x,b-ht*1.08,x+w*.36,b-ht*.88);g.quadraticCurveTo(x+w*.48,b-ht*.6,x+w/2,b)}
   g.closePath();g.fillStyle=gr;g.fill();
   g.save();g.clip();const lg=g.createLinearGradient(x-w/2,0,x+w/3,0);lg.addColorStop(0,rgba(lit,.6));lg.addColorStop(1,rgba(lit,0));g.fillStyle=lg;g.fillRect(x-w,b-ht-10,w*1.4,ht+10);
   g.strokeStyle=rgba(shade(f0,-.3),.18);g.lineWidth=1.2;g.beginPath();for(let i=0;i<w/7;i++){const sx=x-w/2+4+i*7+R()*3;g.moveTo(sx,b-ht);g.lineTo(sx+R()*4-2,b)}g.stroke();g.restore()};
  for(const gx of[120,430,720]){
   if(R()<.6)rock(gx+70,120+R()*70,58+R()*30,true);
   const n=3+Math.floor(R()*4);for(let i=0;i<n;i++)rock(gx+(i-n/2)*24+R()*10,20+R()*16,80+R()*130,false);
  }
 });
}
/* middle: savanna ridge with acacias, baobabs, palms and a village with its mosque */
function buildMid(p){
 const P=720,y0=410,h=240,c0=p.mid[0],tc=p.mid[1],wall=p.mid[2],lit=mix(tc,p.rim,.35),roof=mix(mix(wall,'#c8a060',.4),c0,.25);
 return mkLayer(P,y0,h,.75,23,(g,R)=>{
  const r=ridge(P,23,16),base=600;
  const gr=g.createLinearGradient(0,560,0,650);gr.addColorStop(0,mix(c0,p.haze[0],.25));gr.addColorStop(1,c0);
  fillRidge(g,P,r,base,y0+h,gr);
  for(let i=0;i<22;i++){const x=i*P/22+R()*18;if(x>360&&x<560)continue;const y=base+r(x)+2,s=.7+R()*.55,k=R();
   if(k<.42)acacia(g,R,x,y,s,tc,lit);else if(k<.6)baobab(g,R,x,y,s,tc,lit);else if(k<.76)palm(g,R,x,y,s,tc,lit);else roundTree(g,R,x,y,s*.8,tc,lit)}
  mosque(g,R,505,base+r(505)+3,.85,wall,p.rim,shade(wall,-.5),p.win);
  for(const hx of[380,402,428,452,560]){const s=.8+R()*.2;hut(g,R,hx,base+r(hx)+3,s,wall,roof,p.rim,p.win*(R()<.6?1:0))}
  tufts(g,R,0,P,x=>base+r(x)+4,160,[shade(c0,-.2),mix(c0,p.rim,.2)],3,7,.9);
 });
}
/* near: green hills with big leafy trees, bushes, termite mounds and grass */
function buildNear(p){
 const P=640,y0=500,h=170,n=p.near,cols=[n[2],n[1],n[3]],trunk=mix(n[2],'#3a2414',.5);
 return mkLayer(P,y0,h,1,37,(g,R)=>{
  const r=ridge(P,37,20),base=612,yf=x=>base+r(x);
  const gr=g.createLinearGradient(0,585,0,670);gr.addColorStop(0,n[0]);gr.addColorStop(1,n[2]);
  fillRidge(g,P,r,base,y0+h,gr);
  g.strokeStyle=rgba(n[3],.5);g.lineWidth=2;g.beginPath();for(let x=-2;x<=P+2;x+=4){const y=yf(x)+1;x<0?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();
  for(let i=0;i<3;i++){const x=40+i*P/3+R()*80,y=yf(x)+3,s=.9+R()*.35;
   g.fillStyle=trunk;g.beginPath();g.moveTo(x-5*s,y);g.quadraticCurveTo(x-2*s,y-16*s,x-6*s,y-30*s);g.lineTo(x-2*s,y-31*s);g.quadraticCurveTo(x+1*s,y-22*s,x+4*s,y-30*s);g.lineTo(x+7*s,y-29*s);g.quadraticCurveTo(x+3*s,y-16*s,x+5*s,y);g.closePath();g.fill();
   crown(g,R,x,y-44*s,30*s,17*s,cols,90,4.4*s);crown(g,R,x-22*s,y-34*s,13*s,9*s,cols,26,3.6*s);crown(g,R,x+21*s,y-36*s,14*s,9*s,cols,28,3.6*s)}
  for(let i=0;i<8;i++){const x=R()*P,y=yf(x)+4,s=.7+R()*.6;crown(g,R,x,y-7*s,15*s,8*s,cols,34,3.2*s)}
  for(let i=0;i<2;i++){const x=R()*P;mound(g,x,yf(x)+4,.9+R()*.4,mix(p.mud[2],n[2],.35),p.rim)}
  tufts(g,R,0,P,x=>yf(x)+6,420,[n[2],n[1],n[3]],4,13,1.1);
 });
}
/* ground strip: grass edge over red laterite with pebbles and cracks */
function buildGround(p){
 const P=420,y0=GY-20,h=H-y0,gr=p.grass,gd=p.ground;
 return mkLayer(P,y0,h,1,53,(g,R)=>{
  const sg=g.createLinearGradient(0,GY,0,H);sg.addColorStop(0,gd[0]);sg.addColorStop(1,gd[1]);g.fillStyle=sg;g.fillRect(-2,GY,P+4,H-GY+2);
  g.strokeStyle=rgba(gd[1],.35);g.lineWidth=.9;g.beginPath();for(let i=0;i<4;i++){const yy=GY+24+i*16+R()*6;g.moveTo(-2,yy);for(let x=0;x<=P+2;x+=20)g.lineTo(x,yy+Math.sin(x*.05+i)*2)}g.stroke();
  g.strokeStyle=rgba(shade(gd[1],-.3),.5);g.lineWidth=.8;g.beginPath();for(let i=0;i<9;i++){let x=R()*P,y=GY+18+R()*60;g.moveTo(x,y);for(let k=0;k<4;k++){x+=4+R()*8;y+=(R()-.5)*7;g.lineTo(x,y)}}g.stroke();
  for(let i=0;i<70;i++){const x=R()*P,y=GY+14+R()*(H-GY-16),rx=1+R()*3.2,ry=rx*(.5+R()*.3);
   g.fillStyle=rgba('#000000',.22);g.beginPath();g.ellipse(x+.6,y+.9,rx,ry,0,0,TAU);g.fill();
   g.fillStyle=mix(gd[2],gd[0],R()*.5);g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();
   g.fillStyle=rgba('#ffffff',.18);g.beginPath();g.ellipse(x-rx*.3,y-ry*.35,rx*.45,ry*.35,0,0,TAU);g.fill()}
  const sh=g.createLinearGradient(0,GY+2,0,GY+16);sh.addColorStop(0,'rgba(0,0,0,.35)');sh.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=sh;g.fillRect(-2,GY+2,P+4,14);
  g.fillStyle=gr[0];g.beginPath();g.moveTo(-2,GY+7);for(let x=-2;x<=P+2;x+=6)g.lineTo(x,GY+5+Math.sin(x*.21)*1.6+Math.sin(x*.07)*1.4);g.lineTo(P+2,GY-2);g.lineTo(-2,GY-2);g.closePath();g.fill();
  g.fillStyle=gr[1];g.fillRect(-2,GY-2,P+4,4);
  tufts(g,R,-2,P+2,()=>GY+5,360,[gr[0],gr[1],gr[2]],5,16,1.2);
 });
}
function buildSky(p){
 const c=mkC(1,256),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);
 gr.addColorStop(0,p.sky[0]);gr.addColorStop(.55,p.sky[1]);gr.addColorStop(.86,p.sky[2]);gr.addColorStop(1,mix(p.sky[2],p.haze[0],.5));
 g.fillStyle=gr;g.fillRect(0,0,1,256);return c;
}
function buildGlow(col,a1){const c=mkC(256,256),g=c.getContext('2d'),gr=g.createRadialGradient(128,128,0,128,128,128);
 gr.addColorStop(0,rgba(col,1));gr.addColorStop(.18,rgba(col,a1));gr.addColorStop(.5,rgba(col,a1*.3));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(0,0,256,256);return c}
function buildRays(col){const c=mkC(512,512),g=c.getContext('2d');g.translate(256,256);const R=mkR(5);
 for(let i=0;i<11;i++){const a=i/11*TAU+R()*.3,w=.05+R()*.08,gr=g.createRadialGradient(0,0,20,0,0,256);gr.addColorStop(0,rgba(col,.55));gr.addColorStop(1,rgba(col,0));
  g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.arc(0,0,256,a-w,a+w);g.closePath();g.fill()}return c}
function buildBand(col){const c=mkC(1,64),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,64);gr.addColorStop(0,rgba(col,0));gr.addColorStop(.6,rgba(col,1));gr.addColorStop(1,rgba(col,.35));g.fillStyle=gr;g.fillRect(0,0,1,64);return c}
function buildClouds(p){
 const out=[];
 for(let k=0;k<5;k++){const R=mkR(71+k*13),w=130+R()*110,hh=50+R()*24,s=S*.6,c=mkC(w*s,hh*s),g=c.getContext('2d');g.scale(s,s);
  const gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,p.cloud[0]);gr.addColorStop(.55,mix(p.cloud[0],p.cloud[1],.35));gr.addColorStop(1,p.cloud[1]);
  const blobs=[];for(let i=0;i<9;i++){const t=i/8,r=(10+R()*10)*(1-Math.abs(t-.5)*.9)+6;blobs.push([16+t*(w-32),hh-8-r*.8-R()*6,r])}
  g.fillStyle=gr;g.beginPath();for(const b of blobs){g.moveTo(b[0]+b[2],b[1]);g.arc(b[0],b[1],b[2],0,TAU)}g.moveTo(w*.84,hh-12);g.ellipse(w/2,hh-12,w*.34,7,0,0,TAU);g.fill();
  g.fillStyle=rgba(shade(p.cloud[0],.3),.5);g.beginPath();for(const b of blobs){const r=b[2]*.55;g.moveTo(b[0]-b[2]*.25+r,b[1]-b[2]*.3);g.arc(b[0]-b[2]*.25,b[1]-b[2]*.3,r,0,TAU)}g.fill();
  out.push({c,w,h:hh})}
 return out;
}
function buildMoon(p){const r=p.sun.r,s=S,c=mkC(r*2*s+4,r*2*s+4),g=c.getContext('2d');g.translate(c.width/2,c.height/2);g.scale(s,s);
 const gr=g.createRadialGradient(-r*.3,-r*.3,1,0,0,r);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,p.sun.col);g.fillStyle=gr;g.beginPath();g.arc(0,0,r,0,TAU);g.fill();
 g.fillStyle='rgba(120,120,150,.18)';const R=mkR(9);for(let i=0;i<7;i++){const a=R()*TAU,d=R()*r*.65,cr=r*(.1+R()*.16);g.beginPath();g.arc(Math.cos(a)*d,Math.sin(a)*d,cr,0,TAU);g.fill()}
 return c}
function buildDisc(p){const r=p.sun.r,c=mkC(r*2.6*S,r*2.6*S),g=c.getContext('2d');g.translate(c.width/2,c.height/2);g.scale(S,S);
 const gr=g.createRadialGradient(0,0,0,0,0,r*1.3);gr.addColorStop(0,'#ffffff');gr.addColorStop(.45,mix('#ffffff',p.sun.col,.6));gr.addColorStop(.74,p.sun.col);gr.addColorStop(1,rgba(p.sun.col,0));g.fillStyle=gr;g.beginPath();g.arc(0,0,r*1.3,0,TAU);g.fill();return c}
function buildStars(){const P=300,s=S*.8,c=mkC(P*s,P*s),g=c.getContext('2d');g.scale(s,s);const R=mkR(31);
 for(let i=0;i<90;i++){const r=.35+R()*R()*1.1;g.fillStyle=`rgba(255,255,255,${.35+R()*.65})`;g.beginPath();g.arc(R()*P,R()*P,r,0,TAU);g.fill()}return{c,P}}
/* tower parts: body (repeats down its length), crowned cap for the lower tower and the hanging one */
function mudGrad(g,p,x0,x1){const gr=g.createLinearGradient(x0,0,x1,0),m=p.mud;gr.addColorStop(0,m[1]);gr.addColorStop(.1,m[0]);gr.addColorStop(.42,m[1]);gr.addColorStop(.8,m[2]);gr.addColorStop(1,m[3]);return gr}
function buildBody(p){
 const wl=TW+20,hl=900,s=S,c=mkC(wl*s,hl*s),g=c.getContext('2d');g.scale(s,s);const R=mkR(97),x0=10,x1=10+TW,m=p.mud,wood=mix(m[3],'#7a4a26',.45);
 g.fillStyle=mudGrad(g,p,x0,x1);g.beginPath();g.moveTo(x0,0);for(let y=0;y<=hl;y+=18)g.lineTo(x0+Math.sin(y*.045)*.9,y);g.lineTo(x1,hl);for(let y=hl;y>=0;y-=18)g.lineTo(x1+Math.sin(y*.05+1)*.9,y);g.closePath();g.fill();
 g.save();g.clip();
 g.strokeStyle=rgba(m[3],.09);g.lineWidth=.8;g.beginPath();for(let y=4;y<hl;y+=9){g.moveTo(x0,y+R());g.lineTo(x1,y+R())}g.stroke();
 for(let i=0;i<170;i++){g.fillStyle=R()<.5?rgba(m[0],.13):rgba(m[3],.09);g.beginPath();g.ellipse(x0+R()*TW,R()*hl,2+R()*7,1.5+R()*4,0,0,TAU);g.fill()}
 g.strokeStyle=rgba(m[3],.1);g.lineWidth=1;g.beginPath();for(let i=0;i<22;i++){const x=x0+R()*TW,y=R()*hl;g.moveTo(x,y);g.lineTo(x+R()*2-1,y+20+R()*40)}g.stroke();
 g.restore();
 for(let y=36;y<hl;y+=64){
  g.fillStyle=wood;g.fillRect(x0-7,y-1.1,9,2.3);g.fillRect(x1-2,y-1.1,9,2.3);
  for(const fx of[22,38,54]){g.fillStyle=shade(wood,-.35);g.beginPath();g.arc(x0+fx,y,1.6,0,TAU);g.fill();g.fillStyle=rgba(shade(wood,.4),.6);g.beginPath();g.arc(x0+fx-.4,y-.4,.7,0,TAU);g.fill()}}
 for(let y=100;y<hl;y+=150){const cx=x0+TW*.5+(R()-.5)*14,w=9,h=14;
  g.fillStyle=m[3];g.beginPath();g.moveTo(cx-w/2,y);g.lineTo(cx-w/2,y-h+w/2);g.arc(cx,y-h+w/2,w/2,Math.PI,0);g.lineTo(cx+w/2,y);g.fill();
  if(p.win>0){g.fillStyle=rgba('#ffb848',p.win);g.beginPath();g.moveTo(cx-w/2+1.4,y);g.lineTo(cx-w/2+1.4,y-h+w/2);g.arc(cx,y-h+w/2,w/2-1.4,Math.PI,0);g.lineTo(cx+w/2-1.4,y);g.fill();
   const gl=g.createRadialGradient(cx,y-h/2,0,cx,y-h/2,22);gl.addColorStop(0,`rgba(255,170,70,${.35*p.win})`);gl.addColorStop(1,'rgba(255,170,70,0)');g.fillStyle=gl;g.fillRect(cx-22,y-h/2-22,44,44)}}
 return{c,s};
}
function buildCap(p,down){
 const wl=TW+20,hl=CAP+(down?0:9),s=S,c=mkC(wl*s,hl*s),g=c.getContext('2d');g.scale(s,s);g.translate(3,0);
 const bw=TW+14,m=p.mud,wood=mix(m[3],'#7a4a26',.45);
 if(down){g.translate(0,CAP);g.scale(1,-1)}
 const gr=mudGrad(g,p,0,bw);g.fillStyle=gr;
 g.beginPath();for(let k=0;k<5;k++){const cx=6+k*(bw-12)/4;g.moveTo(cx-5,10);g.quadraticCurveTo(cx-4.2,2.5,cx,0);g.quadraticCurveTo(cx+4.2,2.5,cx+5,10);g.closePath()}g.fill();
 g.beginPath();g.moveTo(0,11);g.quadraticCurveTo(0,8,3,8);g.lineTo(bw-3,8);g.quadraticCurveTo(bw,8,bw,11);g.lineTo(bw,CAP-2);g.quadraticCurveTo(bw,CAP,bw-2,CAP);g.lineTo(2,CAP);g.quadraticCurveTo(0,CAP,0,CAP-2);g.closePath();g.fill();
 g.fillStyle=rgba(down?m[3]:m[0],down?.3:.6);g.fillRect(2,8,bw-4,1.6);
 g.fillStyle=rgba(m[3],.35);g.fillRect(1,CAP-2.5,bw-2,2.5);
 g.fillStyle=wood;g.fillRect(-4,14,6,2.2);g.fillRect(bw-2,14,6,2.2);
 if(!down){const sh=g.createLinearGradient(0,CAP,0,CAP+9);sh.addColorStop(0,'rgba(0,0,0,.38)');sh.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=sh;g.fillRect(7,CAP,TW,9)}
 return{c,s};
}
function buildShadow(){const c=mkC(128,32),g=c.getContext('2d'),gr=g.createRadialGradient(64,16,0,64,16,64);gr.addColorStop(0,'rgba(0,0,0,.45)');gr.addColorStop(1,'rgba(0,0,0,0)');g.setTransform(1,0,0,.25,0,12);g.fillStyle=gr;g.fillRect(0,0,128,128);return c}
const shadowSpr=buildShadow();
const glowDot=buildGlow('#ffffff',.5);

/* ================= stage scenery sets, built ahead of time a piece per frame ================= */
const sets={};let jobs=[];
function* setBuilder(i){
 const p=STAGES[i].p,T={i,p,s:S,ready:false};
 T.sky=buildSky(p);T.glow=buildGlow(p.sun.glow,.55);T.band=buildBand(p.haze[0]);if(p.rays)T.rays=buildRays(p.sun.glow);if(p.moon)T.moon=buildMoon(p);else T.disc=buildDisc(p);yield;
 T.clouds=buildClouds(p);yield;
 T.far=buildFar(p);yield;
 T.mid=buildMid(p);yield;
 T.near=buildNear(p);yield;
 T.ground=buildGround(p);yield;
 T.body=buildBody(p);T.capUp=buildCap(p,false);T.capDown=buildCap(p,true);yield;
 birdFrames(skin(),p.bird);
 const old=sets[i];sets[i]=T;T.ready=true;if(old&&old!==T)freeSet(i,old);
}
function queueAll(){for(let i=0;i<STAGES.length;i++)ensureSet(i,false)}
function ensureSet(i,sync){
 const T=sets[i];
 if(T&&T.ready&&Math.abs(T.s-S)/S<.02)return T;
 if(!sync){if(!jobs.some(j=>j.i===i))jobs.push({i,gen:setBuilder(i)});return T&&T.ready?T:null}
 jobs=jobs.filter(j=>j.i!==i);const gen=setBuilder(i);while(!gen.next().done);return sets[i];
}
function runJobs(){
 if(!jobs.length)return;const t0=performance.now(),fly=state==='play'&&!paused;
 /* in flight only one small piece per frame, and only for a scene that is waiting */
 if(fly){if(pendScene<0)return;const j=jobs.find(j=>j.i===pendScene);if(j&&j.gen.next().done)jobs.splice(jobs.indexOf(j),1);return}
 while(jobs.length&&performance.now()-t0<6){const j=jobs[0];if(j.gen.next().done)jobs.shift()}
}
function freeSet(i,T){const own=!T;T=T||sets[i];if(!T)return;for(const k of['sky','glow','band','rays','moon','disc'])if(T[k])T[k].width=0;
 for(const k of['far','mid','near','ground','body','capUp','capDown'])if(T[k])T[k].c.width=0;if(T.clouds)for(const c of T.clouds)c.c.width=0;if(own)delete sets[i]}
let curSet=0,fadeFrom=-1,fadeT=1,pendScene=-1;
function setScene(i,instant){
 pendScene=-1;if(i===curSet&&!instant)return;
 const T=sets[i],ok=T&&T.ready&&Math.abs(T.s-S)/S<.02;
 /* in flight, an unbuilt scene waits for its turn instead of freezing the game */
 if(!ok&&!instant&&state==='play'){ensureSet(i,false);pendScene=i;return}
 if(!ok)ensureSet(i,true);
 if(instant||reduced){fadeFrom=-1;fadeT=1}else{fadeFrom=curSet;fadeT=0}
 curSet=i;
}

/* ================= the bird ================= */
const OUT='#2a160a';
function wingShape(g,sk,ang,far){
 const d=far?-.4:0,wc=far?shade(sk.wing,d):sk.wing,ec=far?shade(sk.edge,d):sk.edge,cc=far?shade(sk.covert,d):sk.covert,ce=far?shade(sk.covertEdge,d):sk.covertEdge;
 g.save();g.translate(-2,-3);g.rotate(ang);
 const F=[];for(let k=0;k<6;k++){const len=23-k*2.4;F.push([-(5+len/2),-1+k*1.3,len/2,2.6,-k*.06])}
 g.strokeStyle=OUT;g.lineWidth=2.3;
 for(const f of F){g.beginPath();g.ellipse(f[0],f[1],f[2],f[3],f[4],0,TAU);g.stroke()}
 g.beginPath();g.ellipse(-6,-1,9.5,5.4,0,0,TAU);g.stroke();
 for(let k=F.length-1;k>=0;k--){const f=F[k];g.fillStyle=k%2?shade(wc,-.08):wc;g.beginPath();g.ellipse(f[0],f[1],f[2],f[3],f[4],0,TAU);g.fill();
  g.strokeStyle=ec;g.lineWidth=.75;g.beginPath();g.ellipse(f[0],f[1]+.5,f[2]-.6,f[3]-.6,f[4],.2,Math.PI-.2);g.stroke()}
 const cg=g.createLinearGradient(0,-6,0,4);cg.addColorStop(0,shade(cc,.12));cg.addColorStop(1,cc);g.fillStyle=cg;g.beginPath();g.ellipse(-6,-1,9.5,5.4,0,0,TAU);g.fill();
 g.strokeStyle=ce;g.lineWidth=.9;g.beginPath();for(let i=0;i<4;i++){const x=-1.5-i*3.6;g.moveTo(x+1.8,2.6);g.arc(x,2.6,1.8,0,Math.PI)}g.stroke();
 g.fillStyle=rgba(ce,.75);g.beginPath();g.ellipse(-5,-3.6,7.5,1.9,0,0,TAU);g.fill();
 g.restore();
}
function drawBird(g,sk,a,closed){
 g.lineJoin='round';g.lineCap='round';
 const ang=.15-a*.95;
 if(a<.35){g.save();g.translate(2,-6);g.scale(.86,.86);wingShape(g,sk,ang-.12,true);g.restore()}
 const tail=()=>{g.beginPath();g.moveTo(-12,-2);g.quadraticCurveTo(-22,-6,-31,-6.5);g.lineTo(-33,-1);g.lineTo(-31,3.5);g.quadraticCurveTo(-22,5,-12,5);g.closePath()};
 if(sk.streamers){g.strokeStyle=OUT;g.lineWidth=2.6;g.beginPath();g.moveTo(-28,-1);g.lineTo(-45,0);g.moveTo(-28,1.5);g.lineTo(-44,4);g.stroke();g.strokeStyle=sk.tail;g.lineWidth=1.1;g.stroke()}
 g.lineWidth=2.6;g.strokeStyle=OUT;tail();g.stroke();
 const tg=g.createLinearGradient(0,-6,0,5);tg.addColorStop(0,sk.tail);tg.addColorStop(1,shade(sk.tail,-.28));g.fillStyle=tg;tail();g.fill();
 g.strokeStyle=sk.tailEdge;g.globalAlpha=.75;g.lineWidth=.8;g.beginPath();g.moveTo(-15,-1.8);g.lineTo(-30,-4.6);g.moveTo(-15,1.2);g.lineTo(-31,.4);g.moveTo(-15,3.8);g.lineTo(-30,3);g.stroke();g.globalAlpha=1;
 const body=()=>{g.beginPath();g.ellipse(-1,2,16.5,12.5,-.12,0,TAU)};
 const head=()=>{g.beginPath();g.arc(11,-5,9.6,0,TAU)};
 g.lineWidth=2.8;g.strokeStyle=OUT;body();g.stroke();head();g.stroke();
 const bg=g.createLinearGradient(0,-11,0,15);bg.addColorStop(0,sk.back);bg.addColorStop(.42,mix(sk.back,sk.belly,.6));bg.addColorStop(.62,sk.belly);bg.addColorStop(1,shade(sk.belly,-.24));
 g.fillStyle=bg;body();g.fill();
 g.save();body();g.clip();
  if(sk.spots&&!sk.spotSide){g.strokeStyle=sk.spots;g.lineWidth=1.25;g.beginPath();for(let r=0;r<3;r++)for(let i=0;i<5;i++){const x=-14+i*4.4+(r%2)*2.2,y=-9.6+r*3.1;g.moveTo(x-1.8,y-1.1);g.lineTo(x,y+.6);g.lineTo(x+1.8,y-1.1)}g.stroke()}
  if(sk.spots&&sk.spotSide){g.fillStyle=sk.spots;g.beginPath();for(let i=0;i<7;i++){const x=-11+i*3.3,y=4.5+(i%2)*2.4;g.moveTo(x+.95,y);g.arc(x,y,.95,0,TAU)}g.fill()}
  if(sk.band){g.strokeStyle=sk.band;g.lineWidth=3.4;g.globalAlpha=.85;g.beginPath();g.arc(11,-5,12.4,1.15,2.7);g.stroke();g.globalAlpha=1}
  if(sk.mask==='hood'&&sk.bib){g.fillStyle=sk.bib;g.beginPath();g.ellipse(13,1,6.5,4+sk.bibLen*16,.35,0,TAU);g.fill()}
  const hg=g.createRadialGradient(-5,-6,1,-5,-6,15);hg.addColorStop(0,`rgba(255,255,255,${sk.metal?.55:.3})`);hg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hg;g.fillRect(-20,-14,40,30);
  g.fillStyle='rgba(0,0,0,.14)';g.beginPath();g.ellipse(-1,14,16,6,0,0,TAU);g.fill();
 g.restore();
 const hg2=g.createLinearGradient(0,-15,0,5);hg2.addColorStop(0,sk.crown||sk.head);hg2.addColorStop(1,sk.head);g.fillStyle=hg2;head();g.fill();
 g.save();head();g.clip();
  if(sk.mask==='hood'&&sk.nape){g.strokeStyle=sk.nape;g.lineWidth=3;g.beginPath();g.arc(11,-5,9.6,2.3,4.3);g.stroke()}
  else if(sk.mask==='stripe'){g.strokeStyle=sk.face;g.lineWidth=3.2;g.beginPath();g.moveTo(22,-5.5);g.lineTo(9,-6.5);g.lineTo(3,-4.6);g.stroke()}
  else if(sk.mask==='line'){g.strokeStyle=sk.face;g.lineWidth=1.3;g.beginPath();g.moveTo(21,-5.5);g.lineTo(6,-6.5);g.stroke()}
  if(sk.throat&&sk.mask!=='hood'){g.fillStyle=sk.throat;g.beginPath();g.ellipse(15,1.8,6,4.4,.3,0,TAU);g.fill()}
  const hl=g.createRadialGradient(8,-10,.5,8,-10,8);hl.addColorStop(0,`rgba(255,255,255,${sk.metal?.5:.2})`);hl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hl;g.fillRect(0,-16,22,22);
 g.restore();
 const ex=14.2,ey=-7;
 if(closed){g.strokeStyle=sk.mask==='hood'?'#5a4636':OUT;g.lineWidth=1.3;g.beginPath();g.moveTo(ex-2.6,ey+.3);g.quadraticCurveTo(ex,ey+1.8,ex+2.6,ey+.3);g.stroke()}
 else{if(sk.ring){g.fillStyle=sk.ring;g.beginPath();g.arc(ex,ey,3.9,0,TAU);g.fill()}
  g.fillStyle=sk.eye;g.beginPath();g.arc(ex,ey,3,0,TAU);g.fill();
  g.fillStyle='#070302';g.beginPath();g.arc(ex+.5,ey,1.7,0,TAU);g.fill();
  g.fillStyle='#ffffff';g.beginPath();g.arc(ex-.5,ey-1.1,.85,0,TAU);g.fill()}
 const L=7+sk.billL*13,hb=1.6+sk.billR*7,bx=18.6,by=-4.6,cv=sk.curve*9;
 const bill=()=>{g.beginPath();g.moveTo(bx-1,by-hb);g.quadraticCurveTo(bx+L*.55,by-hb*.75+cv*.2,bx+L,by+cv);g.quadraticCurveTo(bx+L*.5,by+hb*.8+cv*.5,bx-1,by+hb);g.closePath()};
 g.lineWidth=2.4;g.strokeStyle=OUT;bill();g.stroke();
 const blg=g.createLinearGradient(0,by-hb,0,by+hb);blg.addColorStop(0,shade(sk.bill,.28));blg.addColorStop(1,shade(sk.bill,-.2));g.fillStyle=blg;bill();g.fill();
 g.strokeStyle=shade(sk.bill,-.5);g.lineWidth=.7;g.beginPath();g.moveTo(bx,by+hb*.1);g.quadraticCurveTo(bx+L*.5,by+hb*.15+cv*.4,bx+L*.85,by+cv*.9);g.stroke();
 wingShape(g,sk,ang,false);
}
/* 9 wing positions, eyes open and closed, tinted for the time of day */
let BF={},bfKeys=[];
function birdFrames(sk,tint){
 const key=sk.id+'|'+(tint?tint.join():'-')+'|'+S.toFixed(3);
 if(BF[key])return BF[key];
 const fr=[];
 for(let e=0;e<2;e++)for(let i=0;i<9;i++){const c=mkC(84*S,72*S),g=c.getContext('2d');g.setTransform(S,0,0,S,42*S,36*S);drawBird(g,sk,-1+i/4,e===1);
  if(tint){g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-atop';g.globalAlpha=tint[1];g.fillStyle=tint[0];g.fillRect(0,0,c.width,c.height)}fr.push(c)}
 BF[key]=fr;bfKeys.push(key);
 while(bfKeys.length>9){const k=bfKeys.shift();for(const c of BF[k])c.width=0;delete BF[k]}
 return fr;
}
const portraits={};
function makePortraits(){for(const sk of SKINS){const c=mkC(160,120),g=c.getContext('2d');g.setTransform(2.1,0,0,2.1,86,64);drawBird(g,sk,.1,false);portraits[sk.id]=c.toDataURL()}}

/* ================= particles ================= */
let parts=[];
function emit(o){if(parts.length<220)parts.push(Object.assign({g:0,drag:1,grow:0,a:1,rot:0,vr:0,type:'dot',scroll:0},o,{max:o.life}))}
const fireflies=Array.from({length:22},()=>({x:Math.random()*500,y:430+Math.random()*200,ph:Math.random()*TAU,sp:.5+Math.random()}));
const motes=Array.from({length:34},()=>({x:Math.random()*500,y:Math.random()*640,ph:Math.random()*TAU,r:.6+Math.random()*1.4}));
const clouds=Array.from({length:9},(_,i)=>({x:i*140+Math.random()*60,y:40+Math.random()*250,k:i%5,sc:.7+Math.random()*.6,sp:.03+Math.random()*.04}));
const flock={x:-200,y:200,t:0};
let shoot={t:0,x:0,y:0,vx:0,vy:0},shootNext=2,leafT=1;

/* ================= audio ================= */
let ac=null;
function au(){if(!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch(e){ac=null}}if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});return ac}
function tone(f1,f2,dur,type,vol,delay=0){
 if(muted)return;const a=au();if(!a)return;
 const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();
 o.type=type;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 o.connect(g).connect(a.destination);o.start(t);o.stop(t+dur+.03);
}
function noise(dur,vol,freq=900){
 if(muted)return;const a=au();if(!a)return;
 const n=a.sampleRate*dur|0,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**2;
 const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();
 s.buffer=b;f.type='lowpass';f.frequency.value=freq;g.gain.value=vol;s.connect(f).connect(g).connect(a.destination);s.start();
}
const sfx={
 flap(){tone(480,880,.09,'triangle',.1);noise(.08,.12,2400)},
 score(){tone(988,988,.07,'square',.045);tone(1319,1319,.12,'square',.045,.06)},
 hit(){noise(.3,.55);tone(220,55,.3,'sawtooth',.12)},
 fall(){tone(700,110,.55,'sine',.12,.12)},
 stage(){[523,659,784,1047].forEach((f,i)=>tone(f,f*1.01,.16,'triangle',.09,i*.08))},
 best(){[784,988,1175,1568].forEach((f,i)=>tone(f,f,.18,'triangle',.08,i*.1))}
};

/* ================= game state ================= */
let state='menu',paused=false,time=0,worldX=0,speed=60;
let score=0,stageIdx=0,towers=[];
const dbg={};let shake=0,flash=0,deadT=0,overAt=0,squash=0,blink=0,nextBlink=2,bscale=1.5;
const bird={x:W/2,y:250,vy:0,r:12,rot:0,w:0,flapT:0};

function curStage(){let i=0;for(let k=0;k<STAGES.length;k++)if(score>=STAGES[k].at)i=k;return Math.max(i,dbg.force|0)}
function spawn(x){
 const st=STAGES[stageIdx],gap=st.gap,lo=105+gap/2,hi=GY-95-gap/2,prev=towers[towers.length-1];
 let c=lo+Math.random()*(hi-lo);
 if(prev)c=clamp(c,prev.base-210,prev.base+210);
 let amp=Math.random()<st.mv?st.amp:0;amp=Math.min(amp,(hi-lo)/2);c=clamp(c,lo+amp,hi-amp);
 towers.push({x,base:c,y:c,gap,amp,ph:Math.random()*TAU,fr:1.2+Math.random()*.9,scored:false,v:Math.random()*230});
}
function reset(){
 towers=[];parts=[];score=0;stageIdx=0;speed=STAGES[0].speed;
 bird.y=330;bird.vy=0;bird.rot=0;bird.flapT=0;
 shake=flash=0;deadT=0;
 $('score').textContent='0';updateProg();
 if(curSet!==0)setScene(0);
}
function flap(){
 bird.vy=FLAP;bird.flapT=.34;bird.w=-Math.PI/2;squash=1;sfx.flap();
 for(let i=0;i<3;i++)emit({x:bird.x-8,y:bird.y+4,vx:-40-Math.random()*40,vy:30+Math.random()*30,life:.35,size:1.6,grow:4,c:'#ffffff',a:.35,drag:.9});
}
function hitRect(cx,cy,r,x,y,w,h){const nx=clamp(cx,x,x+w),ny=clamp(cy,y,y+h);return (cx-nx)**2+(cy-ny)**2<r*r}
function collide(){
 const {x,y,r}=bird;
 if(y+r>=GY)return true;
 for(const t of towers){
  if(t.x>x+r+8||t.x+TW<x-r-8)continue;
  const top=t.y-t.gap/2,bot=t.y+t.gap/2;
  if(hitRect(x,y,r,t.x,-400,TW,top-CAP+400)||hitRect(x,y,r,t.x-7,top-CAP,TW+14,CAP)||hitRect(x,y,r,t.x-7,bot,TW+14,CAP)||hitRect(x,y,r,t.x,bot+CAP,TW,GY))return true;
 }
 return false;
}
function die(){
 state='dying';deadT=0;shake=.4;flash=1;sfx.hit();try{navigator.vibrate&&navigator.vibrate(45)}catch(e){}
 if(bird.y+bird.r<GY){bird.vy=Math.min(bird.vy,-260);sfx.fall()}
 const sk=skin(),cols=[sk.belly,sk.covertEdge,sk.wing,sk.back];
 for(let i=0;i<12;i++){const a=Math.random()*TAU,v=60+Math.random()*120;emit({type:'feather',x:bird.x,y:bird.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-60,g:160,drag:.95,life:1.4+Math.random()*.8,size:4+Math.random()*2.5,c:cols[i%4],rot:Math.random()*6,vr:(Math.random()-.5)*10})}
 for(let i=0;i<14;i++){const a=Math.random()*TAU,v=80+Math.random()*160;emit({x:bird.x,y:bird.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.45,size:1.8,c:'#fff4c8',drag:.9})}
 setPlayUI(false);
}
function gameOver(){
 state='over';overAt=time;games++;
 const old=best,newBest=score>best;if(newBest)best=score;
 const reached=curStage();if(reached>bestStage)bestStage=reached;
 store.set('best',best);store.set('games',games);store.set('bestStage',bestStage);
 $('oScore').textContent=score;$('oBest').textContent=best;
 const m=MEDALS.find(m=>score>=m.at),md=$('medal');
 md.className='medal'+(m?'':' none');md.textContent=m?m.name:'No medal';md.style.background=m?m.c:'';
 const notes=[];if(newBest&&score>0){notes.push('New best!');sfx.best()}
 const un=SKINS.filter(s=>s.need>old&&s.need<=best);if(un.length)notes.push('Unlocked '+un.map(s=>s.name).join(', '));
 notes.push('Reached '+STAGES[reached].name);
 $('oNote').textContent=notes.join(' · ');
 show('over');renderSkins();renderLadder();
}
function toReady(){reset();state='ready';show(null);setPlayUI(false);$('ready').hidden=false;$('hud').hidden=true}
function startPlay(){state='play';bird.x=BX;spawn(VW+90);setPlayUI(true);$('ready').hidden=true;$('hud').hidden=false;flap()}
function action(){
 au();
 if(paused){setPause(false);return}
 if(state==='menu')toReady();
 else if(state==='ready')startPlay();
 else if(state==='play')flap();
 else if(state==='over'&&time-overAt>.6)toReady();
}
function stageUp(i){
 stageIdx=i;sfx.stage();renderLadder();setScene(i);
 $('bSmall').textContent='Stage '+(i+1);$('bName').textContent=STAGES[i].name;
 if(!reduced)$('banner').animate([{opacity:0,transform:'translateY(2cqh) scale(.9)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.8},{opacity:0,transform:'translateY(-2cqh)'}],{duration:2400,easing:'ease-out'});
 else $('banner').animate([{opacity:1},{opacity:1},{opacity:0}],{duration:2000});
 for(let i=0;i<28;i++){const a=i/28*TAU;emit({type:'spark',x:bird.x,y:bird.y,vx:Math.cos(a)*220,vy:Math.sin(a)*220,life:.8,size:3.2,c:'#ffe27a',drag:.92,rot:a})}
}
function updateProg(){
 const i=curStage(),s=STAGES[i],n=STAGES[i+1];
 $('pName').textContent=s.name;
 $('pBar').style.width=(n?clamp((score-s.at)/(n.at-s.at),0,1)*100:100)+'%';
}

/* ================= update (fixed step) ================= */
function update(dt){
 time+=dt;
 const moving=state==='menu'||state==='ready'||state==='play';
 speed+=((state==='play'?STAGES[stageIdx].speed:state==='over'||state==='dying'?0:80)-speed)*(1-Math.exp(-dt*(state==='dying'?12:2)));
 if(moving||speed>1)worldX+=speed*dt;
 bird.flapT=Math.max(0,bird.flapT-dt);
 squash=Math.max(0,squash-dt*5);
 bscale+=((state==='menu'?1.5:1)-bscale)*(1-Math.exp(-dt*5));
 if(state==='menu'||state==='ready'){
  const tx=state==='menu'?VW/2:BX,ty=state==='menu'?235:330;
  bird.x+=(tx-bird.x)*(1-Math.exp(-dt*4));bird.y+=(ty+Math.sin(time*2.6)*9-bird.y)*(1-Math.exp(-dt*6));
  bird.rot=Math.sin(time*2.6+1)*.06;
 }
 if(state==='play'){
  bird.vy=Math.min(MAXF,bird.vy+G*dt);bird.y+=bird.vy*dt;
  if(bird.y<-24){bird.y=-24;bird.vy=Math.max(bird.vy,0)}
  const tr=bird.vy<0?-.42:Math.min(1.45,bird.vy/520);
  bird.rot+=(tr-bird.rot)*(1-Math.exp(-dt*(bird.vy<0?18:6)));
  for(const t of towers){
   t.x-=speed*dt;if(t.amp)t.y=t.base+Math.sin(time*t.fr+t.ph)*t.amp;
   if(!t.scored&&t.x+TW/2<bird.x){
    t.scored=true;score++;sfx.score();
    const el=$('score');el.textContent=score;if(!reduced)el.animate([{transform:'scale(1.35)'},{transform:'scale(1)'}],{duration:220,easing:'ease-out'});
    updateProg();
    const ni=curStage();if(ni!==stageIdx)stageUp(ni);
    for(let i=0;i<6;i++){const a=Math.random()*TAU;emit({type:'spark',x:bird.x+6,y:bird.y,vx:Math.cos(a)*120,vy:Math.sin(a)*120,life:.45,size:2.4,c:'#ffe58a',drag:.9,rot:a})}
   }
  }
  towers=towers.filter(t=>t.x+TW>-40);
  const last=towers[towers.length-1],sp=STAGES[stageIdx].space;
  if(!last||last.x+sp<=VW+TW+40)spawn(last?last.x+sp:VW+90);
  if(collide())die();
 }
 if(state==='dying'){
  if(bird.y+bird.r<GY){bird.vy=Math.min(MAXF,bird.vy+G*dt);bird.y+=bird.vy*dt;bird.rot+=(Math.PI/2-bird.rot)*(1-Math.exp(-dt*6))}
  if(bird.y+bird.r>=GY){
   if(bird.vy>0){for(let i=0;i<16;i++){const a=Math.PI+Math.random()*Math.PI;emit({x:bird.x,y:GY,vx:Math.cos(a)*90,vy:Math.sin(a)*70,g:120,life:.8,size:3,grow:8,c:'#d8a878',a:.5,drag:.92})}shake=Math.max(shake,.22)}
   bird.y=GY-bird.r;bird.vy=0;deadT+=dt;
   bird.rot+=(Math.PI/2-bird.rot)*(1-Math.exp(-dt*8));
   if(deadT>.6)gameOver();
  }
 }
 bird.w+=dt*(bird.flapT>0?24:state==='play'?0:12);
 for(const p of parts){const dr=p.drag**(dt*60);p.life-=dt;p.vx*=dr;p.vy*=dr;p.vy+=p.g*dt;p.x+=p.vx*dt-(p.scroll?speed*p.scroll*dt:0);p.y+=p.vy*dt;p.size+=p.grow*dt;p.rot+=p.vr*dt}
 parts=parts.filter(p=>p.life>0&&p.x>-60);
 const P=STAGES[curSet].p;
 if(P.leaves&&moving&&state!=='menu'){leafT-=dt*P.leaves;if(leafT<0){leafT=1.4+Math.random()*2;const cs=P.wind>1?['#c89a4a','#a8803a','#d8b060']:['#7a9a34','#a8b040','#c88a3a'];
  emit({type:'leaf',x:VW+10,y:300+Math.random()*300,vx:-60-P.wind*60,vy:10,g:0,drag:1,life:9,size:3+Math.random()*1.5,c:cs[Math.random()*3|0],rot:Math.random()*6,vr:3+Math.random()*3,ph:Math.random()*6})}}
 shake=Math.max(0,shake-dt);flash=Math.max(0,flash-dt*3);
 nextBlink-=dt;if(nextBlink<0){blink=.13;nextBlink=2+Math.random()*3}blink=Math.max(0,blink-dt);
 if(fadeT<1)fadeT=Math.min(1,fadeT+dt/1.6);
}

/* ================= drawing ================= */
function drawLayer(L,off,ox,oy){
 const k=S/L.s,sw=L.P*L.s,pw=L.P*S,dh=L.c.height*k,dy=L.y0*S+oy;
 let x=-((off*S)%pw)+ox;if(x>0)x-=pw;
 for(;x<cw;x+=pw)ctx.drawImage(L.c,L.pad,0,sw,L.c.height,x,dy,pw,dh);
}
function drawWorld(T,al,ox,oy){
 const p=T.p;ctx.globalAlpha=al;
 ctx.setTransform(1,0,0,1,0,0);
 ctx.drawImage(T.sky,0,0,1,256,0,0,cw,640*S);
 if(p.stars){const st=stars,k=S/(S*.8),pw=st.P*S;ctx.globalAlpha=al*Math.min(1,p.stars);
  for(let x=-((worldX*.01*S)%pw);x<cw;x+=pw)for(let y=0;y<520*S;y+=pw)ctx.drawImage(st.c,x,y,pw,pw);
  if(p.stars>1){ctx.fillStyle='#ffffff';for(let i=0;i<14;i++){const sx=((i*97.3)%VW)*S,sy=(20+((i*61.7)%300))*S,tw=.5+.5*Math.sin(time*3+i*1.7);ctx.globalAlpha=al*tw;ctx.fillRect(sx-S,sy-S,2*S,2*S)}}
  ctx.globalAlpha=al}
 const sx=p.sun.x*VW*S,sy=p.sun.y*S,gr=p.sun.gr*S;
 if(T.rays){ctx.globalAlpha=al*p.rays;ctx.setTransform(1,0,0,1,sx,sy);ctx.rotate(time*.02);ctx.drawImage(T.rays,-gr*1.3,-gr*1.3,gr*2.6,gr*2.6);ctx.setTransform(1,0,0,1,0,0)}
 ctx.globalAlpha=al*p.sun.ga;ctx.drawImage(T.glow,sx-gr,sy-gr,gr*2,gr*2);ctx.globalAlpha=al;
 if(T.moon)ctx.drawImage(T.moon,sx-T.moon.width/2,sy-T.moon.height/2);
 else ctx.drawImage(T.disc,sx-T.disc.width/2,sy-T.disc.height/2);
 if(shoot.t>0&&p.shoot){ctx.globalAlpha=al*Math.sin(shoot.t*Math.PI);ctx.strokeStyle='#ffffff';ctx.lineWidth=1.4*S;ctx.beginPath();ctx.moveTo(shoot.x*S,shoot.y*S);ctx.lineTo((shoot.x-shoot.vx*.12)*S,(shoot.y-shoot.vy*.12)*S);ctx.stroke();ctx.globalAlpha=al}
 ctx.globalAlpha=al*p.cloud[2];
 for(const c of clouds){const sp=T.clouds[c.k],w=sp.w*c.sc*S,h=sp.h*c.sc*S;let x=((c.x-worldX*c.sp-time*4)%1260+1260)%1260-220;ctx.drawImage(sp.c,x*S,c.y*S,w,h)}
 ctx.globalAlpha=al;
 drawLayer(T.far,worldX*.06,0,0);
 ctx.globalAlpha=al*p.haze[1];ctx.drawImage(T.band,0,0,1,64,0,470*S,cw,170*S);ctx.globalAlpha=al;
 if(p.flock&&flock.x>-60){ctx.strokeStyle=rgba(shade(p.far[0],-.55),.7);ctx.lineWidth=1.3*S;ctx.beginPath();
  for(let i=0;i<6;i++){const fx=(flock.x+(i%2?12:0)+i*14)*S,fy=(flock.y+Math.abs(i-2.5)*7+Math.sin(time*2+i)*2)*S,f=Math.sin(time*9+i)*3*S;ctx.moveTo(fx-5*S,fy-f);ctx.quadraticCurveTo(fx-2*S,fy-2*S,fx,fy);ctx.quadraticCurveTo(fx+2*S,fy-2*S,fx+5*S,fy-f)}ctx.stroke()}
 drawLayer(T.mid,worldX*.18,ox*.3,0);
 ctx.globalAlpha=al*p.haze[1]*.45;ctx.drawImage(T.band,0,0,1,64,0,540*S,cw,120*S);ctx.globalAlpha=al;
 drawLayer(T.near,worldX*.42,ox*.6,oy*.6);
 if(p.dust){ctx.globalAlpha=al*p.dust;ctx.fillStyle=p.dustCol;ctx.fillRect(0,0,cw,ch);ctx.globalAlpha=al}
 /* towers */
 const k=S/T.body.s,bw=T.body.c.width;
 for(const t of towers){
  const tx=(t.x-10)*S+ox,top=t.y-t.gap/2,bot=t.y+t.gap/2,h1=top-CAP,y2=bot+CAP;
  if(tx>cw||tx+bw*k<0)continue;
  if(h1>0)ctx.drawImage(T.body.c,0,Math.max(0,900-h1-t.v)*T.body.s,bw,h1*T.body.s,tx,oy,bw*k,h1*S);
  ctx.drawImage(T.capDown.c,tx,h1*S+oy,T.capDown.c.width*k,T.capDown.c.height*k);
  const hb=GY+6-y2;if(hb>0)ctx.drawImage(T.body.c,0,t.v*T.body.s,bw,hb*T.body.s,tx,y2*S+oy,bw*k,hb*S);
  ctx.drawImage(T.capUp.c,tx,bot*S+oy,T.capUp.c.width*k,T.capUp.c.height*k);
 }
 drawLayer(T.ground,worldX,ox,oy);
 for(const t of towers){const tx=(t.x+TW*.55)*S+ox;if(tx>cw+60*S||tx<-80*S)continue;ctx.globalAlpha=al*.7;ctx.drawImage(shadowSpr,tx-TW*.85*S,(GY-4)*S+oy,TW*1.7*S,14*S)}
 ctx.globalAlpha=al;
 /* swaying grass in front of the tower feet */
 const gp=420,wind=p.wind;ctx.setTransform(S,0,0,S,ox,oy);ctx.lineCap='round';ctx.lineWidth=1.6;
 for(let c=0;c<2;c++){ctx.strokeStyle=p.grass[c+1];ctx.beginPath();
  for(let i=c;i<30;i+=2){const bx0=i*14+((i*37)%11);let x=((bx0-worldX)%gp+gp)%gp-20;
   for(;x<VW+20;x+=gp){const h=12+((i*53)%14),sw=(Math.sin(time*2.3+x*.05+i)*.5+.6)*wind*5;ctx.moveTo(x,GY+6);ctx.quadraticCurveTo(x+sw*.3,GY+6-h*.6,x+sw,GY+6-h)}}
  ctx.stroke()}
 ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
}
function drawPlayer(ox,oy){
 const T=sets[curSet],fT=fadeFrom>=0&&fadeT<.5?sets[fadeFrom]:T;
 const fr=birdFrames(skin(),(fT||T).p.bird);
 let a;
 if(state==='dying'||state==='over')a=.8;
 else if(bird.flapT>0||state!=='play')a=Math.sin(bird.w);
 else if(bird.vy>320)a=-.35;
 else a=.15+Math.sin(time*3)*.05;
 const idx=clamp(Math.round((a+1)*4),0,8)+((blink>0||state==='dying'||state==='over')?9:0);
 const sq=Math.sin(squash*Math.PI)*.08,c=Math.cos(bird.rot),s=Math.sin(bird.rot),sc=bscale*.95;
 ctx.setTransform(c*sc*(1+sq*.4),s*sc*(1+sq*.4),-s*sc*(1-sq),c*sc*(1-sq),bird.x*S+ox,bird.y*S+oy);
 ctx.drawImage(fr[idx],-42*S,-36*S);
 ctx.setTransform(1,0,0,1,0,0);
}
function drawFx(ox,oy){
 const p=STAGES[curSet].p;
 ctx.setTransform(S,0,0,S,ox,oy);
 for(const q of parts){const al=q.a*Math.min(1,q.life/q.max*2);ctx.globalAlpha=al;ctx.fillStyle=q.c;
  if(q.type==='feather'||q.type==='leaf'){const yy=q.type==='leaf'?q.y+Math.sin(time*2+q.ph)*10:q.y;ctx.save();ctx.translate(q.x,yy);ctx.rotate(q.rot);ctx.beginPath();ctx.ellipse(0,0,q.size,q.size*.38,0,0,TAU);ctx.fill();ctx.restore()}
  else if(q.type==='spark'){ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.rot);const r=q.size;ctx.beginPath();ctx.moveTo(0,-r*1.6);ctx.lineTo(r*.35,-r*.35);ctx.lineTo(r*1.6,0);ctx.lineTo(r*.35,r*.35);ctx.lineTo(0,r*1.6);ctx.lineTo(-r*.35,r*.35);ctx.lineTo(-r*1.6,0);ctx.lineTo(-r*.35,-r*.35);ctx.closePath();ctx.fill();ctx.restore()}
  else{ctx.beginPath();ctx.arc(q.x,q.y,q.size,0,TAU);ctx.fill()}}
 ctx.globalAlpha=1;
 if(p.fire){ctx.globalCompositeOperation='lighter';
  for(const f of fireflies){const x=((f.x-worldX*.42-time*6*f.sp)%500+500)%500-40,y=f.y+Math.sin(time*f.sp+f.ph)*14,tw=Math.max(0,Math.sin(time*2.2*f.sp+f.ph*3));
   ctx.globalAlpha=p.fire*tw*.9;ctx.drawImage(glowDot,x-7,y-7,14,14)}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1}
 if(p.dust){ctx.fillStyle='#fff0d0';for(const m of motes){const x=((m.x-worldX*.7-time*40)%500+500)%500-40,y=m.y+Math.sin(time+m.ph)*8;ctx.globalAlpha=.5;ctx.fillRect(x,y,m.r,m.r)}ctx.globalAlpha=1}
 ctx.setTransform(1,0,0,1,0,0);
}
function render(dt){
 if(fadeFrom>=0&&fadeT>=1)fadeFrom=-1;
 if(pendScene>=0&&sets[pendScene]&&sets[pendScene].ready){const i=pendScene;pendScene=-1;setScene(i)}
 const ox=shake>0?(Math.random()-.5)*shake*22*S:0,oy=shake>0?(Math.random()-.5)*shake*22*S:0;
 const T=sets[curSet];
 if(fadeFrom>=0&&sets[fadeFrom]){drawWorld(sets[fadeFrom],1,ox,oy);drawWorld(T,sstep(0,1,fadeT),ox,oy)}else drawWorld(T,1,ox,oy);
 drawPlayer(ox,oy);drawFx(ox,oy);
 const p=T.p;
 if(p.dust){ctx.globalAlpha=p.dust*.35;ctx.fillStyle=p.dustCol;ctx.fillRect(0,0,cw,ch);ctx.globalAlpha=1}
 /* background life that needs no physics */
 flock.t-=dt;if(flock.x>-60)flock.x-=dt*(18+speed*.06);else if(flock.t<0){flock.x=VW+40;flock.y=150+Math.random()*120;flock.t=14+Math.random()*12}
 shootNext-=dt;if(shoot.t>0){shoot.t-=dt*1.3;shoot.x+=shoot.vx*dt;shoot.y+=shoot.vy*dt}
 else if(p.shoot&&shootNext<0){shootNext=(2+Math.random()*4)/p.shoot;shoot={t:1,x:VW*(.3+Math.random()*.8),y:20+Math.random()*120,vx:-260-Math.random()*120,vy:110+Math.random()*60}}
 const fo=flash>0?(flash*.75).toFixed(2):'0';if(fo!==lastFlash){$('flash').style.opacity=fo;lastFlash=fo}
}
let stars=null,lastFlash='';

/* ================= sizing ================= */
let rebuildT=0;
function fit(){
 const r=stage.getBoundingClientRect();if(r.width<2||r.height<2)return;
 const w=Math.round(r.width*DPR),h=Math.round(r.height*DPR);
 if(w===cw&&h===ch)return;
 cw=cvs.width=w;ch=cvs.height=h;S=ch/H;VW=cw/S;
 if(!stars||Math.abs(stars.s-S)/S>.02){stars=buildStars();stars.s=S}
 clearTimeout(rebuildT);
 if(!sets[curSet])ensureSet(curSet,true);
 else rebuildT=setTimeout(()=>{if(Math.abs(sets[curSet].s-S)/S>.02){ensureSet(curSet,true);queueAll()}},250);
}

/* ================= loop ================= */
const STEP=1/120;let last=performance.now(),acc=0;
function frame(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(!paused){acc+=dt;while(acc>=STEP){update(STEP);acc-=STEP}}
 render(paused?0:dt);
 runJobs();
 requestAnimationFrame(frame);
}

/* ================= UI ================= */
const ui={menu:$('menu'),over:$('over'),paused:$('paused'),pauseBtn:$('pauseBtn'),mute:$('mute')};
function show(id){for(const k of['menu','over','paused'])ui[k].hidden=k!==id;if(id==='menu'||id==='over'){$('hud').hidden=id==='menu';$('ready').hidden=true}}
function setPlayUI(on){ui.pauseBtn.hidden=!on}
function setPause(p){
 if(p&&state!=='play')return;
 paused=p;ui.paused.hidden=!p;ui.pauseBtn.hidden=p||state!=='play';
 if(!p)last=performance.now();
}
function setMute(m){
 muted=m;store.set('muted',m);ui.mute.setAttribute('aria-pressed',String(m));ui.mute.setAttribute('aria-label',m?'Unmute sound':'Mute sound');
 $('waves').style.display=m?'none':'';$('cross').style.display=m?'':'none';
}
function renderSkins(){
 $('skins').innerHTML=SKINS.map(s=>`<button class="skin" data-id="${s.id}" aria-pressed="${s.id===skinId}" ${s.need>best?'disabled':''} aria-label="${s.name}${s.need>best?', unlocks at best '+s.need:''}"><img alt="" src="${portraits[s.id]||''}"><span>${s.need>best?'Best '+s.need:s.name}</span></button>`).join('');
 $('mBest').textContent=best;
}
function renderLadder(){
 const cur=state==='menu'?-1:stageIdx;
 $('ladder').innerHTML=STAGES.map((s,i)=>`<li class="${i===cur?'now':i<=bestStage?'seen':''}"><b>${s.at}</b><span>${s.name}<small>${s.note}</small></span></li>`).join('');
}
function blurEl(){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur()}
$('skins').addEventListener('click',e=>{const b=e.target.closest('.skin');if(!b||b.disabled)return;skinId=b.dataset.id;store.set('skin',skinId);renderSkins();jobs.unshift({i:-1,gen:(function*(){for(const st of STAGES){birdFrames(skin(),st.p.bird);yield}})()})});
$('play').addEventListener('click',()=>{au();toReady();blurEl()});
$('again').addEventListener('click',()=>{au();toReady();blurEl()});
$('home').addEventListener('click',()=>{reset();state='menu';show('menu');renderLadder();blurEl()});
$('resume').addEventListener('click',()=>{setPause(false);blurEl()});
ui.pauseBtn.addEventListener('click',()=>{setPause(true);blurEl()});
ui.mute.addEventListener('click',()=>{setMute(!muted);blurEl()});
stage.addEventListener('pointerdown',e=>{
 if(e.button>0||e.target.closest('button'))return;
 if(state==='over'||(state==='menu'&&e.target.closest('.panel')&&e.target!==ui.menu))return;
 e.preventDefault();action();
});
window.addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW'){e.preventDefault();action()}
 else if(e.code==='KeyP'||e.code==='Escape'){if(state==='play')setPause(!paused)}
 else if(e.code==='Enter'&&state==='over'&&time-overAt>.6){e.preventDefault();toReady()}
 else if(e.code==='KeyM')setMute(!muted);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')setPause(true)});
window.addEventListener('blur',()=>{if(state==='play')setPause(true)});
stage.addEventListener('contextmenu',e=>e.preventDefault());
new ResizeObserver(fit).observe(stage);

window.__kono={dbg,
 look:(i,now)=>{stageIdx=clamp(i|0,0,STAGES.length-1);dbg.force=stageIdx;setScene(stageIdx,!!now)},
 quality:()=>0,setQ(){},feat:()=>({}),
 snap:()=>({state,score,stageIdx,bird:{y:bird.y,vy:bird.vy},towers:towers.map(t=>({x:t.x,y:t.y,gap:t.gap}))})};

/* ================= start ================= */
fit();ensureSet(0,true);queueAll();
makePortraits();
setMute(muted);renderSkins();renderLadder();updateProg();show('menu');
requestAnimationFrame(t=>{last=t;$('load').style.opacity=0;setTimeout(()=>$('load').remove(),700);requestAnimationFrame(frame)});

if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
 try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}
}
}
})();
