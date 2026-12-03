/* ==========================================================
   MARTE TV - lógica do painel
   ========================================================== */

(function () {
  "use strict";

  var ATUALIZAR_A_CADA_MIN = 15;   // busca dados.json de novo
  var LARGURA = 1920, ALTURA = 1080;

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
      container.appendChild(el("span", "vazio", "Sem dados"));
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

  function pct(v) {
    return (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
  }

  function texto(id, valor) {
    document.getElementById(id).textContent = valor;
  }


  /* ---------------- gráfico: evolução anual ---------------- */

  var SVGNS = "http://www.w3.org/2000/svg";
  var ultimaEvolucao = null;

  function svgEl(tag, attrs, texto) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  // colunas = total acumulado no fim de cada ano; "+N" = novas no ano
  function grafico(container, anos) {
    container.textContent = "";
    var W = container.clientWidth, H = container.clientHeight;
    if (!W || !H) return;

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "Evolução do total de instalações por ano" });
    container.appendChild(svg);

    anos = (anos || []).filter(function (a) { return a && a.ano != null && a.total != null; });
    if (!anos.length) {
      svg.appendChild(svgEl("text", { x: W / 2, y: H / 2, "text-anchor": "middle", "class": "aviso" },
        "Sem dados de evolução nesta atualização"));
      return;
    }

    var m = { esq: 10, dir: 10, topo: 34, base: 58 };
    var pw = W - m.esq - m.dir, ph = H - m.topo - m.base;
    var max = Math.max.apply(null, anos.map(function (a) { return a.total; })) || 1;
    var slot = pw / anos.length;
    var larg = Math.min(slot * 0.62, 120);
    var anoAtual = new Date().getFullYear();
    var base = m.topo + ph;

    svg.appendChild(svgEl("line", { x1: m.esq, x2: m.esq + pw, y1: base, y2: base, "class": "grade" }));

    anos.forEach(function (a, i) {
      var cx = m.esq + slot * i + slot / 2;
      var h = Math.max(2, a.total / max * ph);
      var atual = a.ano === anoAtual;
      svg.appendChild(svgEl("rect", { x: cx - larg / 2, y: base - h, width: larg, height: h, rx: 3,
        "class": atual ? "coluna coluna-atual" : "coluna" }));
      svg.appendChild(svgEl("text", { x: cx, y: base - h - 10, "text-anchor": "middle", "class": "valor-coluna" },
        fmt.format(a.total)));
      svg.appendChild(svgEl("text", { x: cx, y: base + 24, "text-anchor": "middle", "class": "eixo-ano" },
        String(a.ano) + (atual ? "*" : "")));
      svg.appendChild(svgEl("text", { x: cx, y: base + 46, "text-anchor": "middle", "class": "novas" },
        "+" + fmt.format(a.novas)));
    });
  }

  window.addEventListener("resize", function () {
    if (ultimaEvolucao) grafico(document.getElementById("grafico-evolucao"), ultimaEvolucao);
  });

  function render(d) {
    var at = document.getElementById("v-atualizado");
    at.textContent = dataBR(d.atualizado_em);
    at.style.whiteSpace = "pre-line";

    texto("v-operacao", fmt.format(d.em_operacao || 0));
    texto("v-pct1", pct(d.pct_ate_1_dia));
    texto("v-pct7", pct(d.pct_ate_7_dias));

    texto("v-clientes", fmt.format(d.clientes || 0));
    texto("v-filiais", fmt.format(d.filiais || 0));
    texto("v-locais", fmt.format(d.locais || 0));
    texto("v-modulos", fmt.format(d.modulos || 0));

    barras(document.getElementById("top-clientes"), d.top_clientes);
    barras(document.getElementById("top-filiais"), d.top_filiais);

    ultimaEvolucao = d.evolucao_anual || [];
    grafico(document.getElementById("grafico-evolucao"), ultimaEvolucao);
  }

  /* ---------------- dados ---------------- */

  function setStatus(texto, alerta) {
    statusTexto.textContent = texto;
    statusBox.classList.toggle("alerta", !!alerta);
  }

  // "2026-12-03" do dia de hoje, no horario do aparelho
  function hojeISO(deslocDias) {
    var d = new Date();
    d.setDate(d.getDate() + (deslocDias || 0));
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  // Dados velhos: de antes de ontem, ou de ontem depois das 08:00
  // (a atualizacao do dia roda a partir das 06:20)
  function dadosAtrasados(d) {
    var ref = d.data_referencia;
    if (!ref) return false;
    if (ref < hojeISO(-1)) return true;
    return ref < hojeISO(0) && new Date().getHours() >= 8;
  }

  function dataCurta(iso) {
    var p = String(iso).split("-");
    return p.length === 3 ? p[2] + "/" + p[1] : iso;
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
        } else if (dadosAtrasados(res.d)) {
          setStatus("Dados de " + dataCurta(res.d.data_referencia) +
            " – aguardando a atualização de hoje (verificado às " + horaAgora() + ")", true);
        } else {
          setStatus("Verificado às " + horaAgora());
        }
      })
      .catch(function (e) {
        setStatus("Não foi possível carregar os dados (" + e.message + ")", true);
      })
      .then(procurarNovaVersao);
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

  // A TV fica dias sem recarregar a página; o navegador só procura uma
  // versão nova do app quando a página é aberta. Por isso, a cada busca
  // de dados (15 min) pedimos ao service worker que confira o sw.js
  // publicado. Se mudou, ele instala e a página recarrega sozinha.
  var registroSW = null;

  function procurarNovaVersao() {
    if (registroSW) registroSW.update().catch(function () { /* sem rede */ });
  }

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
        registroSW = reg;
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
