(()=>{
'use strict';
const $=id=>document.getElementById(id);
if(!window.THREE){$('load').textContent='Could not load the 3D engine. Please reload.';return}
requestAnimationFrame(()=>setTimeout(()=>{try{main()}catch(e){console.error(e);$('load').textContent='Something went wrong while loading. Please reload.'}},30));

function main(){
const T=THREE;

/* ================= constants ================= */
const W=420,H=740,GY=650,TW=74,CAP=22,BX=120,U=.01;
const G=1750,FLAP=-520,MAXF=820;
const X=x=>(x-BX)*U, Y=y=>(GY-y)*U;
const PX=40,K=Math.PI*2/PX,WL=-.22;

/* Stage looks. Colours are art-directed per time of day. Numbers: light strengths, sun/moon elevation and
   azimuth (degrees, azimuth measured from straight ahead towards the right), sun disc brightness, stars, moon,
   haze, wind, exposure, saturation, bloom, night glow, cloud cover, light shafts, cloud shadow strength. */
const STAGES=[
 {at:0,  name:'Dawn',      note:'Gentle start',        speed:150,gap:194,space:244,amp:0, mv:0,
  pal:{top:'#2c68bd',hor:'#f4b98c',fog:'#e2ac86',fogSun:'#ffd29a',sun:'#ffc48c',hemiS:'#a2bfe6',hemiG:'#96684a',cloudLit:'#ffd8b8',cloudDark:'#7a7090',glow:'#ffdca4',hi:'#fff0d8',lo:'#56689a',
   sunI:3.8,hemiI:.7,fillI:.5,sunE:7,sunA:21,disc:24,stars:0,moon:0,haze:.24,wind:.55,exp:.98,sat:1.1,bloom:.42,night:0,cov:.5,rays:.6,csh:.28}},
 {at:10, name:'Noon',      note:'Faster, tighter',     speed:168,gap:184,space:234,amp:0, mv:0,
  pal:{top:'#1b5cc2',hor:'#a6d0f4',fog:'#bcd6ea',fogSun:'#eef4f4',sun:'#fff0da',hemiS:'#c4dcfa',hemiG:'#b08a5c',cloudLit:'#ffffff',cloudDark:'#93a2ba',glow:'#fff6e0',hi:'#fffaf0',lo:'#687898',
   sunI:4.2,hemiI:.95,fillI:.45,sunE:50,sunA:38,disc:30,stars:0,moon:0,haze:.12,wind:.7,exp:.95,sat:1.12,bloom:.3,night:0,cov:.42,rays:.2,csh:.45}},
 {at:20, name:'Harmattan', note:'Towers start to move',speed:182,gap:176,space:228,amp:30,mv:.45,
  pal:{top:'#a67e52',hor:'#d8b07e',fog:'#cfa26e',fogSun:'#f2d2a0',sun:'#ffd8a8',hemiS:'#e6c698',hemiG:'#9c6c3c',cloudLit:'#e6c698',cloudDark:'#b08e60',glow:'#fff0d8',hi:'#fff0d8',lo:'#86684e',
   sunI:2.4,hemiI:1.05,fillI:.6,sunE:14,sunA:15,disc:5,stars:0,moon:0,haze:1,wind:1.5,exp:.92,sat:1,bloom:.35,night:0,cov:.14,rays:.45,csh:.1}},
 {at:35, name:'Dusk',      note:'More movement',       speed:196,gap:168,space:220,amp:42,mv:.55,
  pal:{top:'#221a58',hor:'#ff7a44',fog:'#c05e5a',fogSun:'#ffa252',sun:'#ff8642',hemiS:'#7c68b8',hemiG:'#7c4238',cloudLit:'#ff9c6c',cloudDark:'#553868',glow:'#ffb262',hi:'#ffd4a4',lo:'#483a78',
   sunI:3.4,hemiI:.62,fillI:.5,sunE:4,sunA:15,disc:22,stars:.25,moon:0,haze:.3,wind:.85,exp:1.02,sat:1.06,bloom:.6,night:.45,cov:.55,rays:1.2,csh:.2}},
 {at:50, name:'Night',     note:'Dark and quick',      speed:210,gap:162,space:214,amp:50,mv:.65,
  pal:{top:'#030820',hor:'#15255a',fog:'#121d46',fogSun:'#2c3c7c',sun:'#a2b6ff',hemiS:'#4c62b0',hemiG:'#141a36',cloudLit:'#5c6ca4',cloudDark:'#0e1430',glow:'#dfe8ff',hi:'#d8e2ff',lo:'#1a2050',
   sunI:1.5,hemiI:.55,fillI:.55,sunE:12,sunA:6,disc:0,stars:1,moon:1,haze:.16,wind:.45,exp:1.15,sat:.72,bloom:.8,night:1,cov:.3,rays:.4,csh:.15}},
 {at:75, name:'Starfall',  note:'Narrow, restless',    speed:224,gap:156,space:208,amp:58,mv:.75,
  pal:{top:'#02031a',hor:'#17174f',fog:'#11133e',fogSun:'#2b2a70',sun:'#b2a4ff',hemiS:'#5c4ec0',hemiG:'#120e2c',cloudLit:'#4c4a92',cloudDark:'#0b0a26',glow:'#efe6ff',hi:'#e6dcff',lo:'#1a1046',
   sunI:1.4,hemiI:.5,fillI:.55,sunE:10,sunA:19,disc:0,stars:1,moon:1,haze:.12,wind:.6,exp:1.2,sat:.78,bloom:.9,night:1,cov:.12,rays:.35,csh:.1}},
 {at:100,name:'Legend',    note:'Only the best',       speed:240,gap:150,space:202,amp:66,mv:.85,
  pal:{top:'#1a0a36',hor:'#ff643a',fog:'#80446a',fogSun:'#ff8c52',sun:'#ff8a50',hemiS:'#8662a6',hemiG:'#482030',cloudLit:'#ffa272',cloudDark:'#48295a',glow:'#ffb67a',hi:'#ffd0a0',lo:'#38205a',
   sunI:3.0,hemiI:.7,fillI:.5,sunE:5,sunA:11,disc:22,stars:.5,moon:0,haze:.32,wind:1.1,exp:.98,sat:1.0,bloom:.65,night:.6,cov:.62,rays:1.3,csh:.2}}
];

/* Birds, painted after the field marks of each species (breeding male). */
const SKINS=[
 {id:'weaver',name:'Weaver',need:0,
  belly:'#f7c916',back:'#c6a51c',spots:'#15110b',bib:'#141110',bibLen:.2,band:'#8c3f14',
  head:'#141110',crown:'#141110',mask:'hood',face:'#141110',nape:'#8f4216',throat:'#141110',
  wing:'#1b160f',edge:'#f0d040',covert:'#1b160f',covertEdge:'#ecc92c',tail:'#5f5a22',tailEdge:'#c9b53a',
  bill:'#161412',billL:.6,billR:.2,curve:.05,eye:'#d6321a',ring:null,legs:'#b98a78'},
 {id:'beeeater',name:'Bee-eater',need:15,
  belly:'#d98a3c',back:'#48a038',spots:null,bib:'#f2d32c',bibLen:.14,band:'#111a14',
  head:'#52aa3a',crown:'#60b43c',mask:'stripe',face:'#0e1410',nape:null,throat:'#f2d32c',
  wing:'#3c9434',edge:'#7ec85c',covert:'#3f9a36',covertEdge:'#62b64a',tail:'#3a9638',tailEdge:'#181a14',
  bill:'#141414',billL:.95,billR:.1,curve:.2,eye:'#c41c18',ring:null,legs:'#3a3a3a'},
 {id:'roller',name:'Roller',need:30,
  belly:'#5cbee2',back:'#9a683a',spots:null,bib:'#7acfec',bibLen:.18,band:null,
  head:'#60c0e4',crown:'#6ac8ea',mask:'line',face:'#1c2a3a',nape:null,throat:'#8ad6f0',
  wing:'#2244b0',edge:'#4fcff0',covert:'#38aede',covertEdge:'#6ad8f4',tail:'#2d6ac6',tailEdge:'#5acff0',streamers:1,
  bill:'#1a1a1c',billL:.72,billR:.16,curve:.1,eye:'#3a2214',ring:null,legs:'#5a4a3a'},
 {id:'finch',name:'Firefinch',need:50,
  belly:'#c92d28',back:'#885842',spots:'#fff4f0',spotSide:1,bib:'#d6332c',bibLen:.18,band:null,
  head:'#d2302a',crown:'#8a5a44',mask:'none',face:'#d2302a',nape:null,throat:'#d6332c',
  wing:'#6c4432',edge:'#9a6a52',covert:'#7c5040',covertEdge:'#a47860',tail:'#582822',tailEdge:'#be2e26',
  bill:'#de4238',billL:.42,billR:.17,curve:0,eye:'#1e100c',ring:'#f2d84a',legs:'#9a7a6a'},
 {id:'gold',name:'Golden',need:100,metal:1,
  belly:'#ffd24a',back:'#f0b428',spots:'#b8700a',bib:'#9a5a08',bibLen:.2,band:'#c07010',
  head:'#a86408',crown:'#a86408',mask:'hood',face:'#a86408',nape:'#d08a12',throat:'#a86408',
  wing:'#c08212',edge:'#fff0a0',covert:'#c48614',covertEdge:'#ffe890',tail:'#ce981e',tailEdge:'#fff0a0',
  bill:'#fff4cc',billL:.6,billR:.2,curve:.05,eye:'#ff4a20',ring:null,legs:'#e8c07a'}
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

let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mixRGB=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const lin=v=>Math.pow(v/255,2.2);

/* ================= renderer & quality ================= */
const stage=$('stage'),cvs=$('c');
let renderer;
try{renderer=new T.WebGLRenderer({canvas:cvs,antialias:false,powerPreference:'high-performance'})}
catch(e){$('load').textContent='Your browser cannot run 3D graphics (WebGL is off).';return}
const isGL2=renderer.capabilities.isWebGL2;
const canHDR=isGL2&&(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'));
const HDRT=canHDR?T.HalfFloatType:T.UnsignedByteType;
renderer.outputColorSpace=T.SRGBColorSpace;
const mobile=Math.min(screen.width,screen.height)<700||/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&Math.min(screen.width,screen.height)<1100);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=mobile?T.PCFShadowMap:T.PCFSoftShadowMap;
const DPR=window.devicePixelRatio||1;
/* Quality tiers. 3: everything (computers). 2: computers that struggle, strong phones. 1: phones. 0: older phones.
   gfx is the player's choice: auto (measured), fast (always 0) or best (highest for the device, never lowered). */
const QMAX=mobile?2:3;
let gfx=store.get('gfx','auto');if(gfx!=='fast'&&gfx!=='best')gfx='auto';
let Q=gfx==='fast'?0:gfx==='best'?QMAX:clamp(store.get('qa',mobile?1:3)|0,-1,QMAX);
if(gfx==='auto'&&store.get('qa',null)!=null&&Q<QMAX&&Q+1<(store.get('qfail',9)|0))Q++;
const TS=mobile?256:512;
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(38,1,.3,1500);

for(const s of STAGES)for(const k in s.pal)if(typeof s.pal[k]==='string')s.pal[k]=new T.Color(s.pal[k]);
const pal={};for(const k in STAGES[0].pal){const v=STAGES[0].pal[k];pal[k]=v.isColor?v.clone():v}

/* ================= noise & procedural textures ================= */
const maxAniso=renderer.capabilities.getMaxAnisotropy();
function canvasTex(w,h,draw,{srgb=true,repeat=true}={}){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h,c);const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=maxAniso;return t}
function pixData(g,w,h,fn){const id=g.createImageData(w,h),d=id.data;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const c=fn(x/w,y/h,x,y),i=(y*w+x)*4;d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=c[3]==null?255:c[3]}g.putImageData(id,0,0)}
function pixTex(w,h,fn,opt){return canvasTex(w,h,g=>pixData(g,w,h,fn),opt)}
function makeNoise(n){const v=new Float32Array(n*n);for(let i=0;i<v.length;i++)v[i]=rnd();return(x,y)=>{x=((x%n)+n)%n;y=((y%n)+n)%n;const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,x1=(xi+1)%n,y1=(yi+1)%n;
 const a=v[yi*n+xi],b=v[yi*n+x1],c=v[y1*n+xi],d=v[y1*n+x1],u=xf*xf*(3-2*xf),w=yf*yf*(3-2*yf);return a+(b-a)*u+(c-a)*w+(a-b-c+d)*u*w}}
const N4=makeNoise(4),N8=makeNoise(8),N16=makeNoise(16),N32=makeNoise(32),N64=makeNoise(64),N128=makeNoise(128);
const fbm=(x,y)=>N8(x*8,y*8)*.5+N16(x*16,y*16)*.25+N32(x*32,y*32)*.15+N64(x*64,y*64)*.1;
function makeWorley(n){const px=new Float32Array(n*n),py=new Float32Array(n*n);for(let i=0;i<n*n;i++){px[i]=rnd();py[i]=rnd()}
 const o=[0,0];
 return(x,y)=>{x*=n;y*=n;const xi=Math.floor(x),yi=Math.floor(y);let f1=9,f2=9;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=xi+i,cy=yi+j,k=(((cy%n)+n)%n)*n+(((cx%n)+n)%n),dx=cx+px[k]-x,dy=cy+py[k]-y,d=dx*dx+dy*dy;if(d<f1){f2=f1;f1=d}else if(d<f2)f2=d}
  o[0]=Math.sqrt(f1);o[1]=Math.sqrt(f2);return o}}
function normalFrom(hfn,w,h,str){const hs=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)hs[y*w+x]=hfn(x/w,y/h);
 return pixTex(w,h,(u,v,x,y)=>{const l=hs[y*w+(x-1+w)%w],r=hs[y*w+(x+1)%w],t=hs[((y-1+h)%h)*w+x],b=hs[((y+1)%h)*w+x];
  let nx=(l-r)*str,ny=(b-t)*str;const L=Math.hypot(nx,ny,1);return[(nx/L*.5+.5)*255,(ny/L*.5+.5)*255,(1/L*.5+.5)*255]},{srgb:false})}

/* cloud / general purpose noise: R soft billows, G finer detail, B slow variation */
const cloudTex=(()=>{const n=256,d=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n,i=(y*n+x)*4;
  const a=N4(u*4,v*4)*.5+N8(u*8+3,v*8)*.27+N16(u*16,v*16+5)*.15+N32(u*32,v*32)*.08;
  const b=N16(u*16+7,v*16+2)*.5+N32(u*32+1,v*32+9)*.3+N64(u*64,v*64)*.2;
  d[i]=clamp((a-.46)*1.9+.5,0,1)*255;d[i+1]=clamp((b-.5)*1.7+.5,0,1)*255;d[i+2]=N8(u*8+5,v*8+1)*255;d[i+3]=255}
 const t=new T.DataTexture(d,n,n,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t})();

/* sand: wind ripples, grains */
const sandH=(u,v)=>{const w=N8(u*8,v*8)*1.5+N16(u*16+3,v*16)*.5;const r=Math.sin((v*13+w)*6.2832)*.5+.5;return Math.pow(r,1.5)*.65*sstep(.35,.7,N4(u*4+1,v*4+2))+N64(u*64,v*64)*.2+N128(u*128,v*128)*.15};
const sandTex=pixTex(TS,TS,(u,v)=>{const h=sandH(u,v),g=N128(u*128+9,v*128);let c=mixRGB([212,174,124],[240,210,162],h);
 if(g>.86)c=mixRGB(c,[120,86,58],(g-.86)*4);if(g<.1)c=mixRGB(c,[255,240,210],(.1-g)*4);return c});
const sandN=normalFrom(sandH,TS,TS,TS/512*2.2);
/* laterite: packed red earth with gravel and fine cracks */
const WA=makeWorley(22),WB=makeWorley(7);
const earthP=(u,v)=>{const a=WA(u,v);const peb=1-sstep(.22,.5,a[0]);const b=WB(u+N16(u*16,v*16)*.03,v+N16(u*16+4,v*16)*.03);const crack=(1-sstep(0,.03,b[1]-b[0]))*sstep(.3,.6,N8(u*8+1,v*8+6));return[peb,crack]};
const earthH=(u,v)=>{const p=earthP(u,v);return fbm(u,v)*.35+p[0]*.3-p[1]*.4+N128(u*128,v*128)*.12};
const earthTex=pixTex(TS,TS,(u,v)=>{const p=earthP(u,v),pe=p[0],cr=p[1];let c=mixRGB([140,84,52],[190,128,86],fbm(u+.3,v));
 c=mixRGB(c,mixRGB([120,70,52],[226,160,120],N32(u*32+2,v*32)),pe*.75);c=mixRGB(c,[92,44,24],cr*.6);c=mixRGB(c,[0,0,0],(N128(u*128,v*128+3)-.5)*.14);return c});
const earthN=normalFrom(earthH,TS,TS,TS/512*3.2);
/* mud plaster for the towers: brick courses under the render, drips, cracks, a band of small niches */
const WC=makeWorley(5);
const plasterK=(u,v)=>{const b=WC(u*2+N16(u*16,v*16)*.05,v+N16(u*16+4,v*16)*.05);return (1-sstep(0,.016,b[1]-b[0]))*sstep(.35,.6,N4(u*4+2,v*4))};
const niche=(u,v)=>{const fu=(u*12)%1,fv=(v-.46)/.07;if(fv<0||fv>1)return 0;return Math.abs(fu-.5)<(1-fv)*.3?1:0};
const plasterH=(u,v)=>{const course=Math.pow(Math.abs(Math.sin(v*Math.PI*16)),.25);return fbm(u,v)*.5+N32(u*32+N8(u*8,v*8)*3,v*6)*.25+course*.22-plasterK(u,v)*.35-niche(u,v)*.9};
const plasterTex=pixTex(TS,TS,(u,v)=>{const n=fbm(u,v),st=N64(u*64,v*3)*.6+N16(u*16+3,v*2)*.4;let c=mixRGB([176,104,64],[230,160,108],n);
 c=mixRGB(c,[122,66,38],sstep(.55,.85,st)*.5);c=mixRGB(c,[244,196,150],sstep(.6,.9,N32(u*32+5,v*32))*.3);
 c=mixRGB(c,[88,46,26],plasterK(u,v)*.6);c=mixRGB(c,[46,22,12],niche(u,v)*.92);
 c=mixRGB(c,[0,0,0],(1-Math.pow(Math.abs(Math.sin(v*Math.PI*16)),.25))*.22);return c});
const plasterN=normalFrom(plasterH,TS,TS,TS/512*3.4);
/* bark */
const barkH=(u,v)=>{const w=N8(u*8,v*8)*.6;const r=Math.abs(Math.sin((u*9+w+N16(u*16,v*4)*.4)*Math.PI));return Math.pow(r,.5)*.7+N64(u*64,v*16)*.3};
const barkTex=pixTex(256,256,(u,v)=>mixRGB([64,50,42],[178,156,140],barkH(u,v)*.8+N32(u*32,v*32)*.2));
const barkN=normalFrom(barkH,256,256,3.5);
/* thatch */
const strawH=(u,v)=>N128(u*128,v*5)*.6+N64(u*64+3,v*3)*.3+(1-sstep(.0,.25,(v*5)%1))*.5;
const strawTex=pixTex(256,256,(u,v)=>{const s=strawH(u,v);return mixRGB([112,82,40],[232,200,128],clamp(s*.9,0,1))});
const strawN=normalFrom(strawH,256,256,3);
/* painted hut walls, after the Kassena houses of Tiebele: ochre render with bands of black and white geometry */
const hutTex=canvasTex(512,256,(g,w,h)=>{
 pixData(g,w,h,(u,v)=>{const n=fbm(u,v*.5);let c=mixRGB([186,110,66],[228,160,106],n);c=mixRGB(c,[110,62,36],sstep(.7,1,v)*.55+sstep(.55,.85,N64(u*64,v*4))*.25);return c});
 const band=(y0,y1,n,draw)=>{const cw=w/n;for(let i=0;i<n;i++)draw(i*cw,y0,cw,y1-y0,i)};
 g.fillStyle='#231a14';g.fillRect(0,54,w,5);g.fillRect(0,112,w,5);g.fillRect(0,150,w,4);
 band(59,112,16,(x,y,cw,ch,i)=>{g.fillStyle=i%2?'#efe6d6':'#231a14';g.beginPath();g.moveTo(x,y+ch);g.lineTo(x+cw/2,y);g.lineTo(x+cw,y+ch);g.fill();g.fillStyle=i%2?'#231a14':'#efe6d6';g.beginPath();g.moveTo(x,y);g.lineTo(x+cw/2,y+ch);g.lineTo(x-cw/2,y+ch*0);g.fill()});
 band(117,150,32,(x,y,cw,ch,i)=>{g.fillStyle=i%2?'#7a2e16':'#efe6d6';g.beginPath();g.moveTo(x+cw/2,y+2);g.lineTo(x+cw-1,y+ch/2);g.lineTo(x+cw/2,y+ch-2);g.lineTo(x+1,y+ch/2);g.fill()});
 g.globalAlpha=.28;pixNoise(g,w,h);g.globalAlpha=1});
function pixNoise(g,w,h){for(let i=0;i<2600;i++){g.fillStyle=rnd()<.5?'#000':'#c9a078';g.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}}
const strataTex=pixTex(128,256,(u,v)=>{const b=Math.sin(v*60+N16(u*16,v*4)*4)*.5+.5,n=fbm(u,v);return mixRGB(mixRGB([150,72,40],[214,132,78],n),[236,170,110],b*.35)});
/* water ripples */
const waterH=(u,v)=>N16(u*16,v*16)*.5+N32(u*32+N8(u*8,v*8)*2,v*32)*.32+N64(u*64,v*64)*.18;
const waterN=normalFrom(waterH,256,256,2.4);

/* foliage cards */
function leafShape(g,len,wid,col,rib){g.fillStyle=col;g.beginPath();g.moveTo(-len/2,0);g.quadraticCurveTo(-len*.1,-wid,len/2,0);g.quadraticCurveTo(-len*.1,wid,-len/2,0);g.fill();g.strokeStyle=rib;g.lineWidth=1;g.beginPath();g.moveTo(-len/2,0);g.lineTo(len/2,0);g.stroke()}
const hsl=(h,s,l)=>`hsl(${h|0},${s|0}%,${l|0}%)`;
const leafTex=canvasTex(512,512,(g,w)=>{g.clearRect(0,0,w,w);
 for(let i=0;i<9;i++){const a=rnd()*6.283;g.strokeStyle='#4a3a2a';g.lineWidth=3;g.beginPath();g.moveTo(256,256);g.lineTo(256+Math.cos(a)*200,256+Math.sin(a)*200);g.stroke()}
 for(let i=0;i<210;i++){const a=rnd()*6.283,r=Math.pow(rnd(),.6)*205,x=256+Math.cos(a)*r,y=256+Math.sin(a)*r,s=34+rnd()*30,l=20+rnd()*22+(i/210)*8;
  g.save();g.translate(x,y);g.rotate(a+(rnd()-.5)*1.6);leafShape(g,s,s*.3,hsl(78+rnd()*34,42+rnd()*22,l),hsl(80,40,l+14));g.restore()}},{repeat:false});
const acaciaTex=canvasTex(512,512,(g,w)=>{g.clearRect(0,0,w,w);
 for(let i=0;i<7;i++){const a=rnd()*6.283;g.strokeStyle='#4a3c28';g.lineWidth=2.5;g.beginPath();g.moveTo(256,256);g.lineTo(256+Math.cos(a)*190,256+Math.sin(a)*190);g.stroke()}
 for(let i=0;i<190;i++){const aa=rnd()*6.283,rr=Math.pow(rnd(),.55)*200,x0=256+Math.cos(aa)*rr,y0=256+Math.sin(aa)*rr,a=rnd()*6.283,len=34+rnd()*44,l=22+rnd()*18+(i/190)*8;
  g.save();g.translate(x0,y0);g.rotate(a);g.strokeStyle='#54482c';g.lineWidth=1.2;g.beginPath();g.moveTo(-len/2,0);g.lineTo(len/2,0);g.stroke();
  g.fillStyle=hsl(72+rnd()*26,36+rnd()*16,l);for(let k=-len/2;k<len/2;k+=4.5){g.fillRect(k,-8,3,7);g.fillRect(k,1,3,7)}g.restore()}},{repeat:false});
const palmTex=canvasTex(512,512,(g,w)=>{g.clearRect(0,0,w,w);g.translate(256,500);
 for(let i=0;i<46;i++){const a=-Math.PI*.96+i/45*Math.PI*.92,L=330+rnd()*110+Math.sin(i/45*Math.PI)*60,l=22+rnd()*18;
  g.fillStyle=hsl(80+rnd()*26,30+rnd()*18,l);g.beginPath();g.moveTo(Math.cos(a-.035)*60,Math.sin(a-.035)*60);g.lineTo(Math.cos(a)*L,Math.sin(a)*L);g.lineTo(Math.cos(a+.035)*60,Math.sin(a+.035)*60);g.fill()}
 g.fillStyle='#55602a';g.beginPath();g.arc(0,0,74,Math.PI,0);g.fill();g.fillStyle='#6a5a34';g.fillRect(-7,-20,14,40)},{repeat:false});
const blobTex=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(0,0,0,.62)');r.addColorStop(.55,'rgba(0,0,0,.3)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,w,w)},{repeat:false});
const treeSilTex=canvasTex(256,256,(g,w)=>{g.clearRect(0,0,w,w);g.fillStyle='#fff';g.fillRect(122,150,12,106);for(let i=0;i<34;i++){const a=rnd()*6.283,r=rnd()*70;g.beginPath();g.ellipse(128+Math.cos(a)*r*1.3,110+Math.sin(a)*r*.5,22+rnd()*16,14+rnd()*10,0,0,7);g.fill()}},{repeat:false});

/* ================= geometry helpers ================= */
const V3=(x,y,z)=>new T.Vector3(x,y,z);
const mx=(x,y,z,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new T.Matrix4().compose(V3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),V3(sx,sy,sz));
const mq=(p,q,s)=>new T.Matrix4().compose(p,q,s||V3(1,1,1));
/* merge parts [geometry, matrix, colour, uvScale, centre]. With a centre, normals are blended towards "outward from the centre"
   so that a cluster of flat cards shades like a rounded volume. */
function merge(parts){
 const pos=[],nor=[],uv=[],col=[];
 for(const[g0,m,c,us,cen]of parts){
  const g=(g0.index?g0.toNonIndexed():g0.clone());if(m)g.applyMatrix4(m);
  const p=g.attributes.position.array,n=g.attributes.normal.array,u=g.attributes.uv&&g.attributes.uv.array,cc=c&&c.isColor?c:new T.Color(c),cnt=p.length/3;
  const vc=g.attributes.color&&g.attributes.color.array;
  for(let i=0;i<cnt;i++){pos.push(p[i*3],p[i*3+1],p[i*3+2]);
   if(cen){let ox=p[i*3]-cen.x,oy=p[i*3+1]-cen.y,oz=p[i*3+2]-cen.z;const L=Math.hypot(ox,oy,oz)||1;nor.push(ox/L,oy/L+.25,oz/L)}else nor.push(n[i*3],n[i*3+1],n[i*3+2]);
   uv.push(u?u[i*2]*(us?us[0]:1):0,u?u[i*2+1]*(us?us[1]:1):0);
   if(vc)col.push(vc[i*3]*cc.r,vc[i*3+1]*cc.g,vc[i*3+2]*cc.b);else col.push(cc.r,cc.g,cc.b)}
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
 return g;
}
/* shade a whole tree crown: darker inside and underneath, normals pushed outward */
function shadeCrown(g){g.computeBoundingBox();const b=g.boundingBox,C=b.getCenter(V3(0,0,0)),R=b.getSize(V3(0,0,0)).length()*.5||1;
 const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
 for(let i=0;i<p.count;i++){const ox=(p.getX(i)-C.x)/R,oy=(p.getY(i)-C.y)/R,oz=(p.getZ(i)-C.z)/R,d=Math.hypot(ox,oy,oz);
  let nx=n.getX(i)*.5+ox,ny=n.getY(i)*.5+oy+.2,nz=n.getZ(i)*.5+oz;const L=Math.hypot(nx,ny,nz)||1;n.setXYZ(i,nx/L,ny/L,nz/L);
  const k=lerp(.42,1.1,sstep(.15,.85,d))*lerp(.72,1,sstep(-.7,.5,oy));c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k)}
 return g}
const Box=(w,h,d)=>new T.BoxGeometry(w,h,d), Cyl=(a,b,h,s,hs=1,open=false)=>new T.CylinderGeometry(a,b,h,s,hs,open), Cone=(r,h,s,hs=1)=>new T.ConeGeometry(r,h,s,hs);
const Sph=(r,w=16,h=12)=>new T.SphereGeometry(r,w,h), Ico=(r,d=0)=>new T.IcosahedronGeometry(r,d);
const Plane=(w,h,a=1,b=1)=>new T.PlaneGeometry(w,h,a,b);
function lathe(profile,seg=16,jit=0){const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),seg);if(jit){const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),f=1+(N16(a*2.546+8,y*1.3)-.5)*jit;p.setX(i,x*f);p.setZ(i,z*f)}g.computeVertexNormals()}return g}
function tube(a,b,r0,r1,seg=7,us){const d=b.clone().sub(a),L=d.length(),g=Cyl(r1,r0,L,seg,1,true);g.translate(0,L/2,0);return[g,mq(a,new T.Quaternion().setFromUnitVectors(V3(0,1,0),d.normalize())),'#ffffff',us||[1,L*.7]]}
function rockGeo(r,det=2,j=.5){const g=Ico(r,det),p=g.attributes.position,o=rnd()*9;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+(N8(x*2/r+o,y*2/r+z*1.3/r)-.5)*j;p.setXYZ(i,x*f,y*f*.7,z*f)}g.computeVertexNormals();return g}

/* ================= terrain shape (kept in step with the shader copy below) ================= */
const riverC=x=>-13.2+1.5*Math.sin(x*K)+.7*Math.sin(x*K*2+1.3), riverW=x=>2.5+.5*Math.sin(x*K*3+.5);
function th(x,z){
 const d=Math.max(0,-z-7),m=sstep(0,26,d);
 let h=(Math.sin(x*K*2+z*.13)+Math.sin(x*K*5-z*.27+1)*.35+Math.sin(x*K+z*.05+2)*2+3.4)*(1+d*.01)*m;
 h+=(Math.sin(x*K*6+z*.7)*.06+Math.sin(x*K*3-z*.4)*.09)*sstep(1.5,7,Math.abs(z));
 const rw=riverW(x),bank=1-sstep(rw,rw+2.6,Math.abs(z-riverC(x)));
 return h+(-.6-h)*bank;
}
const TERR=`float ss(float a,float b,float v){float t=clamp((v-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float terrH(float x,float z){float K=${K.toFixed(8)};float d=max(0.,-z-7.),m=ss(0.,26.,d);
 float h=(sin(x*K*2.+z*.13)+sin(x*K*5.-z*.27+1.)*.35+sin(x*K+z*.05+2.)*2.+3.4)*(1.+d*.01)*m;
 h+=(sin(x*K*6.+z*.7)*.06+sin(x*K*3.-z*.4)*.09)*ss(1.5,7.,abs(z));
 float rc=-13.2+1.5*sin(x*K)+.7*sin(x*K*2.+1.3),rw=2.5+.5*sin(x*K*3.+.5);
 return mix(h,-.6,1.-ss(rw,rw+2.6,abs(z-rc)));}`;

/* ================= shared shader hooks: wind, aerial haze, cloud shadows ================= */
const GU={uTime:{value:0},uWind:{value:.6},uScroll:{value:0},uSunDir:{value:V3(0,1,0)},uSunCol:{value:new T.Color()},
 uFogCol:{value:new T.Color()},uFogSun:{value:new T.Color()},uFogP:{value:new T.Vector4(.01,.1,0,8)},
 uCloudT:{value:cloudTex},uCloudP:{value:new T.Vector4(0,0,.5,.3)}};
const FX_FP=`varying vec3 vW;uniform vec3 uSunDir,uSunCol,uFogCol,uFogSun;uniform vec4 uFogP,uCloudP;uniform sampler2D uCloudT;uniform float uTime;
float cloudSh(vec3 w){float n=texture2D(uCloudT,(w.xz+w.y*uSunDir.xz/max(uSunDir.y,.25))*.011+uCloudP.xy).r;float t=mix(.72,.36,uCloudP.z);return 1.-uCloudP.w*smoothstep(t,t+.22,n);}
`;
const FX_FOG=`{vec3 fv=vW-cameraPosition;float fd=length(fv);fv/=fd;
 float fh=exp(-max(.5*(vW.y+cameraPosition.y)-uFogP.z,0.)*uFogP.y);
 float ff=1.-exp(-fd*uFogP.x*fh);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uFogCol,uFogSun,pow(max(dot(fv,uSunDir),0.),uFogP.w)),ff);}
`;
const windCode=(bend,flut,base)=>`{
 #ifdef USE_INSTANCING
  vec3 wIP=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;mat3 wIM=mat3(instanceMatrix);
 #else
  vec3 wIP=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;mat3 wIM=mat3(1.);
 #endif
 float wG=sin(wIP.x*.21+wIP.z*.13+uTime*1.7)*.5+.5;wG=wG*wG*wG;
 float wSw=sin(uTime*2.2+wIP.x*1.9+wIP.z*1.3)*.35+wG*1.25+.25;
 float wH=max(position.y-${base.toFixed(2)},0.);
 vec3 wD=vec3(-1.,0.,.3);vec3 wLd=normalize(vec3(dot(wD,wIM[0]),0.,dot(wD,wIM[2]))+1e-5);
 float wB=wH*wH*${bend.toFixed(4)}*wSw*uWind;transformed+=wLd*wB;transformed.y-=abs(wB)*.3;
 transformed+=normal*sin(uTime*9.+dot(position,vec3(13.,9.,11.)))*${flut.toFixed(4)}*uWind*(.5+wG);}
`;
const LEAF_GLOW=`totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.)*.5;`;
function fx(mat,o={}){
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,GU,o.uniforms||{});
  let v=sh.vertexShader,f=sh.fragmentShader;
  v='varying vec3 vW;uniform float uTime,uWind,uScroll;\n'+(o.vpars||'')+v;
  if(o.normal)v=v.replace('#include <beginnormal_vertex>',o.normal);
  if(o.begin)v=v.replace('#include <begin_vertex>',o.begin);
  if(o.vert)v=v.replace('#include <begin_vertex>','#include <begin_vertex>\n'+o.vert);
  v=v.replace('#include <project_vertex>',`{vec4 gW=vec4(transformed,1.);
  #ifdef USE_INSTANCING
   gW=instanceMatrix*gW;
  #endif
  vW=(modelMatrix*gW).xyz;}
  #include <project_vertex>`);
  f=FX_FP+(o.fpars||'')+f;
  if(o.noFlip)f=f.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);');
  if(o.map)f=f.replace('#include <map_fragment>',o.map);
  if(o.nmap)f=f.replace('#include <normal_fragment_maps>',o.nmap);
  f=f.replace('#include <color_fragment>','#include <color_fragment>\n'+(o.color||'')+(o.noCloud?'':'\n diffuseColor.rgb*=cloudSh(vW);'));
  if(o.rough)f=f.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+o.rough);
  if(o.emissive)f=f.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+o.emissive);
  if(o.out)f=f.replace('#include <opaque_fragment>',o.out+'\n#include <opaque_fragment>');
  f=f.replace('#include <tonemapping_fragment>',(o.noFog?'':FX_FOG)+'#include <tonemapping_fragment>');
  sh.vertexShader=v;sh.fragmentShader=f;
 };
 mat.customProgramCacheKey=()=>'fx-'+(o.key||'plain');
 return mat;
}

/* ================= sky: gradient, sun or moon, stars, lit clouds ================= */
const skyU={top:{value:new T.Color()},hor:{value:new T.Color()},glow:{value:new T.Color()},fogc:GU.uFogCol,fogs:GU.uFogSun,
 cloudLit:{value:new T.Color()},cloudDark:{value:new T.Color()},sunDir:GU.uSunDir,tN:{value:cloudTex},uCl:{value:new T.Vector4(0,0,.5,0)},
 disc:{value:20},stars:{value:0},moon:{value:0},uT:GU.uTime};
const skyMat=new T.ShaderMaterial({uniforms:skyU,side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform vec3 top,hor,glow,fogc,fogs,cloudLit,cloudDark,sunDir;uniform sampler2D tN;uniform vec4 uCl;uniform float disc,stars,moon,uT;varying vec3 vP;
 float cl(vec2 p){return texture2D(tN,p*.15+uCl.xy).r*.68+texture2D(tN,p*.5+uCl.xy*2.7).g*.23+texture2D(tN,p*1.9+uCl.xy*5.).g*.09;}
 void main(){vec3 d=normalize(vP);float h=max(d.y,0.);float mu=max(dot(d,sunDir),0.);
  vec3 c=mix(hor,top,pow(min(h*1.25,1.),.42));
  c=mix(c,mix(fogc,fogs,pow(mu,8.)),exp(-h*7.));
  c+=glow*(pow(mu,10.)*.2+pow(mu,90.)*.5)*(1.-moon*.75);
  if(stars>0.){vec3 sp=d*230.;vec3 ip=floor(sp);vec3 fp=fract(sp)-.5;float hs=fract(sin(dot(ip,vec3(127.1,311.7,74.7)))*43758.5453);
   float st=step(.986,hs)*smoothstep(.3,.03,length(fp))*(.55+.45*sin(uT*2.5+hs*97.))*((hs-.986)*70.+.3);
   float mw=exp(-pow(dot(d,normalize(vec3(.35,.45,-.82)))*3.5,2.))*texture2D(tN,d.xz*1.5+d.y).r;
   c+=(vec3(.9,.95,1.)*st*3.+vec3(.25,.3,.5)*mw*.22)*stars*smoothstep(0.,.15,d.y);}
  float dsun=dot(d,sunDir);
  c+=glow*smoothstep(.99962,.9998,dsun)*disc*(1.-moon);
  if(moon>0.){float md=smoothstep(.99945,.99965,dsun);vec3 mr=normalize(cross(sunDir,vec3(0.,1.,0.)));vec3 mu2=cross(mr,sunDir);vec2 mp=vec2(dot(d,mr),dot(d,mu2))*30.;
   c=mix(c,vec3(1.7,1.72,1.6)*(.5+.65*texture2D(tN,mp*.5+.3).r),md*moon);}
  {vec2 p=d.xz/(h+.24)*1.5;float n=cl(p);float thr=mix(.7,.3,uCl.z);
   float dens=smoothstep(thr,thr+.2,n);float thick=smoothstep(thr+.08,thr+.36,n);
   vec2 sp2=sunDir.xz/(max(sunDir.y,0.)+.24)*1.5;vec2 L=normalize(sp2-p+1e-4);
   float sh=smoothstep(thr-.08,thr+.26,cl(p+L*.16));
   float lit=mix(1.,.2,sh)*mix(1.,.45,thick);
   vec3 cc=mix(cloudDark,cloudLit*1.2,lit)+glow*pow(mu,10.)*(1.-dens)*1.6*(1.-moon*.6);
   cc=mix(cc,mix(fogc,fogs,pow(mu,8.)),exp(-h*9.)*.8);
   c=mix(c,cc,dens*smoothstep(.0,.07,d.y)*.97);}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
const sky=new T.Mesh(new T.SphereGeometry(900,48,24),skyMat);sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
/* image-based light from the current sky */
const pmrem=new T.PMREMGenerator(renderer);
const envScene=new T.Scene();envScene.add(new T.Mesh(new T.SphereGeometry(50,32,16),skyMat));
const envGround=new T.Mesh(new T.CircleGeometry(48,24),new T.MeshBasicMaterial({color:0xc89060}));envGround.rotation.x=-Math.PI/2;envGround.position.y=-2;envScene.add(envGround);
let envRT=null,envT=0;
function updateEnv(){envGround.material.color.copy(pal.hemiG).multiplyScalar(.8);const d=skyU.disc.value;skyU.disc.value=0;const rt=pmrem.fromScene(envScene,.03);skyU.disc.value=d;if(envRT)envRT.dispose();envRT=rt;scene.environment=rt.texture}

/* ================= lights ================= */
const hemi=new T.HemisphereLight(0xffffff,0xffffff,1);scene.add(hemi);
const sunL=new T.DirectionalLight(0xffffff,3);sunL.castShadow=true;
Object.assign(sunL.shadow.camera,{left:-19,right:19,top:21,bottom:-21,near:1,far:130});
sunL.shadow.bias=-.0005;sunL.shadow.normalBias=.04;
scene.add(sunL,sunL.target);sunL.target.position.set(2,1.5,-12);
const fillL=new T.DirectionalLight(0xffffff,.5);fillL.position.set(-4,5,10);scene.add(fillL);
const birdLamp=new T.PointLight(0xffc878,0,5,2);scene.add(birdLamp);
const shoot={m:new T.Mesh(Plane(60,1.2),new T.MeshBasicMaterial({map:canvasTex(256,8,(g)=>{const r=g.createLinearGradient(0,0,256,0);r.addColorStop(0,'rgba(255,255,255,0)');r.addColorStop(1,'rgba(255,255,255,1)');g.fillStyle=r;g.fillRect(0,0,256,8)}),transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0})),t:0,next:3,v:V3(0,0,0)};
scene.add(shoot.m);

/* ================= ground & river ================= */
const world=new T.Group();scene.add(world);
const villages=[{x:9,z:-25.5},{x:29,z:-27.5}];
const perDist=(x,x0)=>Math.abs((((x-x0)%PX)+PX*1.5)%PX-PX/2);
const groundMat=fx(new T.MeshStandardMaterial({map:sandTex,normalMap:sandN,normalScale:new T.Vector2(.6,.6),vertexColors:true,roughness:.94,metalness:0,envMapIntensity:.4}),{key:'ground',
 vpars:'attribute vec2 aMix;varying vec2 vMix;\n',vert:'vMix=aMix;',fpars:'uniform sampler2D tEarth,tEarthN;varying vec2 vMix;float gM;\n',
 uniforms:{tEarth:{value:earthTex},tEarthN:{value:earthN}},
 map:`{vec3 s1=texture2D(map,vMapUv*2.6).rgb,s2=texture2D(map,vMapUv*.2+.37).rgb;vec3 e1=texture2D(tEarth,vMapUv*.9).rgb,e2=texture2D(tEarth,vMapUv*.125+.21).rgb;
  gM=smoothstep(.42,.58,vMix.x+(s2.g-.62)*.7);
  diffuseColor.rgb*=mix(s1*(.5+.8*s2),e1*(.55+1.2*e2),gM)*mix(1.,.42,vMix.y);}`,
 nmap:`{vec3 n1=texture2D(normalMap,vNormalMapUv*2.6).xyz*2.-1.;n1.xy*=.45;vec3 n2=texture2D(tEarthN,vNormalMapUv*.9).xyz*2.-1.;vec3 mapN=normalize(mix(n1,n2,gM));mapN.xy*=normalScale;normal=normalize(tbn*mapN);}`,
 rough:'roughnessFactor=mix(roughnessFactor,.2,vMix.y*.9);'});
{
 const g=new T.PlaneGeometry(200,190,mobile?200:260,mobile?160:200);g.rotateX(-Math.PI/2);g.translate(20,0,-75);
 const p=g.attributes.position,uv=g.attributes.uv,c=new Float32Array(p.count*3),am=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=th(x,z);p.setY(i,h);
  const lx=((x%PX)+PX)%PX/PX;
  let t=[1,1,1];
  t=mixRGB(t,[.82,.78,.6],sstep(.5,.75,N16(lx*16,z*.12+7))*.55);
  t=mixRGB(t,[1.12,1.08,1],sstep(.6,1,Math.sin(x*K*2+z*.13))*sstep(0,10,-z-7)*.6);
  t=mixRGB(t,[.9,.84,.78],sstep(.4,.8,N8(lx*8,z*.03+1))*.4);
  let e=Math.max(sstep(.55,.8,N8(lx*8,z*.06+3))*.9,(1-sstep(.7,1.9,Math.abs(z)))*.92);
  for(const v of villages)e=Math.max(e,1-sstep(3,6.5,Math.hypot(perDist(x,v.x),z-v.z)));
  c[i*3]=t[0];c[i*3+1]=t[1];c[i*3+2]=t[2];am[i*2]=e;am[i*2+1]=1-sstep(WL+.02,WL+.42,h);
  uv.setXY(i,x/4,z/4)}
 g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aMix',new T.BufferAttribute(am,2));g.computeVertexNormals();
 const ground=new T.Mesh(g,groundMat);ground.receiveShadow=true;world.add(ground);
 const waterMat=fx(new T.MeshStandardMaterial({color:0xffffff,roughness:.2,metalness:0,normalMap:waterN,normalScale:new T.Vector2(.38,.38),envMapIntensity:1,transparent:true}),{key:'water',noCloud:true,
  fpars:'uniform float uScroll;\n'+TERR+'\n',
  color:`{float wD=${WL.toFixed(2)}-terrH(vW.x+uScroll,vW.z);float wsh=1.-ss(0.,.34,wD);diffuseColor.rgb=mix(vec3(.012,.05,.05),vec3(.3,.24,.13),wsh*.75);diffuseColor.a=ss(0.,.05,wD);}`,
  nmap:`{vec2 wu=vNormalMapUv;vec3 n1=texture2D(normalMap,wu+uTime*vec2(.021,.012)).xyz*2.-1.;vec3 n2=texture2D(normalMap,wu*1.9-uTime*vec2(.016,.024)).xyz*2.-1.;vec3 mapN=normalize(n1+n2);mapN.xy*=normalScale;normal=normalize(tbn*mapN);}`,
  out:`{float wx=vW.x+uScroll;float wK=${K.toFixed(8)};float wrc=-13.2+1.5*sin(wx*wK)+.7*sin(wx*wK*2.+1.3),wrw=2.5+.5*sin(wx*wK*3.+.5);
   float ws=(vW.z-wrc)/wrw+normal.x*1.2;float wr=(1.-ss(-1.8,.5,ws))*.9;
   wr*=.55+.45*texture2D(uCloudT,vec2(wx*.045,.3)).g;
   outgoingLight=mix(min(outgoingLight,uFogSun*1.6+.05),uFogCol*vec3(.2,.22,.1),wr);}`});
 const wg=new T.PlaneGeometry(200,13);wg.rotateX(-Math.PI/2);wg.translate(20,WL,-13.2);
 const wu=wg.attributes.uv;for(let i=0;i<wu.count;i++)wu.setXY(i,wu.getX(i)*120,wu.getY(i)*7.8);
 const water=new T.Mesh(wg,waterMat);water.receiveShadow=true;world.add(water);
}

/* ================= grass: one blade drawn many thousand times, kept around the camera ================= */
let grass,GRASS_N=0;
{
 const SEG=4,bp=[],bi=[];
 for(let s=0;s<=SEG;s++){bp.push(-1,s/SEG,0,1,s/SEG,0);if(s<SEG){const a=s*2;bi.push(a,a+1,a+2,a+1,a+3,a+2)}}
 const NB=mobile?48000:100000,off=new Float32Array(NB*4),bb=new Float32Array(NB*4);
 let n=0,guard=0;
 while(n<NB&&guard++<NB*12){
  if(rnd()<.74){const x=rnd()*14,z=lerp(-10.5,6.6,Math.pow(rnd(),.85));
   let dn=sstep(.3,.6,N8(x/14*8,(z+20)*.21))*.9+.1;if(Math.abs(z)<1.2)dn*=.1;
   if(rnd()>dn)continue;
   const far=sstep(2,-10,z);off.set([x,z,(.26+rnd()*.42)*(1+far*.5),rnd()],n*4);bb.set([14,sstep(.4,.62,N8(x/14*8+3,(z+20)*.33))*.7+rnd()*.22,.011+rnd()*.008+far*.008,.15+rnd()*.5],n*4);n++}
  else{const x=rnd()*40,z=lerp(-17,-48,Math.pow(rnd(),1.4));if(th(x,z)<WL+.1)continue;
   if(rnd()>sstep(.3,.6,N8(x/40*8,z*.17+3))*.85+.15)continue;
   off.set([x,z,.45+rnd()*.5,rnd()],n*4);bb.set([40,rnd()*.35,.03+rnd()*.02+(-z-17)*.0016,.2+rnd()*.5],n*4);n++}
 }
 GRASS_N=n;
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(bp,3));g.setIndex(bi);
 g.setAttribute('aOff',new T.InstancedBufferAttribute(off,4));g.setAttribute('aB',new T.InstancedBufferAttribute(bb,4));g.instanceCount=n;
 const grassMat=fx(new T.MeshLambertMaterial({side:T.DoubleSide}),{key:'grass',noFlip:true,
  vpars:`attribute vec4 aOff;attribute vec4 aB;varying float vT;varying vec3 vGC;\n${TERR}\n`,
  normal:`float gT=position.y;float gR=aOff.w;
   float gx=mod(aOff.x-uScroll,aB.x)+(aB.x<20.?2.2:6.)-aB.x*.5;
   float gz=aOff.y;float gpx=gx+uScroll;float gy=terrH(gpx,gz);
   float gwet=1.-ss(${(WL+.05).toFixed(2)},${(WL+.24).toFixed(2)},gy);
   float gh=aOff.z*(1.+gwet*1.7)*step(${(WL+.03).toFixed(2)},gy);
   float ga=gR*6.2832;vec2 gd=vec2(cos(ga),sin(ga));
   float gust=sin(gpx*.33+gz*.21+uTime*1.9)*.5+.5;gust*=gust;gust*=.55+.45*sin(gpx*.11+uTime*.7+gz*.3);
   float gsw=(sin(uTime*(2.+gR*1.5)+gR*40.+gpx*1.7)*.1+gust*.8+.1)*uWind;
   vec2 gbv=gd*aB.w+vec2(-1.,.25)*gsw;float gbl=min(length(gbv),1.6);
   vec2 gpp=vec2(-gd.y,gd.x)*position.x*aB.z*(1.-gT*gT*.92);
   vec3 gPos=vec3(gx+gbv.x*gT*gT*gh+gpp.x,gy+gh*gT*(1.-.3*gbl*gT),gz+gbv.y*gT*gT*gh+gpp.y);
   vT=gT;vGC=vec3(clamp(aB.y+gwet*.8,0.,1.),gR,gust*uWind);
   vec3 objectNormal=normalize(vec3(gbv.x*.45+gpp.x*14.,1.,gbv.y*.45+gpp.y*14.));`,
  begin:'vec3 transformed=gPos;',
  fpars:'varying float vT;varying vec3 vGC;\n',
  color:`{vec3 rt=mix(vec3(.11,.08,.03),vec3(.05,.085,.02),vGC.x);vec3 tp=mix(mix(vec3(.6,.42,.16),vec3(.82,.66,.32),vGC.y),vec3(.21,.31,.07),vGC.x);
   diffuseColor.rgb=mix(rt,tp,pow(vT,.7))*(.45+.55*vT)*(1.+vGC.z*.4*vT);}`,
  emissive:'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),4.)*vT*.7;'});
 grass=new T.Mesh(g,grassMat);grass.frustumCulled=false;grass.receiveShadow=true;scene.add(grass);
}

/* ================= scenery ================= */
const COPIES=[-2,-1,0,1,2];
function placeInst(geo,mat,items,{shadow=false,copies=COPIES,recv=true}={}){
 if(!items.length)return null;
 const im=new T.InstancedMesh(geo,mat,items.length*copies.length);let i=0;
 for(const it of items)for(const k of copies){im.setMatrixAt(i++,mx(it.x+k*PX,(it.y!=null?it.y:th(it.x,it.z))-(it.sink!=null?it.sink:.04),it.z,it.rx||0,it.r||0,it.rz||0,it.s||1,(it.s||1)*(it.sy||1),it.s||1))}
 im.castShadow=shadow;im.receiveShadow=recv;im.frustumCulled=false;world.add(im);return im;
}
const occ=[];
function freeSpot(z0,z1,rad){for(let t=0;t<80;t++){const x=rnd()*PX,z=lerp(z0,z1,rnd());if(th(x,z)<WL+.3||Math.abs(z)<2.5)continue;
 let ok=true;for(const o of occ)if(Math.hypot(perDist(x,o.x),z-o.z)<rad+o.r){ok=false;break}
 if(ok){occ.push({x,z,r:rad});return{x,z}}}return null}
const spots=(n,z0,z1,s0,s1,rad,extra={})=>{const out=[];for(let i=0;i<n;i++){const p=freeSpot(z0,z1,rad);if(p)out.push({x:p.x,z:p.z,s:lerp(s0,s1,rnd()),r:rnd()*6.28,...extra})}return out};
for(const v of villages)occ.push({x:v.x,z:v.z,r:5.5});
occ.push({x:19,z:-40,r:6});

const woodMat=fx(new T.MeshStandardMaterial({map:barkTex,normalMap:barkN,normalScale:new T.Vector2(1.2,1.2),vertexColors:true,roughness:.95,envMapIntensity:.4}),{key:'wood',vert:windCode(.006,0,1)});
const woodLow=fx(new T.MeshStandardMaterial({map:barkTex,vertexColors:true,roughness:.95,envMapIntensity:.4}),{key:'woodlow',vert:windCode(.09,0,0)});
const leafMatOf=(tex,key,bend,base)=>fx(new T.MeshStandardMaterial({map:tex,alphaTest:.38,side:T.DoubleSide,vertexColors:true,roughness:1,metalness:0,envMapIntensity:.35}),{key,noFlip:true,vert:windCode(bend,.035,base),emissive:LEAF_GLOW});
const leafMat=leafMatOf(leafTex,'leaf',.006,1),acaciaMat=leafMatOf(acaciaTex,'acacia',.006,1),palmMat=leafMatOf(palmTex,'palm',.004,2),leafLow=leafMatOf(leafTex,'leaflow',.09,0);
const adobeMat=fx(new T.MeshStandardMaterial({map:plasterTex,normalMap:plasterN,vertexColors:true,roughness:.92,envMapIntensity:.45}),{key:'adobe'});
const hutMat=fx(new T.MeshStandardMaterial({map:hutTex,normalMap:plasterN,normalScale:new T.Vector2(.5,.5),vertexColors:true,roughness:.9,envMapIntensity:.45}),{key:'hut'});
const strawMat=fx(new T.MeshStandardMaterial({map:strawTex,normalMap:strawN,normalScale:new T.Vector2(1.4,1.4),vertexColors:true,roughness:1,envMapIntensity:.35}),{key:'straw'});
const rockMat=fx(new T.MeshStandardMaterial({map:earthTex,normalMap:earthN,vertexColors:true,roughness:.92,envMapIntensity:.4}),{key:'rock'});
const strataMat=fx(new T.MeshStandardMaterial({map:strataTex,vertexColors:true,roughness:1,envMapIntensity:.35}),{key:'strata'});
const glowMat=new T.MeshBasicMaterial({color:0xffb060});

/* branching trees */
function growParts(o,origin,dir0,wood=[],leaves=[]){
 const rec=(a,dir,len,r,depth)=>{
  const d2=dir.clone().add(V3((rnd()-.5)*o.crook,(rnd()-.35)*o.crook*.6,(rnd()-.5)*o.crook)).normalize();
  const mid=a.clone().addScaledVector(dir,len*.5),b=mid.clone().addScaledVector(d2,len*.5),r1=r*o.taper,rm=(r+r1)/2,sg=depth===o.depth?9:depth>0?6:5;
  wood.push(tube(a,mid,r,rm,sg),tube(mid,b,rm,r1,sg),[Sph(rm*1.03,6,4),mx(mid.x,mid.y,mid.z)]);
  if(depth===0){if(o.leaf)o.leaf(b,d2,leaves);return}
  const n=o.kids[o.depth-depth],ref=Math.abs(d2.y)>.9?V3(1,0,0):V3(0,1,0),p1=V3(0,0,0).crossVectors(d2,ref).normalize(),p2=V3(0,0,0).crossVectors(d2,p1),a0=rnd()*6.283;
  for(let i=0;i<n;i++){const ang=a0+i/n*6.283+(rnd()-.5)*.9,sp=o.spread*(.75+rnd()*.5);
   const nd=d2.clone().multiplyScalar(Math.cos(sp)).addScaledVector(p1,Math.sin(sp)*Math.cos(ang)).addScaledVector(p2,Math.sin(sp)*Math.sin(ang));
   nd.y=nd.y*o.flat+o.lift;nd.normalize();
   rec(b,nd,len*o.shrink*(.8+rnd()*.4),r1*o.thin,depth-1)}
  if(o.midLeaf&&depth===1&&o.leaf)o.leaf(mid,d2,leaves);
 };
 rec(origin,dir0,o.trunk,o.r,o.depth);
 return{wood,leaves};
}
const treeGeo=(t,bark)=>({wood:merge(t.wood.map(w=>[w[0],w[1],bark,w[3]])),leaves:t.leaves.length?shadeCrown(merge(t.leaves)):null});
const cardCluster=(n,size,spread,col,flat)=>(p,dir,out)=>{const c=V3(p.x,p.y-size*.2,p.z);
 for(let i=0;i<n;i++){const q=V3(p.x+(rnd()-.5)*spread,p.y+(rnd()-.5)*spread*(flat?.2:.8),p.z+(rnd()-.5)*spread),s=size*(.75+rnd()*.5);
  const cc=new T.Color(col).offsetHSL((rnd()-.5)*.04,(rnd()-.5)*.1,(rnd()-.5)*.08);
  out.push([Plane(s,s),flat?mx(q.x,q.y,q.z,-Math.PI/2+(rnd()-.5)*(i%3===2?1.9:.6),0,rnd()*6.28):mx(q.x,q.y,q.z,rnd()*6.28,rnd()*6.28,rnd()*6.28),cc,null,c])}};
const up0=()=>V3((rnd()-.5)*.12,1,(rnd()-.5)*.12).normalize();
const flare=r=>[lathe([[r*1.8,0],[r*1.3,r*.9],[r*1.02,r*2.4]],9,.25),null,'#ffffff',[2,1]];
function plant(t,items,lm=leafMat,wm=woodMat){placeInst(t.wood,wm,items,{shadow:true});if(t.leaves)placeInst(t.leaves,lm,items,{shadow:true})}
{
 /* shea (karite): round, dense */
 const shea=treeGeo(growParts({trunk:1.5,r:.2,depth:3,kids:[3,3,2],spread:.6,shrink:.74,crook:.5,taper:.72,thin:.78,flat:1,lift:.15,leaf:cardCluster(5,1.3,.9,'#f0f0e4'),midLeaf:1},V3(0,0,0),up0(),[flare(.2)]),'#b4a494');
 plant(shea,[...spots(1,-3.4,-6.2,.7,.9,2.2),...spots(4,-19,-50,.85,1.3,3)]);
 /* mango: big dark crown */
 const mango=treeGeo(growParts({trunk:1.2,r:.3,depth:3,kids:[3,3,3],spread:.75,shrink:.7,crook:.4,taper:.72,thin:.72,flat:.9,lift:.1,leaf:cardCluster(5,1.55,1.1,'#bccdb4'),midLeaf:1},V3(0,0,0),up0(),[flare(.3)]),'#86766a');
 plant(mango,spots(3,-22,-52,.9,1.3,3.6));
 /* umbrella acacia */
 const acacia=treeGeo(growParts({trunk:1.7,r:.13,depth:3,kids:[3,3,2],spread:.95,shrink:.82,crook:.6,taper:.75,thin:.78,flat:.42,lift:.22,leaf:cardCluster(5,1.7,.9,'#eeeedc',true)},V3(0,0,0),up0(),[flare(.13)]),'#6a5646');
 plant(acacia,[...spots(2,-3.2,-6.8,.8,1.05,2.4),...spots(3,-19,-48,.9,1.4,3)],acaciaMat);
 /* baobab: bottle trunk, crooked crown, a few leaves */
 const bw=[[lathe([[1.3,0],[1.08,.25],[1,.9],[1.02,1.8],[.92,2.6],[.7,3.1],[.44,3.4],[0,3.5]],16,.22),null,'#ffffff',[3,2]]],bl=[];
 for(let i=0;i<6;i++){const a=i/6*6.28+rnd()*.5;growParts({trunk:.9+rnd()*.5,r:.25,depth:2,kids:[2,2],spread:.7,shrink:.72,crook:.9,taper:.6,thin:.72,flat:.8,lift:.25,leaf:cardCluster(2,.95,.5,'#e6eec4')},V3(Math.cos(a)*.3,3.15,Math.sin(a)*.3),V3(Math.cos(a)*.8,.7,Math.sin(a)*.8).normalize(),bw,bl)}
 plant(treeGeo({wood:bw,leaves:bl},'#c0aca0'),spots(2,-21,-44,.8,1.2,4));
 /* borassus palm */
 const pw=[[lathe([[.25,0],[.19,.3],[.17,1.6],[.22,3.2],[.16,4.6],[.13,5.2],[0,5.25]],10,.06),null,'#ffffff',[2,6]]],pl=[],PC=V3(0,5.2,0);
 for(let i=0;i<24;i++){const a=i/24*6.283+rnd()*.3,dead=i<4,tl=dead?2.55+rnd()*.35:.12+rnd()*1.2,q=new T.Quaternion().setFromEuler(new T.Euler(tl,a,0,'YXZ'));
  const g=Plane(2.3,2.3);g.translate(0,1.55,0);pl.push([g,mq(V3(0,5.1,0),q),dead?'#b08a5c':'#f2f2e6',null,PC]);
  const tip=V3(0,.5,0).applyQuaternion(q).add(V3(0,5.1,0));pw.push(tube(V3(0,5.1,0),tip,.035,.02,5))}
 const palm={wood:merge(pw.map(w=>[w[0],w[1],'#94847a',w[3]])),leaves:merge(pl)};
 plant(palm,[...spots(5,-17.5,-36,.85,1.15,1.5),...spots(1,-4,-7,.75,.9,1.5)],palmMat);
 /* leafless thorn bushes and low shrubs */
 const thorn=treeGeo(growParts({trunk:.22,r:.035,depth:3,kids:[3,3,2],spread:.7,shrink:.8,crook:.7,taper:.7,thin:.75,flat:.8,lift:.2},V3(0,0,0),up0()),'#b8a890');
 plant(thorn,[...spots(4,2.9,6,.7,1.2,.7),...spots(8,-2.8,-9.5,.8,1.5,.8),...spots(8,-18,-40,1,2,1)],leafLow,woodLow);
 const shrub=treeGeo(growParts({trunk:.18,r:.04,depth:2,kids:[4,3],spread:.8,shrink:.8,crook:.6,taper:.7,thin:.75,flat:.7,lift:.25,leaf:cardCluster(3,.75,.3,'#e4ecd0')},V3(0,0,0),up0()),'#8a7a66');
 plant(shrub,[...spots(4,2.9,6,.7,1.1,.8),...spots(9,-2.8,-10,.8,1.5,.9),...spots(12,-18,-44,1,2.2,1.2)],leafLow,woodLow);
}
/* termite mounds */
placeInst(merge([[lathe([[0,0],[.75,0],[.6,.5],[.42,1.2],[.25,1.9],[.1,2.4],[0,2.45]],12,.5),null,'#d8a078',[2,2]],[lathe([[0,0],[.4,0],[.3,.5],[.16,1.1],[0,1.25]],9,.45),mx(.45,0,.2),'#c89068',[2,1]],[lathe([[0,0],[.3,0],[.2,.4],[0,.8]],8,.45),mx(-.4,0,-.25),'#c89068',[2,1]]]),rockMat,[...spots(3,-19,-36,.5,.9,1.2),...spots(2,3.2,6,.22,.36,.6),...spots(2,-3,-8,.3,.5,.8)],{shadow:true});

/* villages: painted round huts with thatch, granaries on stones, flat-roofed houses, pots */
const smokeSpots=[];
{
 const wall=Cyl(.74,.8,1.12,26,1,true);wall.translate(0,.56,0);
 const hutW=[[wall,null,'#ffffff',[2,1]],[Box(.4,.66,.12),mx(0,.33,.76),'#2a1a10'],[Box(.5,.07,.14),mx(0,.69,.77),'#6a4a2c']];
 const roofP=[[0,1.06],[.9,1.02],[1.15,.9],[1.17,.95],[.93,1.22],[.52,1.72],[.12,2.2],[0,2.32]];
 const hutR=[[lathe(roofP,22,.07),null,'#f0d8a4',[7,3]],[Cyl(.04,.1,.3,7),mx(0,2.36,0),'#8a6a3a']];
 const granW=[[lathe([[0,.22],[.3,.22],[.47,.5],[.5,.9],[.42,1.22],[.3,1.34],[0,1.34]],14,.06),null,'#f4d0b0',[2,1]]];
 for(const[x,z]of[[-.28,-.28],[.28,-.28],[-.28,.28],[.28,.28]])granW.push([rockGeo(.14,1,.4),mx(x,.1,z),'#a08874']);
 const granR=[[lathe([[0,1.3],[.55,1.26],[.7,1.2],[.5,1.5],[.12,1.92],[0,2]],14,.08),null,'#e8cc94',[5,2]]];
 const house=[[Box(1.8,1.15,1.3),mx(0,.575,0),'#f2c8a0',[2,1]],[Box(1.92,.14,1.42),mx(0,1.2,0),'#d09a70',[2,.2]],[Box(.36,.62,.06),mx(.34,.31,.66),'#2a1a10'],[Box(.22,.2,.06),mx(-.42,.7,.66),'#2a1a10']];
 for(const[x,z]of[[-.86,-.62],[.86,-.62],[-.86,.62],[.86,.62]])house.push([lathe([[.1,0],[.08,.12],[.03,.26],[0,.3]],8),mx(x,1.27,z),'#eab890']);
 for(let k=0;k<3;k++)house.push([Cyl(.03,.03,.5,5),mx(-.6+k*.6,1.12,.7,Math.PI/2),'#6a4a2c']);
 const pot=lathe([[0,0],[.1,0],[.2,.12],[.22,.25],[.15,.36],[.11,.4],[.15,.45],[.12,.45]],12);
 const huts=[],grans=[],houses=[],pots=[];
 for(const v of villages){
  for(let i=0;i<5;i++){const a=i/5*6.28+rnd()*.6,rr=1.6+rnd()*1.6,h={x:v.x+Math.cos(a)*rr*1.25,z:v.z+Math.sin(a)*rr*.8,s:.85+rnd()*.3,r:-a+Math.PI/2+(rnd()-.5)*.8};
   if(th(h.x,h.z)<WL+.3)continue;huts.push(h);if(i%2===0)smokeSpots.push({x:h.x,z:h.z,y:2.3*h.s+th(h.x,h.z)})}
  for(let i=0;i<3;i++){const a=rnd()*6.28,rr=3.2+rnd()*1.2;grans.push({x:v.x+Math.cos(a)*rr,z:v.z+Math.sin(a)*rr*.7,s:.8+rnd()*.3,r:rnd()*6})}
  houses.push({x:v.x+(rnd()-.5)*2,z:v.z-3.6-rnd(),s:1,r:(rnd()-.5)*.5});
  for(let i=0;i<6;i++){const a=rnd()*6.28,rr=.6+rnd()*2.6;pots.push({x:v.x+Math.cos(a)*rr,z:v.z+Math.sin(a)*rr*.7,s:.7+rnd()*.8,r:rnd()*6,sink:0})}
 }
 placeInst(merge(hutW),hutMat,huts,{shadow:true});placeInst(merge(hutR),strawMat,huts,{shadow:true});
 placeInst(merge(granW),adobeMat,grans,{shadow:true});placeInst(merge(granR),strawMat,grans,{shadow:true});
 placeInst(merge(house),adobeMat,houses,{shadow:true});
 placeInst(merge([[pot,null,'#c88860',[1,1]]]),adobeMat,pots,{shadow:true});
 placeInst(merge([[Plane(.32,.54),mx(0,.31,.83),'#ffffff']]),glowMat,huts,{recv:false});
}
/* mud mosque on the far ridge */
{
 const P=[[Box(5.4,2.2,2.8),mx(0,1.1,0),'#f6d4b4',[3,1]],[Box(5.6,.16,3),mx(0,2.26,0),'#d8a880',[3,.2]]];
 const spire=(x,z,h,r)=>{P.push([lathe([[r,0],[r*.78,h*.5],[r*.52,h*.78],[r*.26,h*.94],[0,h]],10,.08),mx(x,0,z),'#fadcc0',[2,h/2]],[Sph(r*.16,8,6),mx(x,h+.04,z),'#fffaf0']);
  for(let k=1;k<h/.7;k++)for(let a=0;a<4;a++)P.push([Cyl(.022,.022,r*1.5,4),mx(x+Math.cos(a*1.571+.4)*r*.7*(1-k*.7/h),k*.7,z+Math.sin(a*1.571+.4)*r*.7*(1-k*.7/h),Math.PI/2,0,a*1.571+.4+Math.PI/2),'#5a3c22'])};
 spire(-2,1.3,4.2,.75);spire(0,1.4,5.6,.9);spire(2,1.3,4.2,.75);
 for(let i=0;i<9;i++)if(i!==1&&i!==4&&i!==7)spire(-2.6+i*.65,1.42,2.9,.26);
 for(let i=0;i<5;i++){spire(-2.75,-1.2+i*.6,2.8,.24);spire(2.75,-1.2+i*.6,2.8,.24)}
 placeInst(merge(P),adobeMat,[{x:19,z:-40,s:1.35,r:-.3}],{shadow:true});
}
/* sandstone peaks on the horizon */
{
 const P=[];for(let i=0;i<8;i++){const h=4+rnd()*9,r=.8+rnd()*1.3;P.push([lathe([[r*1.35,0],[r,h*.3],[r*.88,h*.68],[r*.62,h*.9],[r*.3,h*.98],[0,h]],12,.4),mx((rnd()-.5)*10,0,(rnd()-.5)*5),'#ffffff',[2,h/4]])}
 placeInst(merge(P),strataMat,Array.from({length:2},()=>({x:rnd()*PX,z:lerp(-64,-92,rnd()),s:.9+rnd()*.4,r:rnd()*6,sink:.3})),{copies:[-2,-1,0,1,2,3]});
}
placeInst(merge([[Plane(2.6,2.6),mx(0,1.25,0),'#4c5a2c']]),fx(new T.MeshLambertMaterial({map:treeSilTex,alphaTest:.5,vertexColors:true}),{key:'sil'}),Array.from({length:44},()=>({x:rnd()*PX,z:lerp(-50,-115,rnd()),s:1.4+rnd()*2,r:0})),{copies:[-2,-1,0,1,2,3]});
/* rocks and pebbles */
placeInst(merge([[rockGeo(.32,2,.55),null,'#c8b09c',[1,1]],[rockGeo(.16,1,.5),mx(.36,-.02,.12),'#b89c88',[1,1]]]),rockMat,[...spots(5,2.9,6.4,.4,1,.5),...spots(8,-2.6,-9.5,.5,1.4,.6),...spots(8,-18,-40,.8,2,1)],{shadow:true});
placeInst(merge([[rockGeo(.05,1,.5),null,'#d0b8a4',[.3,.3]]]),rockMat,Array.from({length:110},()=>{const z=rnd()<.5?lerp(-9,-1,rnd()):lerp(1,6.4,rnd());return{x:rnd()*PX,z,s:.5+rnd()*1.2,r:rnd()*6,sink:.01}}),{copies:[-1,0,1],shadow:false});

/* ================= towers ================= */
const SQ=(a,n=5)=>{const c=Math.cos(a),s=Math.sin(a);return Math.pow(Math.pow(Math.abs(c),n)+Math.pow(Math.abs(s),n),-1/n)};
function sqCyl(rTop,rBot,h,seg=32,hs=1,open=true){const g=Cyl(rTop,rBot,h,seg,hs,open);g.rotateY(Math.PI);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);if(Math.hypot(x,z)<1e-4)continue;const k=SQ(Math.atan2(z,x));p.setX(i,x*k);p.setZ(i,z*k)}
 g.computeVertexNormals();return g}
function towerHalf(){
 const P=[],L=11.7;
 const body=sqCyl(.385,.45,L,36,36);body.translate(0,-.3-L/2,0);
 {const p=body.attributes.position,c=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const y=p.getY(i),a=Math.atan2(p.getZ(i),p.getX(i)),wob=1+Math.sin(y*2.3)*.01+(N16(y*.7+5,a*2.5+8)-.5)*.045;p.setX(i,p.getX(i)*wob);p.setZ(i,p.getZ(i)*wob);
   const k=1-.4*Math.exp((y+.3)/.3)-.1*(N8(a*1.27+4,y*.4)-.5);c[i*3]=c[i*3+1]=c[i*3+2]=k}
  body.setAttribute('color',new T.BufferAttribute(c,3));body.computeVertexNormals()}
 P.push([body,null,'#ffffff',[2,3]]);
 const lip=sqCyl(.445,.4,.1,36);lip.translate(0,-.31,0);P.push([lip,null,'#d8b094',[2,.1]]);
 const collar=sqCyl(.47,.445,.2,36);collar.translate(0,-.16,0);P.push([collar,null,'#fff2e2',[2,.2]]);
 const slab=sqCyl(.43,.47,.06,36,1,false);slab.translate(0,-.03,0);P.push([slab,null,'#fff6ea',[2,.1]]);
 for(let i=0;i<8;i++){const a=i/8*6.283+.39,r=.385*SQ(a);P.push([lathe([[.075,0],[.066,.07],[.036,.13],[0,.155]],8),mx(Math.cos(a)*r,-.01,Math.sin(a)*r),'#fff8ee'])}
 for(let k=0;k<6;k++){const y=-1.15-k*1.8;
  for(const s of[-.16,.16]){P.push([Cyl(.02,.024,.36,6),mx(s,y,.44,Math.PI/2),'#6c4a2c'],[Cyl(.02,.024,.36,6),mx(s,y,-.44,Math.PI/2),'#6c4a2c'],[Cyl(.02,.024,.36,6),mx(.44,y-.5,s,0,0,Math.PI/2),'#6c4a2c'],[Cyl(.02,.024,.36,6),mx(-.44,y-.5,s,0,0,Math.PI/2),'#6c4a2c'])}}
 return merge(P);
}
function towerWin(){const P=[];for(let k=0;k<5;k++){const y=-2.05-k*1.8;P.push([Plane(.09,.2),mx(0,y,.438+k*.008),'#ffffff'],[Plane(.09,.2),mx(.438+k*.008,y-.5,0,0,Math.PI/2),'#ffffff'])}return merge(P)}
const tGeo=towerHalf(),wGeo=towerWin();
const towerMats=['#ffffff','#ffe6d6','#fff0de'].map((c,i)=>fx(new T.MeshStandardMaterial({map:plasterTex,normalMap:plasterN,normalScale:new T.Vector2(1.3,1.3),vertexColors:true,roughness:.9,envMapIntensity:.5,color:new T.Color(c)}),{key:'tower'}));
const winMat=new T.MeshStandardMaterial({color:0x2a1608,emissive:0xff8a2a,emissiveIntensity:0,roughness:1});
const moundGeo=merge([[lathe([[0,.0],[.95,0],[.62,.1],[.46,.3],[.44,.5]],20,.25),null,'#d8b090',[3,1]]]);
const blobMat=new T.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false,opacity:.8});
const pool=Array.from({length:8},(_,i)=>{
 const g=new T.Group(),mat=towerMats[i%3];
 const bot=new T.Group(),top=new T.Group();top.scale.y=-1;
 for(const hh of[bot,top]){const m=new T.Mesh(tGeo,mat);m.castShadow=m.receiveShadow=true;hh.add(m,new T.Mesh(wGeo,winMat));g.add(hh)}
 const mound=new T.Mesh(moundGeo,rockMat);mound.receiveShadow=true;mound.position.y=-.03;g.add(mound);
 const blob=new T.Mesh(Plane(2.6,2.6),blobMat);blob.rotation.x=-Math.PI/2;blob.position.y=.015;blob.renderOrder=1;g.add(blob);
 g.visible=false;scene.add(g);return{g,bot,top,used:false};
});

/* ================= the bird ================= */
/* body stations from bill base to tail root: x, centre height, half height, half width */
const BS=[[1.3,.33,.03,.03],[1.24,.34,.17,.15],[1.12,.37,.3,.27],[.95,.4,.38,.34],[.78,.38,.41,.37],[.6,.31,.41,.38],[.4,.2,.46,.43],[.15,.08,.56,.5],[-.15,0,.61,.54],[-.45,-.02,.57,.5],[-.72,0,.46,.41],[-.95,.05,.32,.28],[-1.13,.1,.18,.16],[-1.26,.13,.04,.04]];
function birdBody(){const NV=72,NU=48,n=BS.length-1,pos=[],uv=[],idx=[];
 const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
 for(let j=0;j<=NV;j++){const f=j/NV*n,i=Math.min(n-1,Math.floor(f)),t=f-i,P=k=>BS[clamp(k,0,n)];
  const s=[0,1,2,3].map(c=>cr(P(i-1)[c],P(i)[c],P(i+1)[c],P(i+2)[c],t));
  for(let k=0;k<=NU;k++){const a=k/NU*6.283185,ca=Math.cos(a),sa=Math.sin(a);
   pos.push(s[0],s[1]+Math.max(s[2],.012)*ca*(ca<0?1.04:1),Math.max(s[3],.012)*sa*(1-.1*Math.max(0,-ca)));uv.push(k/NU,j/NV)}}
 for(let j=0;j<NV;j++)for(let k=0;k<NU;k++){const a=j*(NU+1)+k,b=a+1,c=a+NU+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const nn=g.attributes.normal;for(let j=0;j<=NV;j++){const a=j*(NU+1),b=a+NU,x=nn.getX(a)+nn.getX(b),y=nn.getY(a)+nn.getY(b),z=nn.getZ(a)+nn.getZ(b),L=Math.hypot(x,y,z)||1;nn.setXYZ(a,x/L,y/L,z/L);nn.setXYZ(b,x/L,y/L,z/L)}
 return g}
/* overlapping feather shingles: 0 at the base of a feather, 1 at its tip */
function scaleP(Uc,Sc){const r=Math.floor(Sc),f=Sc-r;let c=Uc+(r&1)*.5;c=c-Math.floor(c)-.5;const t=f+c*c*2.2;return t<1?t:(t-1)*.5}
const featherN=normalFrom((u,v)=>scaleP(u*2,v*2)*.8,64,64,2.2);featherN.flipY=false;featherN.repeat.set(10,15);
const birdTex={};
function paintBird(sk){
 const C=k=>sk[k]?hexRGB(sk[k]):null;
 const belly=C('belly'),back=C('back'),spots=C('spots'),bib=C('bib'),band=C('band'),head=C('head'),crown=C('crown'),face=C('face'),nape=C('nape'),throat=C('throat');
 const body=(u,s)=>{const up=Math.cos(u*6.2832),side=Math.abs(Math.sin(u*6.2832)),sp=scaleP(u*20,s*30),jn=N32(u*32,s*32)-.5;
  let c=mixRGB(belly,back,sstep(-.15,.45,up));
  c=mixRGB(c,mixRGB(belly,[255,255,255],.3),sstep(-.6,-1,up)*sstep(.6,.9,s)*.6);
  if(spots&&!sk.spotSide){const m=sstep(.12,.45,up)*sstep(.4,.46,s)*sstep(.76,.66,s);c=mixRGB(c,spots,sstep(.06,.18,sp)*(1-sstep(.58,.76,sp))*m)}
  if(spots&&sk.spotSide){const m=sstep(.2,.7,side)*sstep(.3,-.2,up)*sstep(.42,.5,s)*sstep(.86,.7,s);
   const gu=u*44,gv=s*40+(Math.floor(gu)%2)*.5,fu=gu-Math.floor(gu)-.5,fv=gv-Math.floor(gv)-.5;c=mixRGB(c,spots,(1-sstep(.16,.26,Math.hypot(fu,fv)))*m)}
  const belt=sstep(.15,-.35,up),bEnd=.36+sk.bibLen*.6+jn*.02;
  if(band)c=mixRGB(c,band,belt*sstep(bEnd-.05,bEnd-.01,s)*(1-sstep(bEnd+.02,bEnd+.1,s))*.9);
  c=mixRGB(c,bib,belt*(1-sstep(bEnd-.04,bEnd,s)));
  if(sk.mask==='hood'){const edge=.31+sstep(.3,-.9,up)*.1+jn*.02;
   if(nape)c=mixRGB(c,nape,(1-sstep(edge+.03,edge+.1,s))*.92);
   c=mixRGB(face,c,sstep(edge-.012,edge+.012,s))}
  else{let hc=mixRGB(head,crown,sstep(.2,.7,up));
   if(throat)hc=mixRGB(hc,throat,sstep(-.25,-.6,up));
   if(sk.mask==='stripe')hc=mixRGB(hc,face,(1-sstep(.1,.17,Math.abs(up-.2)))*sstep(.25,.45,side)*sstep(.02,.06,s)*(1-sstep(.24,.3,s)));
   if(sk.mask==='line')hc=mixRGB(hc,face,(1-sstep(.04,.09,Math.abs(up-.2)))*sstep(.3,.5,side)*sstep(.02,.05,s)*(1-sstep(.15,.19,s))*.9);
   c=mixRGB(hc,c,sstep(.3+jn*.015,.36+jn*.015,s))}
  const k=.94+.08*sp+jn*.06;return[clamp(c[0]*k,0,255),clamp(c[1]*k,0,255),clamp(c[2]*k,0,255)]};
 const feather=(main,edgeC)=>{const M=hexRGB(main),E=hexRGB(edgeC);return(u,v)=>{
  const half=Math.abs(v-.5)*2,w=u<.22?Math.sqrt(1-Math.pow(1-u/.22,2))*.94:.94-.14*sstep(.6,1,u);
  if(half>w)return[M[0],M[1],M[2],0];
  let c=mixRGB(M,E,v>.5?sstep(.5,.8,half/w)*.95:0);
  c=mixRGB(c,[0,0,0],(Math.sin(u*70+(v<.5?-1:1)*(v-.5)*46)*.5+.5)*.12);
  if(Math.abs(v-.5)<.02+.02*u)c=mixRGB(c,[236,224,204],.4);
  if(v<.5)c=mixRGB(c,[0,0,0],sstep(.7,1,half/w)*.25);
  return[c[0],c[1],c[2],255]}};
 const cv=hexRGB(sk.covert),ce=hexRGB(sk.covertEdge);
 const covertF=(u,v)=>{const half=Math.abs(v-.5)*2,w=u<.4?Math.sqrt(1-Math.pow(1-u/.4,2))*.92:.92;if(half>w)return[ce[0],ce[1],ce[2],0];
  const c=mixRGB(cv,ce,Math.max(sstep(.5,.85,half/w),1-sstep(.05,.32,u)));return[c[0],c[1],c[2],255]};
 const out={body:pixTex(512,384,body),wing:pixTex(256,64,feather(sk.wing,sk.edge),{repeat:false}),tail:pixTex(256,64,feather(sk.tail,sk.tailEdge),{repeat:false}),covert:pixTex(128,64,covertF,{repeat:false})};
 for(const k in out)out[k].flipY=false;
 return out;
}
function bend(g,k){const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);p.setY(i,p.getY(i)-k*x*x)}g.computeVertexNormals();return g}
const fGeo=(L,w,camber=.07)=>{const g=Plane(L,w,4,1);g.translate(-L/2,0,0);g.rotateX(Math.PI/2);const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);p.setY(i,-camber*x*x)}g.computeVertexNormals();return g};
const fan=list=>merge(list.map(([L,w,x,y,z,th,roll])=>[fGeo(L,w),mx(x,y,z,roll||0,th,0),'#ffffff']));
function makeBird(){
 const std=o=>new T.MeshStandardMaterial(Object.assign({roughness:.62,envMapIntensity:.6},o));
 const mats={
  body:new T.MeshPhysicalMaterial({roughness:.72,sheen:.55,sheenRoughness:.5,sheenColor:new T.Color(1,1,.9),envMapIntensity:.6,normalMap:featherN,normalScale:new T.Vector2(.4,-.4)}),
  wing:std({alphaTest:.35,side:T.DoubleSide}),tail:std({alphaTest:.35,side:T.DoubleSide}),covert:std({alphaTest:.35,side:T.DoubleSide}),arm:std({roughness:.8}),
  bill:std({roughness:.38,envMapIntensity:1}),iris:std({roughness:.22,envMapIntensity:1.3}),ring:std({roughness:.5}),
  pupil:std({color:0x050302,roughness:.2,envMapIntensity:1.6}),glint:new T.MeshBasicMaterial({color:0xffffff}),legs:std({roughness:.6})};
 const root=new T.Group(),yaw=new T.Group(),pitch=new T.Group(),body=new T.Group();root.add(yaw);yaw.add(pitch);pitch.add(body);
 const add=(geo,mat,p,parent,s,r,shadow=true)=>{const m=new T.Mesh(geo,mat);m.position.set(...p);if(s)m.scale.set(...s);if(r)m.rotation.set(...r);m.castShadow=shadow;parent.add(m);return m};
 add(birdBody(),mats.body,[0,0,0],body);
 const eyes=[];
 for(const s of[1,-1]){const e=new T.Group();e.position.set(1.01,.46,.292*s);e.rotation.y=s>0?.32:Math.PI-.32;body.add(e);
  const ring=add(Sph(.1,16,12),mats.ring,[0,0,-.03],e,[1,1,.4],null,false);
  add(Sph(.082,20,14),mats.iris,[0,0,0],e,[1,1,.5],null,false);add(Sph(.046,14,10),mats.pupil,[0,0,.03],e,[1,1,.5],null,false);
  add(Sph(.016,8,6),mats.glint,[.026,.03,.058],e,null,null,false);eyes.push({g:e,ring})}
 const billG=new T.Group();billG.position.set(1.2,.33,0);body.add(billG);
 const upper=add(new T.BufferGeometry(),mats.bill,[0,.02,0],billG),lower=add(new T.BufferGeometry(),mats.bill,[-.01,-.045,0],billG);
 /* wings: an arm carrying secondaries and coverts, a hand carrying the primaries */
 const sec=fan(Array.from({length:7},(_,i)=>[.82+i*.02,.25,-.02,-.004*i,.1+i*.105,.02+i*.035,.05]));
 const pri=fan(Array.from({length:9},(_,i)=>[1+.22*Math.sin(i/8*2.6),.21,0,-.03-.004*i,.02+i*.03,.28+i*.15,.04]));
 const covA=fan([...Array.from({length:7},(_,i)=>[.46,.21,.04,.014-.001*i,.1+i*.105,.02+i*.035]),...Array.from({length:6},(_,i)=>[.29,.18,.1,.026,.12+i*.11,.05+i*.03])]);
 const covH=fan(Array.from({length:6},(_,i)=>[.42,.16,.05,-.012,.03+i*.045,.3+i*.2]));
 const wings=[];
 for(const s of[1,-1]){const arm=new T.Group();arm.position.set(.3,.42,.34*s);if(s<0)arm.scale.z=-1;body.add(arm);
  add(sec,mats.wing,[0,0,0],arm);add(covA,mats.covert,[0,0,0],arm);add(Sph(1,14,10),mats.arm,[.07,.005,.42],arm,[.19,.055,.47]);
  const hand=new T.Group();hand.position.set(.0,0,.8);arm.add(hand);
  add(pri,mats.wing,[0,0,0],hand);add(covH,mats.covert,[0,0,0],hand);add(Sph(1,10,8),mats.arm,[.06,-.01,.1],hand,[.11,.04,.2]);
  wings.push({arm,hand,s})}
 const tailG=new T.Group();tailG.position.set(-1.16,.13,0);body.add(tailG);
 const tailMesh=add(new T.BufferGeometry(),mats.tail,[0,0,0],tailG);
 for(const s of[1,-1]){add(Cyl(.028,.034,.34,6),mats.legs,[-.22,-.56,.17*s],body,null,[0,0,1.25]);add(Cyl(.016,.022,.2,5),mats.legs,[-.44,-.6,.17*s],body,null,[0,0,1.75])}
 root.scale.setScalar(.15);
 return{root,yaw,pitch,body,wings,tailG,tailMesh,upper,lower,eyes,mats};
}
function shapeBill(b,sk){
 const L=sk.billL,R=sk.billR;
 const up=Cone(R,L,24);up.rotateZ(-Math.PI/2);up.translate(L/2,0,0);up.scale(1,.95,.86);bend(up,sk.curve);
 const lo=Cone(R*.82,L*.86,20);lo.rotateZ(-Math.PI/2);lo.translate(L*.43,0,0);lo.scale(1,.66,.8);bend(lo,sk.curve*.8);
 b.upper.geometry.dispose();b.upper.geometry=up;b.lower.geometry.dispose();b.lower.geometry=lo;
 const list=Array.from({length:10},(_,i)=>{const t=i/9-.5;return[1.05-Math.abs(t)*.2,.22,0,-.004*Math.abs(i-4.5),0,t*.85]});
 if(sk.streamers)list.push([2.3,.09,0,.012,.06,.03],[2.3,.09,0,.012,-.06,-.03]);
 b.tailMesh.geometry.dispose();b.tailMesh.geometry=fan(list);
}
function applySkin(b,sk){
 const tx=birdTex[sk.id]||(birdTex[sk.id]=paintBird(sk));
 b.mats.body.map=tx.body;b.mats.wing.map=tx.wing;b.mats.tail.map=tx.tail;b.mats.covert.map=tx.covert;
 b.mats.arm.color.set(sk.covert).lerp(new T.Color(sk.back),.35);
 b.mats.bill.color.set(sk.bill);b.mats.iris.color.set(sk.eye);b.mats.legs.color.set(sk.legs);
 b.mats.ring.color.set(sk.ring||sk.face);for(const e of b.eyes)e.ring.scale.setScalar(sk.ring?1.3:1);
 const metal=sk.metal?1:0;
 for(const k of['body','wing','tail','covert','arm']){const m=b.mats[k];m.metalness=metal*.85;m.roughness=metal?.3:(k==='body'?.72:.62);if(m.sheen!==undefined)m.sheen=metal?0:.55;m.needsUpdate=true}
 shapeBill(b,sk);
}
const B=makeBird();scene.add(B.root);
const skin=()=>SKINS.find(s=>s.id===skinId)||SKINS[0];
applySkin(B,skin());
/* kb: how far to move toward the new pose this frame (1 = jump straight to it) */
function poseWings(b,mode,ph,amp=1,kb=1){
 for(const w of b.wings){let ax,ay=0,hx,hy;
  if(mode==='flap'){const s=Math.sin(ph),up=Math.max(0,-Math.cos(ph));ax=-.15+s*.95*amp;hx=Math.sin(ph-.7)*.55*amp;hy=-up*1.05*amp;ay=-up*.35*amp}
  else if(mode==='glide'){ax=-.28+Math.sin(ph)*.05;hx=.12;hy=-.1}
  else if(mode==='dive'){ax=.5;ay=-.6;hx=.2;hy=-1.25}
  else if(mode==='fold'){ax=1.15;ay=-.95;hx=.1;hy=-1.3}
  else{ax=.95;ay=-.5;hx=.4;hy=-1.1}
  const p=w.p||(w.p=[ax,ay,hx,hy]);p[0]+=(ax-p[0])*kb;p[1]+=(ay-p[1])*kb;p[2]+=(hx-p[2])*kb;p[3]+=(hy-p[3])*kb;
  const k=w.s;w.arm.rotation.set(p[0]*k,p[1]*k,0);w.hand.rotation.set(p[2]*k,p[3]*k,0)}
}

/* ================= particles ================= */
const MAXP=560;
const pGeo=new T.BufferGeometry();
const pPos=new Float32Array(MAXP*3),pSize=new Float32Array(MAXP),pCol=new Float32Array(MAXP*4);
pGeo.setAttribute('position',new T.BufferAttribute(pPos,3));pGeo.setAttribute('size',new T.BufferAttribute(pSize,1));pGeo.setAttribute('rgba',new T.BufferAttribute(pCol,4));
const pMat=new T.ShaderMaterial({uniforms:{uPx:{value:600}},transparent:true,depthWrite:false,
 vertexShader:'attribute float size;attribute vec4 rgba;varying vec4 vC;uniform float uPx;void main(){vC=rgba;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*uPx/-mv.z;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.05,d);gl_FragColor=vec4(pow(vC.rgb,vec3(2.2)),vC.a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
const pts=new T.Points(pGeo,pMat);pts.frustumCulled=false;pts.renderOrder=5;scene.add(pts);
let parts=[];
const motes=Array.from({length:70},()=>({x:lerp(-3,8,Math.random()),y:lerp(.1,7,Math.random()),z:lerp(-3,4,Math.random()),ph:Math.random()*6}));
function emit(o){if(parts.length<MAXP-motes.length)parts.push(Object.assign({g:0,drag:1,grow:0,a:1,vz:0},o,{max:o.life}))}
/* loose feathers and blowing leaves */
const fShape=(()=>{const s=new T.Shape();s.moveTo(0,-.5);s.quadraticCurveTo(.22,0,0,.5);s.quadraticCurveTo(-.22,0,0,-.5);return new T.ShapeGeometry(s)})();
const flyers=Array.from({length:44},()=>{const m=new T.Mesh(fShape,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.8}));m.visible=false;m.castShadow=true;scene.add(m);return{m,life:0}});
let fIdx=0;
function flyer(x,y,z,vx,vy,col,size,leaf){const f=flyers[fIdx++%flyers.length];f.m.material.color.set(col);f.m.scale.setScalar(size);f.m.visible=true;f.life=leaf?6:1.4;f.max=f.life;f.leaf=leaf;f.p=V3(x,y,z);f.v=V3(vx,vy,(Math.random()-.5)*(leaf?.6:1.2));f.spin=V3(Math.random()*8,Math.random()*8,Math.random()*8);f.m.position.copy(f.p)}
/* a distant flock */
const flockMat=fx(new T.MeshBasicMaterial({color:0x2a2018,side:T.DoubleSide}),{key:'flock',noCloud:true});
const flock=Array.from({length:9},(_,i)=>{const g=new T.Group();
 const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.25,0,.9,.25,0,.1],3));wg.computeVertexNormals();
 const l=new T.Mesh(wg,flockMat),r=new T.Mesh(wg,flockMat);r.scale.z=-1;const bd=new T.Mesh(Sph(.18,6,4),flockMat);bd.scale.set(2,.7,.7);g.add(l,r,bd);scene.add(g);return{g,l,r,o:V3((i%3)*1.4-Math.floor(i/3)*1.1,-Math.floor(i/3)*.6+(i%3)*.2,(i%3)*.8),ph:Math.random()*6}});
let flockT={x:-60,y:12,z:-38,v:2.4};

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
let state='menu',paused=false,time=0,worldX=0,speed=90;
let score=0,stageIdx=0,towers=[];
const dbg={};let shake=0,flash=0,deadT=0,overAt=0,fovKick=0,squash=0,blink=0,nextBlink=2,leafT=0,smokeT=0;
const bird={x:W/2,y:330,vy:0,r:12,rot:0,w:0,flapT:0,roll:0};

function curStage(){let i=0;for(let k=0;k<STAGES.length;k++)if(score>=STAGES[k].at)i=k;return Math.max(i,dbg.force|0)}
function spawn(x){
 const st=STAGES[stageIdx],gap=st.gap,lo=105+gap/2,hi=GY-95-gap/2,prev=towers[towers.length-1];
 let c=lo+Math.random()*(hi-lo);
 if(prev)c=clamp(c,prev.base-210,prev.base+210);
 let amp=Math.random()<st.mv?st.amp:0;amp=Math.min(amp,(hi-lo)/2);c=clamp(c,lo+amp,hi-amp);
 const p=pool.find(p=>!p.used);if(!p)return;p.used=true;p.g.visible=true;p.g.rotation.y=(Math.random()-.5)*.25;
 towers.push({x,base:c,y:c,gap,amp,ph:Math.random()*6.28,fr:1.2+Math.random()*.9,scored:false,p});
}
function clearTowers(){for(const t of towers){t.p.used=false;t.p.g.visible=false}towers=[]}
function reset(){
 clearTowers();parts=[];score=0;stageIdx=0;speed=STAGES[0].speed;
 bird.y=330;bird.vy=0;bird.rot=0;bird.flapT=0;bird.roll=0;
 shake=flash=0;deadT=0;setEyes(1);
 $('score').textContent='0';updateProg();
}
function flap(){
 bird.vy=FLAP;bird.flapT=.34;bird.w=-Math.PI/2;squash=1;sfx.flap();
 const bx=X(bird.x),by=Y(bird.y);
 for(let i=0;i<3;i++){const a=Math.random()*6.28;emit({x:bx-.05,y:by-.1,z:0,vx:Math.cos(a)*.4-.6,vy:-.5-Math.random()*.3,vz:Math.sin(a)*.4,life:.35,size:.04,grow:.1,c:[1,1,1],a:.1,drag:.9})}
 if(Math.random()<.15)flyer(bx-.1,by,.05,-1.2-Math.random(),.4,skin().covertEdge,.07,false);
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
function setEyes(s){for(const e of B.eyes)e.g.scale.y=s}
function die(){
 state='dying';deadT=0;shake=.45;flash=1;sfx.hit();try{navigator.vibrate&&navigator.vibrate(45)}catch(e){}
 if(bird.y+bird.r<GY){bird.vy=Math.min(bird.vy,-260);sfx.fall()}
 const bx=X(bird.x),by=Y(bird.y),sk=skin();
 for(let i=0;i<10;i++)flyer(bx,by,0,(Math.random()-.5)*3,Math.random()*2.5,[sk.belly,sk.covertEdge,sk.wing][i%3],.08,false);
 for(let i=0;i<18;i++){const a=Math.random()*6.28,v=1+Math.random()*2;emit({x:bx,y:by,z:0,vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:(Math.random()-.5)*2,life:.5,size:.07,c:[1,.95,.75],drag:.9})}
 setEyes(.12);setPlayUI(false);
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
function startPlay(){state='play';bird.x=BX;spawn(W+330);setPlayUI(true);$('ready').hidden=true;$('hud').hidden=false;flap()}
function action(){
 au();
 if(paused){setPause(false);return}
 if(state==='menu')toReady();
 else if(state==='ready')startPlay();
 else if(state==='play')flap();
 else if(state==='over'&&time-overAt>.6)toReady();
}
function stageUp(i){
 stageIdx=i;sfx.stage();renderLadder();fovKick=1;
 $('bSmall').textContent='Stage '+(i+1);$('bName').textContent=STAGES[i].name;
 if(!reduced)$('banner').animate([{opacity:0,transform:'translateY(2cqh) scale(.9)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.8},{opacity:0,transform:'translateY(-2cqh)'}],{duration:2400,easing:'ease-out'});
 else $('banner').animate([{opacity:1},{opacity:1},{opacity:0}],{duration:2000});
 const bx=X(bird.x),by=Y(bird.y);
 for(let i=0;i<40;i++){const a=i/40*6.28;emit({x:bx,y:by,z:0,vx:Math.cos(a)*3,vy:Math.sin(a)*3,life:.9,size:.08,c:[1,.88,.4],drag:.93})}
}
function updateProg(){
 const i=curStage(),s=STAGES[i],n=STAGES[i+1];
 $('pName').textContent=s.name;
 $('pBar').style.width=(n?clamp((score-s.at)/(n.at-s.at),0,1)*100:100)+'%';
}

/* ================= update ================= */
let palDelta=1;
function update(dt){
 time+=dt;
 const tp=STAGES[stageIdx].pal,k=1-Math.exp(-dt*1.2);palDelta=0;
 for(const key in pal){if(pal[key].isColor){palDelta+=Math.abs(tp[key].r-pal[key].r)+Math.abs(tp[key].b-pal[key].b);pal[key].lerp(tp[key],k)}else pal[key]+=(tp[key]-pal[key])*k}

 const moving=state==='menu'||state==='ready'||state==='play';
 speed+=((state==='play'?STAGES[stageIdx].speed:60)-speed)*(1-Math.exp(-dt*2));
 if(moving)worldX+=speed*dt;

 bird.flapT=Math.max(0,bird.flapT-dt);
 squash=Math.max(0,squash-dt*5);
 if(state==='menu'||state==='ready'){
  const tx=state==='menu'?W/2:BX;bird.x+=(tx-bird.x)*(1-Math.exp(-dt*4));
  bird.y=330+Math.sin(time*2.6)*9;bird.rot=Math.sin(time*2.6+1)*.06;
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
    const bx=X(bird.x),by=Y(bird.y);for(let i=0;i<8;i++){const a=Math.random()*6.28;emit({x:bx+.1,y:by,z:0,vx:Math.cos(a)*1.4,vy:Math.sin(a)*1.4,life:.45,size:.05,c:[1,.9,.5],drag:.9})}
   }
  }
  for(const t of towers)if(t.x+TW<-330){t.p.used=false;t.p.g.visible=false}
  towers=towers.filter(t=>t.p.used);
  const last=towers[towers.length-1],sp=STAGES[stageIdx].space;
  if(!last||last.x+sp<=W+420)spawn(last?last.x+sp:W+330);
  if(collide())die();
 }
 if(state==='dying'){
  if(bird.y+bird.r<GY){bird.vy=Math.min(MAXF,bird.vy+G*dt);bird.y+=bird.vy*dt;bird.rot+=dt*9;bird.roll+=dt*4}
  if(bird.y+bird.r>=GY){
   if(bird.vy>0){const bx=X(bird.x);for(let i=0;i<22;i++){const a=Math.random()*3.14;emit({x:bx,y:.05,z:(Math.random()-.5)*.4,vx:Math.cos(a)*1.8,vy:Math.sin(a)*1.2,vz:(Math.random()-.5)*1.5,life:.9,size:.15,grow:.5,c:[.92,.8,.62],a:.6,g:-2,drag:.92})}shake=Math.max(shake,.25)}
   bird.y=GY-bird.r;bird.vy=0;deadT+=dt;
   bird.rot+=(Math.PI/2+.25-bird.rot)*(1-Math.exp(-dt*8));
   if(deadT>.6)gameOver();
  }
 }
 bird.w+=dt*(bird.flapT>0?24:state==='play'?8:12);
 const wind=pal.wind;
 for(const p of parts){const dr=p.drag**(dt*60);p.life-=dt;p.vx*=dr;p.vy*=dr;p.vz*=dr;p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.size+=p.grow*dt;if(p.scroll&&moving)p.x-=speed*U*dt}
 parts=parts.filter(p=>p.life>0);
 for(const f of flyers)if(f.life>0){f.life-=dt;
  if(f.leaf){f.v.x+=(-(1.2+wind*2.4)-f.v.x)*dt*.8;f.v.y+=(Math.sin(time*2+f.spin.x)*.6-.35-f.v.y)*dt*1.5}else{f.v.y-=2.2*dt;f.v.multiplyScalar(.985)}
  if(moving)f.p.x-=speed*U*dt*(f.leaf?.15:.6);f.p.addScaledVector(f.v,dt);
  f.m.position.copy(f.p);f.m.rotation.x+=f.spin.x*dt;f.m.rotation.y+=f.spin.y*dt;
  if(f.life<=0||f.p.y<0||f.p.x<-8){f.m.visible=false;f.life=0}}
 leafT-=dt*(.6+wind*1.2);if(leafT<0&&moving){leafT=.6+Math.random();const c=['#8aa040','#b8a040','#c88a3a','#6a8a34'][Math.random()*4|0];flyer(9+Math.random()*3,.5+Math.random()*5.5,(Math.random()-.5)*5,-1.5,0,c,.1,true)}
 for(const m of motes){m.x-=(speed*U*.35+.15+wind*1.2)*dt;m.y+=Math.sin(time*.8+m.ph)*.1*dt;if(m.x<-3)m.x+=11}
 flockT.x+=flockT.v*dt;if(flockT.x>70){flockT={x:-70-Math.random()*40,y:9+Math.random()*7,z:-30-Math.random()*20,v:2+Math.random()*1.5}}
 shake=Math.max(0,shake-dt);flash=Math.max(0,flash-dt*3);fovKick=Math.max(0,fovKick-dt*1.6);
 nextBlink-=dt;if(nextBlink<0){blink=.13;nextBlink=2+Math.random()*3}blink=Math.max(0,blink-dt);
}

/* ================= camera ================= */
const rig={tx:.9,ty:3.2,yaw:-.5,pitch:.15,dist:5};
const rad=T.MathUtils.degToRad,TV=Math.tan(rad(19));
function frameDist(){return Math.max(3.75/TV,2.2/(TV*camera.aspect))*1.07}
function skyLift(){return Math.max(0,Math.max(0,frameDist()*TV-3.75)*1.15-.3)}
function rigTarget(){
 const by=Y(bird.y);
 if(state==='menu')return dbg.menuDist?{tx:X(bird.x),ty:by+(dbg.dy||0),yaw:dbg.yaw||-.35,pitch:dbg.pitch||.05,dist:dbg.menuDist}:{tx:X(bird.x)+.1,ty:by-(camera.aspect<.55?1.15:.5),yaw:Math.sin(time*.2)*.4-.32,pitch:-.07,dist:4.5+(camera.aspect<.55?1.1:0)};
 if(state==='over')return{tx:.7,ty:2.5+skyLift()*.6,yaw:-.36,pitch:.1,dist:frameDist()*.82};
 return{tx:.9,ty:2.8+skyLift()+(by-2.8)*.14,yaw:-.2,pitch:.045,dist:frameDist()};
}
const look=V3(0,0,0);
function updateCamera(dt){
 const t=rigTarget(),k=1-Math.exp(-dt*(state==='over'?1.6:state==='menu'?2:2.6));
 for(const key in t)rig[key]+=(t[key]-rig[key])*k;
 camera.fov=38+fovKick*fovKick*5;camera.updateProjectionMatrix();
 const cp=Math.cos(rig.pitch);
 camera.position.set(rig.tx+Math.sin(rig.yaw)*cp*rig.dist,rig.ty+Math.sin(rig.pitch)*rig.dist,Math.cos(rig.yaw)*cp*rig.dist);
 look.set(rig.tx,rig.ty,0);
 if(shake>0){const m=shake*.25;camera.position.x+=(Math.random()-.5)*m;camera.position.y+=(Math.random()-.5)*m;look.x+=(Math.random()-.5)*m*.5}
 if(dbg.cam){camera.position.set(dbg.cam[0],dbg.cam[1],dbg.cam[2]);look.set(dbg.cam[3],dbg.cam[4],dbg.cam[5])}
 camera.lookAt(look);camera.updateMatrixWorld();
}

/* ================= post-processing ================= */
/* what each quality tier switches on (see the tier list near the top) */
function feat(){const m=mobile;
 return Q>=3?{msaa:4,depth:true,ao:true,rays:true,dof:true,sharp:true,ca:true,bloom:3,shadow:2048,grass:1,pr:2}
  :Q===2?{msaa:4,depth:!m,ao:false,rays:true,dof:!m,sharp:!m,ca:false,bloom:3,shadow:m?1024:2048,grass:m?.85:.7,pr:2}
  :Q===1?{msaa:m?4:2,depth:false,ao:false,rays:true,dof:false,sharp:false,ca:false,bloom:2,shadow:1024,grass:m?.6:.45,pr:m?2:1.5}
  :Q===0?{msaa:2,depth:false,ao:false,rays:false,dof:false,sharp:false,ca:false,bloom:1,shadow:1024,grass:m?.38:.25,pr:1.5}
  :{msaa:2,depth:false,ao:false,rays:false,dof:false,sharp:false,ca:false,bloom:1,shadow:0,grass:m?.24:.15,pr:1.2}}
let F=feat();
const fsCam=new T.OrthographicCamera(-1,1,1,-1,0,1),fsScene=new T.Scene(),fsQuad=new T.Mesh(new T.PlaneGeometry(2,2));fsQuad.frustumCulled=false;fsScene.add(fsQuad);
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const sm=(fs,uniforms)=>new T.ShaderMaterial({vertexShader:VS,fragmentShader:fs,uniforms,depthTest:false,depthWrite:false});
const mkRT=(type=HDRT)=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
let rtMain=null,rtKey='';
const rt={H0:mkRT(),H1:mkRT(),H2:mkRT(),Q0:mkRT(),Q1:mkRT(),B1:mkRT(),B1b:mkRT(),B2:mkRT(),B2b:mkRT(),B3:mkRT(),B3b:mkRT(),R0:mkRT(),R1:mkRT(),A0:mkRT(T.UnsignedByteType),A1:mkRT(T.UnsignedByteType)};
/* a 1x1 stand-in for the depth and shading textures on tiers that do not make them */
const blank=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1,T.RGBAFormat);blank.needsUpdate=true;
/* SAFE: a pixel that overflowed (a glint too bright for the buffer) is replaced, so it cannot smear through the blurs */
const SAFE='vec3 safe(vec3 c){return (c.r+c.g+c.b<6e4)?max(c,vec3(0.)):vec3(1.5);}\n';
const downMat=sm(SAFE+`uniform sampler2D t;uniform vec2 px;uniform float th;varying vec2 vUv;
 void main(){vec3 c=(safe(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb)+safe(texture2D(t,vUv+px*vec2(1.,-1.)).rgb)+safe(texture2D(t,vUv+px*vec2(-1.,1.)).rgb)+safe(texture2D(t,vUv+px*vec2(1.,1.)).rgb))*.25;
 c=min(c,vec3(24.));
 if(th>0.){c=min(c,vec3(10.));float l=dot(c,vec3(.2126,.7152,.0722));c*=smoothstep(th,th*2.2,l);}gl_FragColor=vec4(c,1.);}`,{t:{value:null},px:{value:new T.Vector2()},th:{value:0}});
const blurMat=sm(`uniform sampler2D t;uniform vec2 dir;varying vec2 vUv;
 void main(){vec3 c=texture2D(t,vUv).rgb*.2270;c+=(texture2D(t,vUv+dir*1.3846).rgb+texture2D(t,vUv-dir*1.3846).rgb)*.3162;c+=(texture2D(t,vUv+dir*3.2308).rgb+texture2D(t,vUv-dir*3.2308).rgb)*.0703;gl_FragColor=vec4(c,1.);}`,{t:{value:null},dir:{value:new T.Vector2()}});
/* ambient shading from the depth buffer */
const aoMat=sm(`uniform sampler2D tD;uniform mat4 uPI;uniform vec2 uPS;uniform float uR;varying vec2 vUv;
 vec3 vp(vec2 uv){float d=texture2D(tD,uv).x;vec4 p=uPI*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
 void main(){if(texture2D(tD,vUv).x>=.99999){gl_FragColor=vec4(1.);return;}
  vec3 p=vp(vUv);vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float rn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
  vec2 rs=uPS*uR/max(-p.z,.5);float ao=0.;
  for(int i=0;i<10;i++){float fi=float(i);float a=rn+fi*2.39996;float r=sqrt((fi+.5)/10.);
   vec3 v=vp(vUv+vec2(cos(a),sin(a))*r*rs)-p;float dd=dot(v,v);
   ao+=max(dot(v,n)-.025,0.)/(dd+.03)*step(dd,uR*uR*6.);}
  float o=clamp(1.-ao*.075,0.,1.);o=mix(o,1.,smoothstep(18.,50.,-p.z));
  gl_FragColor=vec4(vec3(o),1.);}`,{tD:{value:null},uPI:{value:new T.Matrix4()},uPS:{value:new T.Vector2()},uR:{value:.55}});
const aoBlur=sm(`uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){float a=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)a+=texture2D(t,vUv+vec2(float(i),float(j))*px*1.5).r;gl_FragColor=vec4(vec3(a/9.),1.);}`,{t:{value:null},px:{value:new T.Vector2()}});
/* light shafts: bright sky near the sun, smeared away from it. Sky is found by depth where there is a depth texture, else by brightness */
const rayMask=sm(`uniform sampler2D t,tD;uniform vec2 sunUV;uniform float aspect,useD;varying vec2 vUv;
 void main(){vec3 c=min(texture2D(t,vUv).rgb,vec3(5.));float sky=useD>.5?step(.99999,texture2D(tD,vUv).x):smoothstep(.5,1.1,dot(c,vec3(.2126,.7152,.0722)));
  vec2 dv=(vUv-sunUV)*vec2(aspect,1.);gl_FragColor=vec4(c*sky*exp(-dot(dv,dv)*5.),1.);}`,{t:{value:null},tD:{value:blank},sunUV:{value:new T.Vector2()},aspect:{value:1},useD:{value:0}});
const RAYN=mobile?16:28;
const rayBlur=sm(`uniform sampler2D t;uniform vec2 sunUV;varying vec2 vUv;
 void main(){vec2 dir=sunUV-vUv;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 acc=vec3(0.);float ws=0.;
  for(int i=0;i<${RAYN};i++){float f=(float(i)+j)/${RAYN}.;float w=1.-f*.8;acc+=texture2D(t,vUv+dir*f*.94).rgb*w;ws+=w;}
  gl_FragColor=vec4(acc/ws,1.);}`,{t:{value:null},sunUV:{value:new T.Vector2()}});
const compMat=sm(SAFE+`uniform sampler2D tC,tH,tQ,tB1,tB2,tB3,tDepth,tAO,tRays;uniform float near,far,focus,dofI,sharp,caI,exposure,sat,time,vig,aoI,raysI,flareI,aspect;uniform vec3 hi,lo,bw;uniform vec2 sunUV;varying vec2 vUv;
 float lin(float d){float z=d*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec2 q=vUv-.5;float r2=dot(q,q);
  vec3 c=safe(texture2D(tC,vUv).rgb);
  if(caI>0.){vec2 ca=q*r2*.01;c=vec3(safe(texture2D(tC,vUv+ca).rgb).r,c.g,safe(texture2D(tC,vUv-ca).rgb).b);}
  if(sharp>0.||dofI>0.){vec3 soft=texture2D(tH,vUv).rgb;float coc=0.;
   if(dofI>0.){float z=lin(texture2D(tDepth,vUv).x);coc=clamp((z-focus*1.7)/(focus*4.5),0.,.8);coc=max(coc,clamp((focus*.5-z)/(focus*.3),0.,1.))*dofI;}
   c+=clamp(c-soft,-.2,.2)*.12*sharp*(1.-coc);
   c=mix(c,soft,smoothstep(0.,.5,coc));c=mix(c,texture2D(tQ,vUv).rgb,smoothstep(.5,1.,coc));}
  if(aoI>0.)c*=mix(1.,texture2D(tAO,vUv).r,aoI*step(texture2D(tDepth,vUv).x,.99999));
  c+=texture2D(tB1,vUv).rgb*bw.x;if(bw.y>0.)c+=texture2D(tB2,vUv).rgb*bw.y;if(bw.z>0.)c+=texture2D(tB3,vUv).rgb*bw.z;
  if(raysI>0.){c+=texture2D(tRays,vUv).rgb*raysI;
   if(flareI>0.){vec2 sv=sunUV-.5;vec2 as=vec2(aspect,1.);float vis=min(dot(texture2D(tRays,clamp(sunUV,0.,1.)).rgb,vec3(.33)),1.);
    float f=smoothstep(.09,0.,length((vUv-(.5-sv*.4))*as))*.05+smoothstep(.05,0.,length((vUv-(.5-sv*.85))*as))*.07+smoothstep(.16,.02,length((vUv-(.5-sv*1.5))*as))*.03;
    c+=vec3(1.,.75,.5)*f*vis*flareI;}}
  c=aces(c*exposure);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,sat);
  c*=mix(mix(vec3(1.),lo*2.,.15),mix(vec3(1.),hi,.45),smoothstep(0.,.75,l));
  c=pow(c,vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),.25);
  c*=1.-dot(q*vec2(1.,.8),q*vec2(1.,.8))*vig;
  c+=(h(vUv*vec2(1731.,977.)+time)-.5)*.02;
  gl_FragColor=vec4(c,1.);}`,
 {tC:{value:null},tH:{value:null},tQ:{value:null},tB1:{value:null},tB2:{value:null},tB3:{value:null},tDepth:{value:blank},tAO:{value:blank},tRays:{value:null},
  near:{value:camera.near},far:{value:camera.far},focus:{value:11},dofI:{value:0},sharp:{value:0},caI:{value:0},exposure:{value:1},sat:{value:1.1},time:{value:0},vig:{value:.95},aoI:{value:0},raysI:{value:0},flareI:{value:0},aspect:{value:1},
  hi:{value:new T.Color(1,1,1)},lo:{value:new T.Color(.3,.3,.4)},bw:{value:V3(.5,.32,.28)},sunUV:{value:new T.Vector2(.5,.5)}});
function pass(mat,target){fsQuad.material=mat;renderer.setRenderTarget(target);renderer.render(fsScene,fsCam)}
function down(srcTex,dst,th){const u=downMat.uniforms;u.t.value=srcTex;u.px.value.set(.5/dst.width,.5/dst.height);u.th.value=th;pass(downMat,dst)}
function blur(a,tmp,out,s){const u=blurMat.uniforms;u.t.value=a.texture;u.dir.value.set(s/a.width,0);pass(blurMat,tmp);u.t.value=tmp.texture;u.dir.value.set(0,s/a.height);pass(blurMat,out)}
function sizeRTs(){
 const w=renderer.domElement.width,h=renderer.domElement.height;
 if(!isGL2||!canHDR){rtMain=null;return}
 const key=F.msaa+'|'+F.depth;
 if(!rtMain||rtKey!==key){if(rtMain){if(rtMain.depthTexture)rtMain.depthTexture.dispose();rtMain.dispose()}
  rtMain=new T.WebGLRenderTarget(w,h,{type:HDRT,samples:F.msaa});
  if(F.depth){rtMain.depthTexture=new T.DepthTexture(w,h);rtMain.depthTexture.type=T.UnsignedIntType}
  rtKey=key}
 rtMain.setSize(w,h);if(rtMain.depthTexture){rtMain.depthTexture.image.width=w;rtMain.depthTexture.image.height=h}
 const s=(t,d,on)=>{if(on)t.setSize(Math.max(1,w>>d),Math.max(1,h>>d));else t.setSize(1,1)};
 s(rt.H0,1,1);s(rt.H1,1,F.sharp||F.dof);s(rt.H2,1,F.sharp||F.dof);s(rt.A0,1,F.ao);s(rt.A1,1,F.ao);s(rt.Q0,2,F.dof);s(rt.Q1,2,F.dof);
 s(rt.B1,2,1);s(rt.B1b,2,1);s(rt.R0,2,F.rays);s(rt.R1,2,F.rays);s(rt.B2,3,F.bloom>1);s(rt.B2b,3,F.bloom>1);s(rt.B3,4,F.bloom>2);s(rt.B3b,4,F.bloom>2);
}
const sunScr=V3(0,0,0),camF=V3(0,0,0);
function renderFrame(){
 if(!rtMain){renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=pal.exp;renderer.setRenderTarget(null);renderer.render(scene,camera);return}
 renderer.toneMapping=T.NoToneMapping;
 renderer.setRenderTarget(rtMain);renderer.render(scene,camera);
 const D=rtMain.depthTexture||blank,u=compMat.uniforms,asp=rtMain.width/rtMain.height,soft=F.sharp||F.dof;
 down(rtMain.texture,rt.H0,0);if(soft)blur(rt.H0,rt.H2,rt.H1,1.2);
 if(F.dof){down(rt.H1.texture,rt.Q0,0);blur(rt.Q0,rt.Q1,rt.Q0,1.6)}
 down(rt.H0.texture,rt.B1,.95);blur(rt.B1,rt.B1b,rt.B1,1.5);
 if(F.bloom>1){down(rt.B1.texture,rt.B2,0);blur(rt.B2,rt.B2b,rt.B2,1.5)}
 if(F.bloom>2){down(rt.B2.texture,rt.B3,0);blur(rt.B3,rt.B3b,rt.B3,1.5)}
 /* where is the sun on screen? */
 camera.getWorldDirection(camF);const front=camF.dot(sunDir);
 sunScr.copy(camera.position).addScaledVector(sunDir,1000).project(camera);
 const sx=sunScr.x*.5+.5,sy=sunScr.y*.5+.5,off=Math.max(0,Math.max(Math.abs(sx-.5),Math.abs(sy-.5))-.5);
 const rayI=F.rays&&front>.2?pal.rays*sstep(.2,.6,front)*(1-sstep(.25,.9,off)):0;
 if(rayI>0){rayMask.uniforms.t.value=rt.H0.texture;rayMask.uniforms.tD.value=D;rayMask.uniforms.useD.value=F.depth?1:0;rayMask.uniforms.sunUV.value.set(sx,sy);rayMask.uniforms.aspect.value=asp;pass(rayMask,rt.R0);
  rayBlur.uniforms.t.value=rt.R0.texture;rayBlur.uniforms.sunUV.value.set(sx,sy);pass(rayBlur,rt.R1)}
 if(F.ao){aoMat.uniforms.tD.value=D;aoMat.uniforms.uPI.value.copy(camera.projectionMatrixInverse);const pe=camera.projectionMatrix.elements;aoMat.uniforms.uPS.value.set(pe[0]*.5,pe[5]*.5);pass(aoMat,rt.A0);
  aoBlur.uniforms.t.value=rt.A0.texture;aoBlur.uniforms.px.value.set(1/rt.A0.width,1/rt.A0.height);pass(aoBlur,rt.A1)}
 u.tC.value=rtMain.texture;u.tH.value=(soft?rt.H1:rt.H0).texture;u.tQ.value=(F.dof?rt.Q0:rt.H0).texture;u.tB1.value=rt.B1.texture;u.tB2.value=rt.B2.texture;u.tB3.value=rt.B3.texture;
 u.tDepth.value=D;u.tAO.value=F.ao?rt.A1.texture:blank;u.tRays.value=rt.R1.texture;
 u.focus.value=rig.dist;u.dofI.value=dbg.nodof||!F.dof?0:state==='menu'?1:state==='over'?.6:.3;u.sharp.value=F.sharp?1:0;u.caI.value=F.ca?1:0;
 const b=pal.bloom;if(F.bloom>2)u.bw.value.set(.5*b,.32*b,.28*b);else if(F.bloom>1)u.bw.value.set(.55*b,.4*b,0);else u.bw.value.set(.7*b,0,0);
 u.exposure.value=pal.exp;u.sat.value=pal.sat;u.time.value=time%10;u.aspect.value=asp;
 u.aoI.value=F.ao?.85:0;u.raysI.value=rayI*.55;u.flareI.value=rayI>0&&off===0?rayI*(1-pal.moon*.7):0;u.sunUV.value.set(sx,sy);
 u.hi.value.copy(pal.hi);u.lo.value.copy(pal.lo);
 pass(compMat,null);
}

/* image-based light on the lighter tiers: baked once per stage and swapped at the stage change, so nothing is rebuilt mid-flight */
const envCache=[];let envStage=-1;
function envFor(i){
 if(envCache[i])return envCache[i].texture;
 const tp=STAGES[i].pal,e=rad(tp.sunE),az=rad(tp.sunA);
 GU.uSunDir.value.set(Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)).normalize();
 GU.uFogCol.value.copy(tp.fog);GU.uFogSun.value.copy(tp.fogSun);
 skyU.top.value.copy(tp.top);skyU.hor.value.copy(tp.hor);skyU.glow.value.copy(tp.glow);skyU.cloudLit.value.copy(tp.cloudLit);skyU.cloudDark.value.copy(tp.cloudDark);
 skyU.uCl.value.set(0,0,tp.cov,0);skyU.disc.value=0;skyU.stars.value=tp.stars;skyU.moon.value=tp.moon;
 envGround.material.color.copy(tp.hemiG).multiplyScalar(.8);
 envCache[i]=pmrem.fromScene(envScene,.03);return envCache[i].texture;
}

/* ================= render ================= */
const sunDir=V3(0,1,0),lightDir=V3(0,1,0);
function render(dt){
 updateCamera(dt);
 if(Q<3&&envStage!==stageIdx){envStage=stageIdx;scene.environment=envFor(stageIdx)}
 const scr=worldX*U;
 GU.uTime.value=time;GU.uWind.value=pal.wind;GU.uScroll.value=scr%280;
 const e=rad(pal.sunE),az=rad(pal.sunA),le=Math.max(e,rad(16));
 sunDir.set(Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)).normalize();
 lightDir.set(Math.sin(az)*Math.cos(le),Math.sin(le),-Math.cos(az)*Math.cos(le)).normalize();
 GU.uSunDir.value.copy(sunDir);GU.uSunCol.value.copy(pal.sun).multiplyScalar(pal.sunI*.22);
 GU.uFogCol.value.copy(pal.fog);GU.uFogSun.value.copy(pal.fogSun);
 GU.uFogP.value.set(lerp(.0045,.02,pal.haze),lerp(.09,.03,pal.haze),0,lerp(10,5,pal.haze));
 GU.uCloudP.value.set((scr*.011+time*.004)%1,(time*.0025)%1,pal.cov,pal.csh);
 skyU.top.value.copy(pal.top);skyU.hor.value.copy(pal.hor);skyU.glow.value.copy(pal.glow);skyU.cloudLit.value.copy(pal.cloudLit);skyU.cloudDark.value.copy(pal.cloudDark);
 skyU.uCl.value.set(time*.0011,time*.0004,pal.cov,0);skyU.disc.value=pal.disc;skyU.stars.value=pal.stars;skyU.moon.value=pal.moon;
 sky.position.copy(camera.position);
 hemi.color.copy(pal.hemiS);hemi.groundColor.copy(pal.hemiG);hemi.intensity=pal.hemiI;
 sunL.color.copy(pal.sun);sunL.intensity=pal.sunI;sunL.position.copy(sunL.target.position).addScaledVector(lightDir,60);
 fillL.color.copy(pal.hemiS);fillL.intensity=pal.fillI;
 birdLamp.intensity=pal.moon*1.4;
 winMat.emissiveIntensity=pal.night*1.8;glowMat.color.setRGB(2.2*pal.night+.06,1.1*pal.night+.03,.35*pal.night+.015);
 shoot.next-=dt;
 if(pal.stars>.7&&shoot.next<0&&shoot.t<=0){shoot.t=1;shoot.next=2.5+Math.random()*4;
  shoot.p=camera.position.clone().add(V3(-150+Math.random()*300,180+Math.random()*120,-500));shoot.v=V3(-260-Math.random()*120,-90,0)}
 if(shoot.t>0){shoot.t-=dt*1.4;shoot.p.addScaledVector(shoot.v,dt);shoot.m.position.copy(shoot.p);shoot.m.lookAt(camera.position);shoot.m.rotateZ(Math.atan2(shoot.v.y,shoot.v.x)+Math.PI);shoot.m.material.opacity=Math.sin(Math.max(0,shoot.t)*Math.PI)*pal.stars}else shoot.m.material.opacity=0;
 if(Q>=3){envT-=dt;if(envT<0&&(palDelta>.02||!envRT||envStage!==-2)){envT=.5;envStage=-2;updateEnv()}}

 world.position.x=-(scr%PX);
 for(const t of towers){t.p.g.position.x=X(t.x+TW/2);t.p.bot.position.y=Y(t.y+t.gap/2);t.p.top.position.y=Y(t.y-t.gap/2)}

 const bx=X(bird.x),by=Y(bird.y);
 B.root.position.set(bx,by,0);
 B.pitch.rotation.z=-bird.rot;B.pitch.rotation.x=bird.roll;
 B.yaw.rotation.y=dbg.byaw!=null?dbg.byaw:state==='menu'?-.25+Math.sin(time*.7)*.2:state==='over'?-.6:-.28;
 const sq=Math.sin(squash*Math.PI)*.08;B.body.scale.set(1-sq*.5,1+sq,1-sq*.25);
 const kf=dt>0?1-Math.exp(-dt*24):0,ks=dt>0?1-Math.exp(-dt*9):0;
 if(dbg.pose)poseWings(B,dbg.pose,time*3);
 else if(state==='dying'||state==='over')poseWings(B,'dead',0,1,ks);
 else if(bird.flapT>0||state!=='play')poseWings(B,'flap',bird.w,state==='play'?1:.85,kf);
 else if(bird.vy>320)poseWings(B,'dive',0,1,ks);
 else poseWings(B,'glide',time*3,1,ks);
 B.tailG.rotation.z+=(.16+(bird.flapT>0?.22:0)-clamp(bird.vy/2000,-.15,.2)-B.tailG.rotation.z)*ks;
 if(state!=='dying'&&state!=='over')setEyes(blink>0?.12:1);
 birdLamp.position.set(bx+.3,by+.35,.8);

 for(const b of flock){b.g.position.set(flockT.x+b.o.x*2.2,flockT.y+b.o.y*1.6+Math.sin(time*1.1+b.ph)*.2,flockT.z+b.o.z*2);const f=Math.sin(time*9+b.ph);b.l.rotation.x=f*.8;b.r.rotation.x=f*.8}

 let n=0;
 const fire=pal.night>.7,ambA=Math.max(pal.haze*.5,pal.night*.9);
 for(const m of motes){
  pPos[n*3]=m.x;pPos[n*3+1]=m.y;pPos[n*3+2]=m.z;pSize[n]=fire?.05:.03;
  const tw=fire?(.3+.7*Math.max(0,Math.sin(time*2+m.ph*3))):1;
  pCol[n*4]=fire?.8:.98;pCol[n*4+1]=fire?1:.88;pCol[n*4+2]=fire?.4:.7;pCol[n*4+3]=ambA*tw;n++;
 }
 for(const p of parts){pPos[n*3]=p.x;pPos[n*3+1]=p.y;pPos[n*3+2]=p.z;pSize[n]=p.size;pCol[n*4]=p.c[0];pCol[n*4+1]=p.c[1];pCol[n*4+2]=p.c[2];pCol[n*4+3]=p.a*Math.min(1,p.life/p.max*1.6)*Math.min(1,(p.max-p.life)*4+.3);n++}
 pGeo.setDrawRange(0,n);pGeo.attributes.position.needsUpdate=pGeo.attributes.size.needsUpdate=pGeo.attributes.rgba.needsUpdate=true;
 pMat.uniforms.uPx.value=renderer.domElement.height/(2*Math.tan(rad(camera.fov/2)));

 $('flash').style.opacity=(flash*.75).toFixed(3);
 renderFrame();
}

/* ================= loop + adaptive quality ================= */
function applyQuality(){
 F=feat();
 renderer.setPixelRatio(Math.min(DPR,F.pr));
 sunL.castShadow=F.shadow>0;
 if(F.shadow>0&&sunL.shadow.mapSize.x!==F.shadow){sunL.shadow.mapSize.set(F.shadow,F.shadow);if(sunL.shadow.map){sunL.shadow.map.dispose();sunL.shadow.map=null}}
 grass.geometry.instanceCount=Math.floor(GRASS_N*F.grass);
 envStage=-1;
 fit();
}
/* In "auto" the game times itself: two slow spells in a row and it drops a tier; it remembers what the device managed. */
const STEP=1/120;let last=performance.now(),acc=0,warm=0,pT=0,pN=0,bad=0,good=0;
function measure(raw){
 if(gfx!=='auto'||paused||dbg.lock||document.hidden||state==='dying'||state==='over')return;
 if(raw>1)return;
 if(warm<45){warm+=Math.max(1,raw*30);return}
 pT+=raw;pN++;if(pN<45&&(pT<1.5||pN<6))return;
 const avg=pT/pN;pT=pN=0;
 if(avg>1/44){good=0;bad++;
  if(bad>=(state==='play'?2:1)&&Q>-1){store.set('qfail',Math.min(Q,store.get('qfail',9)|0));Q--;store.set('qa',Q);bad=0;warm=15;applyQuality()}}
 else{bad=0;if(avg<1/52&&++good===6)store.set('qa',Q)}
}
function frame(now){
 const raw=(now-last)/1000,dt=Math.min(.05,raw);last=now;
 if(!paused){acc+=dt;while(acc>=STEP){update(STEP);acc-=STEP}}
 render(paused?0:dt);
 measure(raw);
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
const portraits={};
function makePortraits(){
 try{
  const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(320,240,false);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;
  const s=new T.Scene(),c=new T.PerspectiveCamera(26,4/3,.1,50);c.position.set(.25,.3,2.5);c.lookAt(-.04,.03,0);
  s.add(new T.HemisphereLight(0xfff4e0,0x8a5a3a,1.6));const d=new T.DirectionalLight(0xffffff,3);d.position.set(2,3,4);s.add(d);const d2=new T.DirectionalLight(0xffe0b0,1.2);d2.position.set(-3,1,-2);s.add(d2);
  const b=makeBird();b.root.scale.setScalar(.3);b.yaw.rotation.y=-.45;b.pitch.rotation.z=.06;poseWings(b,'fold',0);s.add(b.root);
  for(const sk of SKINS){applySkin(b,sk);r.render(s,c);portraits[sk.id]=r.domElement.toDataURL()}
  r.dispose();if(r.forceContextLoss)r.forceContextLoss();
 }catch(e){}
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
$('skins').addEventListener('click',e=>{const b=e.target.closest('.skin');if(!b||b.disabled)return;skinId=b.dataset.id;store.set('skin',skinId);applySkin(B,skin());renderSkins()});
$('play').addEventListener('click',()=>{au();toReady();blurEl()});
$('again').addEventListener('click',()=>{au();toReady();blurEl()});
$('home').addEventListener('click',()=>{reset();state='menu';show('menu');renderLadder();blurEl()});
$('resume').addEventListener('click',()=>{setPause(false);blurEl()});
ui.pauseBtn.addEventListener('click',()=>{setPause(true);blurEl()});
ui.mute.addEventListener('click',()=>{setMute(!muted);blurEl()});
const GFX={auto:'Auto',fast:'Fast',best:'Best'};
function showGfx(){$('gfx').textContent='Graphics: '+GFX[gfx]}
$('gfx').addEventListener('click',()=>{gfx=gfx==='auto'?'fast':gfx==='fast'?'best':'auto';store.set('gfx',gfx);
 Q=gfx==='fast'?0:gfx==='best'?QMAX:(mobile?1:3);bad=good=0;warm=0;if(gfx==='auto'){store.set('qa',Q);store.set('qfail',9)}applyQuality();showGfx();blurEl()});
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

function fit(){const r=stage.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();sizeRTs()}
const ro=new ResizeObserver(fit);ro.observe(stage);

window.__kono={dbg,look:(i,now)=>{stageIdx=clamp(i|0,0,STAGES.length-1);dbg.force=stageIdx;if(now){const tp=STAGES[stageIdx].pal;for(const k in pal){if(pal[k].isColor)pal[k].copy(tp[k]);else pal[k]=tp[k]}envT=0;palDelta=1}},
 quality:()=>Q,feat:()=>F,setQ:q=>{Q=q;dbg.lock=1;applyQuality()},snap:()=>({state,score,stageIdx,bird:{y:bird.y,vy:bird.vy},towers:towers.map(t=>({x:t.x,y:t.y,gap:t.gap}))})};

makePortraits();
applyQuality();
setMute(muted);showGfx();renderSkins();renderLadder();updateProg();show('menu');
requestAnimationFrame(t=>{last=t;$('load').style.opacity=0;setTimeout(()=>$('load').remove(),700);requestAnimationFrame(frame)});

if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
 window.addEventListener('load',()=>{try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}});
 try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}
}
}
})();
