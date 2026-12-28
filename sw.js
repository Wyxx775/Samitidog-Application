var C='samitidog-v27',F=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(F)}))});
self.addEventListener('message',function(e){if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x.indexOf('samitidog-')==0&&x!=C}).map(function(x){return caches.delete(x)}))}));self.clients.claim()});
/* Fichiers de l'appli : Internet d'abord (les mises à jour arrivent), copie locale hors connexion. */
self.addEventListener('fetch',function(e){if(e.request.method!='GET')return;var u=new URL(e.request.url),own=u.origin==location.origin,font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);if(!own&&!font)return;
function net(){return fetch(e.request,own?{cache:'no-cache'}:undefined).then(function(r){if(r.ok){var cp=r.clone();caches.open(C).then(function(c){c.put(e.request,cp)})}return r})}
e.respondWith(own?net().catch(function(){return caches.match(e.request)}):caches.match(e.request).then(function(h){return h||net()}))});
