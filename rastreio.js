/*
 * RASTREIO E LEADS
 * Depende de config.js. Carregado em todas as páginas.
 *
 * Rastreio:  guarda as UTMs da primeira visita, liga o Pixel da Meta e o GA4 quando
 *            os IDs estão em config.js, e dispara os eventos do funil.
 * Leads:     envia formulários (isca, lista de espera) para a planilha Google.
 */
var Rastreio = (function () {
  var cfg = (typeof CONFIG !== "undefined" && CONFIG.rastreio) || {};
  var CHAVE_UTM = "mirano_utm";

  // UTMs da primeira visita valem até o fim da sessão (primeiro toque).
  function guardaUtm() {
    try {
      var q = new URLSearchParams(location.search), utm = {};
      ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) { if (q.get(k)) utm[k] = q.get(k).slice(0, 100); });
      if (Object.keys(utm).length && !sessionStorage.getItem(CHAVE_UTM)) {
        utm.landing = location.pathname.split("/").pop() || "index.html";
        sessionStorage.setItem(CHAVE_UTM, JSON.stringify(utm));
      }
    } catch (e) {}
  }
  function utm() { try { return JSON.parse(sessionStorage.getItem(CHAVE_UTM)) || {}; } catch (e) { return {}; } }

  function carrega(src) { var s = document.createElement("script"); s.async = true; s.src = src; document.head.appendChild(s); }

  function ligaPixel(id) {
    if (!/^\d{6,20}$/.test(id)) return;
    /* Código oficial do Pixel da Meta, reduzido. */
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    carrega("https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", id);
    window.fbq("track", "PageView");
  }

  function ligaGa4(id) {
    if (!/^G-[A-Z0-9]{4,}$/.test(id)) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", id);
    carrega("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id));
  }

  /*
   * Eventos do funil, com os nomes padrão de cada ferramenta:
   *   lead          → Lead              / generate_lead
   *   checkout      → InitiateCheckout  / begin_checkout
   *   compra        → Purchase          / purchase
   * dados: { valor, itens: [{id, nome, preco}], pedido }
   */
  var NOMES = { lead: ["Lead", "generate_lead"], checkout: ["InitiateCheckout", "begin_checkout"], compra: ["Purchase", "purchase"] };
  function evento(tipo, dados) {
    dados = dados || {};
    var n = NOMES[tipo]; if (!n) return;
    var itens = dados.itens || [];
    if (window.fbq) window.fbq("track", n[0], { value: dados.valor || 0, currency: "BRL", content_ids: itens.map(function (i) { return i.id; }), content_type: "product" }, dados.pedido ? { eventID: dados.pedido } : undefined);
    if (window.gtag) window.gtag("event", n[1], { value: dados.valor || 0, currency: "BRL", transaction_id: dados.pedido, items: itens.map(function (i) { return { item_id: i.id, item_name: i.nome, price: i.preco }; }) });
    if (!window.fbq && !window.gtag && window.console) console.info("[rastreio demo]", tipo, dados);
  }

  guardaUtm();
  ligaPixel(String(cfg.metaPixel || ""));
  ligaGa4(String(cfg.ga4 || ""));

  return { evento: evento, utm: utm };
})();

var Leads = (function () {
  var url = (typeof CONFIG !== "undefined" && CONFIG.integracoes && CONFIG.integracoes.leads) || "";
  function demo() { return !url; }

  /*
   * lead: { tipo: "isca" | "espera", nome, email, whatsapp, profissao, tema }
   * Vai como text/plain para o Google Apps Script aceitar sem bloqueio de CORS.
   */
  function envia(lead) {
    var corpo = Object.assign({}, lead, Rastreio.utm(), { pagina: location.pathname.split("/").pop() || "index.html", data: new Date().toISOString() });
    Rastreio.evento("lead", {});
    if (demo()) {
      try { var l = JSON.parse(localStorage.getItem("mirano_leads_demo") || "[]"); l.push(corpo); localStorage.setItem("mirano_leads_demo", JSON.stringify(l)); } catch (e) {}
      if (window.console) console.info("[leads demo] seria enviado para a planilha:", corpo);
      return Promise.resolve({ ok: true, demo: true });
    }
    return fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); });
  }

  return { envia: envia, demo: demo };
})();
