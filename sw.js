const C='tecido-v45';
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
function chave(it){const p=it.p||{},a=it.a;if(p._g)return p._g;if(/^(salvarPedido|novaRetirada)$/.test(a)&&!p.linha)return 'novo';if(/^(pedidoFornecedor|lancarCredito|nfRegistrar|salvarCliente|excluirEmpresa)$/.test(a))return 'novo';
  if(p.aba&&p.linha)return p.aba+'|'+p.linha;if(p.linha)return a+'|'+p.linha;if(p.chave)return p.chave;if(p.cliente)return p.cliente+'|'+(p.data||'');return a}
// envia até 4 lançamentos ao mesmo tempo; os do mesmo pedido seguem na ordem
async function envia(){return (self.navigator&&navigator.locks)?navigator.locks.request('tec-fila',enviaJa):enviaJa()}
async function enviaJa(){
  // app aberto na tela: ele mesmo envia (mais rápido); aqui só avisa
  const cs=await self.clients.matchAll({type:'window'});if(cs.some(c=>c.visibilityState==='visible')){cs.forEach(c=>c.postMessage({tipo:'envia'}));return}
  const db=await idb(),itens=(await todos(db)).sort((a,b)=>String(a.id)<String(b.id)?-1:1),G={};
  itens.forEach(it=>{const k=chave(it);(G[k]=G[k]||[]).push(it)});
  const grupos=Object.values(G);let i=0,falhou=false;
  async function corre(g){for(const it of g){if(it.fora)continue;try{const res=await fetch(it.api,{method:'POST',body:JSON.stringify({pin:it.pin,action:it.a,p:Object.assign({},it.p,{_id:it.id})})});
      const r=await res.json();if(!r.ok&&/Sem conexão|ocupado|lock|timed out|timeout|too many|Exceeded maximum|Tempo limite|tempo esgotado|indispon|Service|servi[cç]o|server error|Address unavailable|try again|JSON|pattern/i.test(r.erro||'')){falhou=true;return}await apaga(db,it.id);if(!r.ok)for(const d of g)if((d.p||{})._dep===it.id){d.fora=1;await apaga(db,d.id)}await avisa({tipo:'feito',id:it.id,ok:!!r.ok,msg:r.msg,erro:r.erro,data:r.ok?r.data:null})}catch(e){falhou=true;return}}}
  await Promise.all(Array.from({length:Math.min(4,grupos.length)},async()=>{while(i<grupos.length)await corre(grupos[i++])}));
  if(falhou)throw new Error('sem rede');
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
