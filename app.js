/* ==========================================================
   MARTE TV - lógica do painel
   ========================================================== */

(function () {
  "use strict";

  var ATUALIZAR_A_CADA_MIN = 15;   // busca dados.json de novo
  var LARGURA = 1920, ALTURA = 1080;

  var CORES_FAIXA = {
    d31_120: "#F5C46A",
    d121_365: "#F0B24A",
    mais_1_ano: "#E58F1F",
    nunca: "#C9D3DD",
    data_futura: "#C9D3DD"
  };

  var fmt = new Intl.NumberFormat("pt-BR");
  var stage = document.getElementById("stage");
  var statusBox = document.getElementById("status");
  var statusTexto = document.getElementById("status-texto");

  /* ---------------- layout: TV x celular ---------------- */

  function ajustarLayout() {
    var w = window.innerWidth, h = window.innerHeight;
    var mobile = w < 900 || w < h;
    document.body.classList.toggle("mobile", mobile);

    if (mobile) {
      stage.style.transform = "";
      return;
    }

    var escala = Math.min(w / LARGURA, h / ALTURA);
    var sobraX = (w - LARGURA * escala) / 2;
    var sobraY = (h - ALTURA * escala) / 2;
    stage.style.transform =
      "translate(" + sobraX + "px," + sobraY + "px) scale(" + escala + ")";
  }

  window.addEventListener("resize", ajustarLayout);
  ajustarLayout();

  /* ---------------- renderização ---------------- */

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function dataBR(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    var p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() +
      "\n" + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  function barras(container, itens) {
    container.textContent = "";
    if (!itens || !itens.length) {
      container.appendChild(el("span", "vazio", "Nenhuma tratativa"));
      return;
    }
    var max = Math.max.apply(null, itens.map(function (i) { return i.qtd; })) || 1;
    itens.forEach(function (i) {
      var nome = el("span", "nome", i.nome || "(sem nome)");
      nome.title = i.nome || "";
      var trilho = el("span", "trilho");
      var barra = el("span", "barra");
      barra.style.width = "0%";
      trilho.appendChild(barra);
      trilho.appendChild(el("span", "qtd", fmt.format(i.qtd)));
      container.appendChild(nome);
      container.appendChild(trilho);
      // largura máxima 85% para sobrar espaço ao número
      requestAnimationFrame(function () {
        barra.style.width = (i.qtd / max * 85) + "%";
      });
    });
  }

  function render(d) {
    document.getElementById("v-clientes").textContent = fmt.format(d.clientes);
    var at = document.getElementById("v-atualizado");
    at.textContent = dataBR(d.atualizado_em);
    at.style.whiteSpace = "pre-line";

    document.getElementById("v-ativas").textContent = fmt.format(d.instalacoes_ativas);
    document.getElementById("v-pct").textContent =
      d.pct_saudaveis.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
    document.getElementById("v-tratativa").textContent = fmt.format(d.necessitam_tratativa);

    var faixas = document.getElementById("faixas");
    faixas.textContent = "";
    (d.faixas || []).forEach(function (f) {
      var card = el("div", "card faixa");
      card.appendChild(el("span", "rotulo", f.rotulo));
      var v = el("span", "valor", fmt.format(f.qtd));
      v.style.color = CORES_FAIXA[f.chave] || "#F1F5F9";
      card.appendChild(v);
      faixas.appendChild(card);
    });

    barras(document.getElementById("top-clientes"), d.top_clientes);
    barras(document.getElementById("top-filiais"), d.top_filiais);
  }

  /* ---------------- dados ---------------- */

  function setStatus(texto, alerta) {
    statusTexto.textContent = texto;
    statusBox.classList.toggle("alerta", !!alerta);
  }

  function horaAgora() {
    return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function carregar() {
    // "cache: no-store" + parâmetro evitam pegar versão velha do navegador/CDN
    return fetch("dados.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        var doCache = r.headers.get("X-MARTE-Cache") === "1";
        return r.json().then(function (d) { return { d: d, doCache: doCache }; });
      })
      .then(function (res) {
        render(res.d);
        if (res.doCache || !navigator.onLine) {
          setStatus("Sem conexão – exibindo últimos dados salvos", true);
        } else {
          setStatus("Verificado às " + horaAgora());
        }
      })
      .catch(function (e) {
        setStatus("Não foi possível carregar os dados (" + e.message + ")", true);
      });
  }

  carregar();
  setInterval(carregar, ATUALIZAR_A_CADA_MIN * 60 * 1000);
  window.addEventListener("online", carregar);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) carregar();
  });

  /* ---------------- tela cheia / ocioso (TV) ---------------- */

  document.getElementById("btn-tela-cheia").addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  });

  var timerOcioso;
  function atividade() {
    document.body.classList.remove("ocioso");
    clearTimeout(timerOcioso);
    timerOcioso = setTimeout(function () { document.body.classList.add("ocioso"); }, 5000);
  }
  ["mousemove", "touchstart", "keydown"].forEach(function (ev) {
    window.addEventListener(ev, atividade, { passive: true });
  });
  atividade();

  /* ---------------- PWA: instalação e service worker ---------------- */

  var pedidoInstalacao = null;
  var btnInstalar = document.getElementById("btn-instalar");

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    pedidoInstalacao = e;
    btnInstalar.hidden = false;
  });

  btnInstalar.addEventListener("click", function () {
    if (!pedidoInstalacao) return;
    pedidoInstalacao.prompt();
    pedidoInstalacao.userChoice.finally(function () {
      pedidoInstalacao = null;
      btnInstalar.hidden = true;
    });
  });

  window.addEventListener("appinstalled", function () { btnInstalar.hidden = true; });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").then(function (reg) {
        // Nova versão do app publicada: recarrega uma vez
        reg.addEventListener("updatefound", function () {
          var novo = reg.installing;
          novo && novo.addEventListener("statechange", function () {
            if (novo.state === "activated" && navigator.serviceWorker.controller) {
              location.reload();
            }
          });
        });
      }).catch(function () { /* sem SW: o painel funciona normalmente online */ });
    });
  }
})();
