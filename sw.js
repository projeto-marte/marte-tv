/* ==========================================================
   MARTE TV - service worker
   - Tudo: rede primeiro (sempre a versão publicada mais recente);
     sem rede, usa a última cópia salva (funciona offline)
   - Na instalação ignora o cache do navegador (cache: "reload"),
     para nunca misturar arquivos novos com antigos
   Ao alterar index.html/app.js/app.css, aumente a VERSAO.
   ========================================================== */

var VERSAO = "marte-tv-v4";

var ARQUIVOS_APP = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "manifest.webmanifest",
  "img/marte.png",
  "img/simova.png",
  "img/favicon.png",
  "img/icon-192.png",
  "img/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(VERSAO)
      .then(function (cache) {
        return cache.addAll(ARQUIVOS_APP.map(function (u) {
          return new Request(u, { cache: "reload" });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes
        .filter(function (n) { return n !== VERSAO; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // ---- dados.json: rede primeiro, cópia salva como reserva ----
  if (url.pathname.endsWith("/dados.json")) {
    var chave = new Request(url.origin + url.pathname);

    event.respondWith(
      fetch(req).then(function (resp) {
        if (resp.ok) {
          var copia = resp.clone();
          caches.open(VERSAO).then(function (c) { c.put(chave, copia); });
        }
        return resp;
      }).catch(function () {
        return caches.match(chave).then(function (salvo) {
          if (!salvo) throw new Error("offline e sem dados salvos");
          // marca a resposta para o app avisar que é dado em cache
          return salvo.text().then(function (corpo) {
            return new Response(corpo, {
              headers: { "Content-Type": "application/json", "X-MARTE-Cache": "1" }
            });
          });
        });
      })
    );
    return;
  }

  // ---- demais arquivos: rede primeiro, cópia salva como reserva ----
  event.respondWith(
    fetch(req.url, { cache: "no-cache" }).then(function (resp) {
      if (resp.ok) {
        var copia = resp.clone();
        caches.open(VERSAO).then(function (c) { c.put(req, copia); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (salvo) {
        return salvo || Response.error();
      });
    })
  );
});
