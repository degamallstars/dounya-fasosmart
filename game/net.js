'use strict';
/* Kono Club online relay for copies of the page hosted on an ordinary website (outside Claude).
   Players meet through free public MQTT brokers over secure WebSockets. Each table has its own topic,
   named from a hash of the table code, and everything sent there is encrypted with a key made from the
   code, so the broker and anyone listening only see noise. Each page keeps one retained "presence"
   message on the table topic (the same idea as presence in a Claude room); the hub does the rest.
   Two brokers are used at once, so the game keeps going if one of them is down. */
(()=>{
const DEFAULT=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
const brokers=()=>{try{const q=new URLSearchParams(location.search).get('broker');if(q)return[q];const s=JSON.parse(localStorage.getItem('kc.broker')||'null');if(Array.isArray(s)&&s.length)return s}catch(e){}return DEFAULT};
const enc=new TextEncoder(),dec=new TextDecoder();
const rnd=n=>{const a='abcdefghijkmnpqrstuvwxyz23456789',b=crypto.getRandomValues(new Uint8Array(n));let s='';for(const x of b)s+=a[x%a.length];return s};
const str=s=>{const b=enc.encode(s);return[b.length>>8,b.length&255,...b]};
function pkt(type,body){
 const h=[type];let x=body.length;do{let d=x%128;x=Math.floor(x/128);if(x>0)d|=128;h.push(d)}while(x>0);
 const out=new Uint8Array(h.length+body.length);out.set(h);out.set(body,h.length);return out;
}

/* a small MQTT 3.1.1 client: QoS 0 only, which is all a game table needs */
function MQ(url,o){
 let ws=null,ok=false,buf=new Uint8Array(0),closed=false,wait=1000,pid=1,pingT=0,seen=0,retryT=0;
 const subs=new Set();
 const send=b=>{try{ws&&ws.readyState===1&&ws.send(b);return true}catch(e){return false}};
 const state=v=>{if(ok!==v){ok=v;o.onState&&o.onState()}};
 function open(){
  if(closed)return;
  try{ws=new WebSocket(url,['mqtt'])}catch(e){retry();return}
  ws.binaryType='arraybuffer';buf=new Uint8Array(0);
  ws.onopen=()=>{
   let flags=0x02;const body=[...str('MQTT'),4,0,0,30,...str(o.id)];
   if(o.will){flags|=0x04|0x20;body.push(...str(o.will),0,0)}
   body[7]=flags;send(pkt(0x10,body));seen=Date.now();
  };
  ws.onmessage=e=>{seen=Date.now();const d=new Uint8Array(e.data),n=new Uint8Array(buf.length+d.length);n.set(buf);n.set(d,buf.length);buf=n;parse()};
  ws.onclose=()=>{state(false);ws=null;retry()};
  ws.onerror=()=>{};
 }
 function retry(){if(closed)return;clearTimeout(retryT);retryT=setTimeout(open,wait);wait=Math.min(wait*2,15000)}
 function parse(){
  for(;;){
   if(buf.length<2)return;
   let len=0,mul=1,i=1,b;
   do{if(i>=buf.length)return;b=buf[i++];len+=(b&127)*mul;mul*=128}while(b&128);
   if(buf.length<i+len)return;
   const t=buf[0],body=buf.subarray(i,i+len);buf=buf.slice(i+len);
   const type=t>>4;
   if(type===2){if(body[1]===0){wait=1000;state(true);for(const f of subs)sub(f);o.onUp&&o.onUp()}else{try{ws.close()}catch(e){}}}
   else if(type===3){const tl=(body[0]<<8)|body[1],topic=dec.decode(body.subarray(2,2+tl));let p=2+tl;if((t>>1)&3)p+=2;o.onMsg(topic,body.slice(p),!!(t&1))}
  }
 }
 function sub(f){send(pkt(0x82,[pid>>8,pid&255,...str(f),0]));pid=pid%65000+1}
 pingT=setInterval(()=>{if(!ws)return;if(Date.now()-seen>50000){try{ws.close()}catch(e){}return}if(ok)send(new Uint8Array([0xC0,0]))},20000);
 open();
 return{get ok(){return ok},
  subscribe(f){subs.add(f);if(ok)sub(f)},
  publish(topic,payload,retain){if(!ok)return false;return send(pkt(0x30|(retain?1:0),[...str(topic),...payload]))},
  close(){closed=true;clearInterval(pingT);clearTimeout(retryT);if(ws){if(ok)send(new Uint8Array([0xE0,0]));try{ws.close()}catch(e){}}state(false)}};
}

/* table key and topic, both made from the table code */
async function keyFor(code){
 const base=await crypto.subtle.importKey('raw',enc.encode('kono-club:'+code),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:enc.encode('kono-club-table-v1'),iterations:60000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function topicFor(code){
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('kono-club-topic:'+code)));
 return'kcz1/'+[...h.slice(0,12)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function seal(key,obj){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(obj))));const o=new Uint8Array(12+ct.length);o.set(iv);o.set(ct,12);return o}
async function unseal(key,b){if(b.length<29)return null;try{return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))}catch(e){return null}}

/* the same interface the hub uses for a Claude room: set(patch), peers(), on(fn), leave() */
function mqChan(code,onState){
 const me=rnd(10),others=new Map();let mine={},seq=0,fn=()=>{},dead=false,key=null,base='',conns=[],lastPub=0,pubT=0,q=0;
 const fire=()=>{if(!q)q=setTimeout(()=>{q=0;fn()},20)};
 const up=()=>conns.some(c=>c.ok);
 async function publish(){
  pubT=0;if(dead||!key)return;lastPub=Date.now();
  const body=await seal(key,{i:me,s:++seq,t:Date.now(),p:mine});
  for(const c of conns)c.publish(base+'/p/'+me,body,true);
 }
 const soon=()=>{if(pubT)return;const w=Math.max(0,120-(Date.now()-lastPub));pubT=setTimeout(publish,w)};
 async function onMsg(topic,payload){
  const id=topic.slice(topic.lastIndexOf('/')+1);if(id===me)return;
  if(!payload.length){if(others.delete(id))fire();return}
  const m=await unseal(key,payload);if(!m||m.i!==id||typeof m.s!=='number'||!m.p||typeof m.p!=='object')return;
  if(Date.now()-(+m.t||0)>45000)return;   /* an old retained message from a page that is gone */
  const prev=others.get(id);
  if(!prev||m.s>prev.s)others.set(id,{p:m.p,s:m.s,t:Date.now()});else prev.t=Date.now();
  if(!prev||m.s>prev.s)fire();
 }
 (async()=>{
  key=await keyFor(code);base=await topicFor(code);if(dead)return;
  conns=brokers().map(u=>MQ(u,{id:'kc'+me+rnd(4),will:base+'/p/'+me,onMsg,onUp:()=>{publish();onState&&onState(true)},onState:()=>onState&&onState(up())}));
  for(const c of conns)c.subscribe(base+'/p/+');
 })();
 const tick=setInterval(()=>{
  if(dead)return;const now=Date.now();let ch=false;
  for(const[k,v]of others)if(now-v.t>15000){others.delete(k);ch=true}
  if(ch)fire();
  if(now-lastPub>4000)soon();   /* keep-alive: others drop a page they have not heard from in 15 seconds */
 },2000);
 const bye=()=>{for(const c of conns)c.publish(base+'/p/'+me,new Uint8Array(0),true)};
 addEventListener('pagehide',()=>{if(!dead)bye()});
 return{
  set(p){for(const k in p){if(p[k]==null)delete mine[k];else mine[k]=p[k]}mine=JSON.parse(JSON.stringify(mine));soon();fire()},
  peers:()=>[{id:me,me:true,p:mine}].concat([...others].map(([k,v])=>({id:k,me:false,p:v.p}))),
  on(f){fn=f},get ok(){return up()},get dead(){return dead},
  leave(){if(dead)return;dead=true;clearInterval(tick);clearTimeout(pubT);bye();setTimeout(()=>conns.forEach(c=>c.close()),400)}};
}
/* a quick check, for the status line on the home screen, that a broker can be reached */
function probe(cb){
 const urls=brokers();let done=false,n=0;const cs=[];
 urls.forEach(u=>{const c=MQ(u,{id:'kcp'+rnd(10),onMsg(){},onUp(){if(!done){done=true;cb(true)}setTimeout(()=>cs.forEach(x=>x.close()),200)},onState(){}});cs.push(c)});
 setTimeout(()=>{if(!done){done=true;cb(false);cs.forEach(c=>c.close())}},12000);
}
window.KCNet={mqChan,probe,usable:()=>typeof WebSocket==='function'&&!!(window.crypto&&crypto.subtle)};
})();
