const C='tecido-v24';
const ARQ=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(ARQ.map(x=>new Request(x,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('tecido-')).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||/\.png$/.test(u.pathname))return;
  if(/fonts\.(googleapis|gstatic)\.com/.test(u.hostname)){e.respondWith(caches.match(e.request).then(m=>m||fetch(e.request).then(n=>{const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp));return n})));return}
  if(u.origin!==location.origin)return;
  // abre do celular na hora e atualiza por trás para a próxima vez
  const K=u.origin+u.pathname;e.respondWith(caches.match(K).then(m=>{const rede=fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(K,cp))}return r}).catch(()=>m||caches.match('index.html'));if(m){e.waitUntil(rede);return m}return rede}));
});
// envia os lançamentos guardados no celular quando a internet volta (mesmo com o app fechado)
function idb(){return new Promise((ok,er)=>{const r=indexedDB.open('tecido',1);r.onupgradeneeded=()=>r.result.createObjectStore('fila',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>er(r.error)})}
function todos(db){return new Promise((ok,er)=>{const r=db.transaction('fila').objectStore('fila').getAll();r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>er(r.error)})}
function apaga(db,id){return new Promise(ok=>{const tx=db.transaction('fila','readwrite');tx.objectStore('fila').delete(id);tx.oncomplete=ok;tx.onerror=ok})}
async function avisa(m){const cs=await self.clients.matchAll({includeUncontrolled:true,type:'window'});cs.forEach(c=>c.postMessage(m))}
async function envia(){
  const db=await idb(),itens=await todos(db);
  for(const it of itens){
    const res=await fetch(it.api,{method:'POST',body:JSON.stringify({pin:it.pin,action:it.a,p:Object.assign({},it.p,{_id:it.id})})});
    const r=await res.json();
    await apaga(db,it.id);
    await avisa({tipo:'feito',id:it.id,ok:!!r.ok,msg:r.msg,erro:r.erro,data:r.ok?r.data:null});
  }
}
self.addEventListener('sync',e=>{if(e.tag==='fila')e.waitUntil(envia())});
// avisos no celular: o servidor só "cutuca"; aqui buscamos o texto e mostramos
async function cfgSW(){try{const c=await caches.open('tec-cfg');const r=await c.match('cfg');return r?r.json():null}catch(e){return null}}
async function mostraAvisos(){
  const cfg=await cfgSW(),sub=await self.registration.pushManager.getSubscription();
  let L=[];
  try{if(cfg&&sub){const r=await (await fetch(cfg.api,{method:'POST',body:JSON.stringify({pin:cfg.pin,action:'aviso',p:{endpoint:sub.endpoint}})})).json();L=r.avisos||(r.aviso?[r.aviso]:[])}}catch(e){}
  if(!L.length)L=[{t:'Tecido',b:'Abra o app para ver as novidades.'}];
  await Promise.all(L.map((a,i)=>self.registration.showNotification(a.t,{body:a.b,tag:'tec-'+(a.tag||i),icon:'icon-192.png',badge:'icon-192.png',data:{url:'./'}})));
}
self.addEventListener('push',e=>e.waitUntil(mostraAvisos()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>x.url.includes('/tecido/'));return c?c.focus():self.clients.openWindow('./')}))});
