/* 点さがし：圏外でも開くための仕組み。アプリ本体と、見た地図・保存した地図を端末に残す */
const APP='ten-app-v2',PDF='ten-pdf-v1',TILE='ten-tile-v1',MAX=4000;
const CDN=['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css','https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
/* 線形計算書PDFを読む部品。大きいので、本体とは別に保存し、失敗しても本体は使えるようにする */
const PDFB='https://unpkg.com/pdfjs-dist@4.10.38/';
const OWN=['./','./manifest.webmanifest','./icon.png'];

self.addEventListener('install',e=>e.waitUntil(caches.open(APP)
  .then(c=>c.addAll([...OWN.map(u=>new Request(u,{cache:'reload'})),...CDN.map(u=>new Request(u,{mode:'cors'}))]))
  .then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys()
  .then(k=>Promise.all(k.filter(n=>n.startsWith('ten-')&&n!==APP&&n!==PDF&&n!==TILE).map(n=>caches.delete(n))))
  .then(()=>self.clients.claim())));

/* 端末にあればすぐ返す（電波が弱くても待たせない）。本体は裏で最新版に更新し、次回から使う */
async function app(e,key){
  const c=await caches.open(APP),hit=await c.match(key);
  const net=fetch(e.request).then(async r=>{if(r.ok&&!r.redirected)await c.put(key,r.clone());return r});
  if(hit){e.waitUntil(net.catch(()=>{}));return hit}
  return net;
}
let n=0;
async function tile(e){
  const c=await caches.open(TILE),hit=await c.match(e.request.url);
  if(hit)return hit;
  const r=await fetch(e.request.url,{mode:'cors',credentials:'omit',signal:e.request.signal});
  if(r.ok){const copy=r.clone();e.waitUntil(c.put(e.request.url,copy).then(async()=>{
    if(++n%200===0){const k=await c.keys();await Promise.all(k.slice(0,Math.max(0,k.length-MAX)).map(q=>c.delete(q)))}
  }).catch(()=>{}))}
  return r;
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),root=new URL('./',self.registration.scope);
  if(u.hostname==='cyberjapandata.gsi.go.jp')return e.respondWith(tile(e));
  if(CDN.includes(u.href))return e.respondWith(caches.match(u.href).then(h=>h||fetch(e.request)));
  if(u.href.startsWith(PDFB))return e.respondWith(caches.open(PDF).then(async c=>{
    const h=await c.match(u.href);if(h)return h;
    const r=await fetch(u.href,{mode:'cors'});if(r.ok)e.waitUntil(c.put(u.href,r.clone()));return r;
  }));
  if(u.origin!==root.origin)return;
  if(u.pathname===root.pathname||u.pathname===root.pathname+'index.html')return e.respondWith(app(e,root.href));
  if(OWN.some(o=>new URL(o,root).href===u.href))return e.respondWith(app(e,u.href));
});
