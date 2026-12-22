/*
 * PAGAMENTO (InfinitePay · Checkout Integrado)
 * Usado por checkout.html e obrigado.html. Depende de config.js e pacotes.js.
 *
 * Três modos, escolhidos pelo que estiver preenchido em config.js:
 *   demonstração  → nada preenchido. O fluxo roda na tela e nenhum pagamento é criado.
 *   direto        → só pagamento.infiniteTag. O site fala direto com a InfinitePay e os
 *                   links dos drives ficam em pacotes.js (públicos).
 *   worker        → integracoes.worker. O Cloudflare Worker cria o pagamento, guarda o pedido,
 *                   recebe o aviso da InfinitePay, manda o e-mail e só entrega os drives a quem pagou.
 */
var Pagamento = (function () {
  var cfg = {
    infiniteTag: (CONFIG.pagamento && CONFIG.pagamento.infiniteTag) || "",
    worker: ((CONFIG.integracoes && CONFIG.integracoes.worker) || "").replace(/\/+$/, ""),
    api: "https://api.checkout.infinitepay.io"
  };

  function demo() { return !cfg.infiniteTag && !cfg.worker; }
  function modo() { return cfg.worker ? "worker" : cfg.infiniteTag ? "direto" : "demo"; }
  function centavos(v) { return Math.round(v * 100); }
  function pacote(id) { return PACOTES.filter(function (p) { return p.id === id; })[0] || null; }

  /* Oferta do checkout: outro pacote da mesma área. */
  function adicionalDe(principal) {
    return PACOTES.filter(function (p) { return p.area === principal.area && p.id !== principal.id; })[0] || null;
  }

  /*
   * O pedido vai dentro do order_nsu: ms_<principal>[.<adicional>]_<aleatório>.
   * Assim a página de obrigado sabe o que foi comprado e quanto deveria ter sido pago,
   * sem precisar de servidor.
   */
  function criaNsu(principal, adicional) {
    var ids = principal.id + (adicional ? "." + adicional.id : "");
    var rnd = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return "ms_" + ids + "_" + rnd;
  }

  /* Devolve { itens: [{pacote, preco}], total } ou null se o pedido não for válido. */
  function lePedido(nsu) {
    var m = /^ms_([a-z0-9.-]+)_[a-z0-9]+$/.exec(nsu || "");
    if (!m) return null;
    var ids = m[1].split(".");
    var principal = pacote(ids[0]);
    if (!principal || ids.length > 2) return null;
    var itens = [{ pacote: principal, preco: principal.preco }];
    if (ids[1]) {
      var adicional = pacote(ids[1]);
      if (!adicional || adicional !== adicionalDe(principal)) return null;
      itens.push({ pacote: adicional, preco: precoAdicional(adicional) });
    }
    var total = itens.reduce(function (s, i) { return s + i.preco; }, 0);
    return { itens: itens, total: total };
  }

  function post(caminho, corpo, base) {
    return fetch((base || cfg.api) + caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; });
    });
  }

  /* A documentação não mostra o nome do campo com a URL, então aceitamos os mais prováveis. */
  function urlDaResposta(j) {
    var cands = [j.url, j.link, j.checkout_url, j.payment_url, j.data && j.data.url, j.data && j.data.link];
    for (var i = 0; i < cands.length; i++) if (typeof cands[i] === "string" && /^https:\/\//.test(cands[i])) return cands[i];
    return null;
  }

  /*
   * Cria o link de pagamento e devolve a URL para onde o comprador deve ir.
   * pedido: { principal, adicional (ou null), metodo ("pix" | "card"), nome, email, telefone, cpf }
   *
   * A API da InfinitePay não recebe CPF nem a forma de pagamento escolhida (escolher a forma
   * exige chave secreta, que só pode ficar num servidor). O CPF é validado na tela e fica
   * pronto para quando houver servidor (nota fiscal, antifraude).
   */
  function criaLink(pedido) {
    var nsu = criaNsu(pedido.principal, pedido.adicional);
    var obrigado = new URL("obrigado.html", location.href).href;

    if (demo()) {
      return Promise.resolve(obrigado + "?demo=1&order_nsu=" + encodeURIComponent(nsu) + "&capture_method=" + (pedido.metodo === "card" ? "credit_card" : "pix"));
    }

    // Worker: o preço é calculado lá, a partir do catálogo, e o pedido fica guardado com os dados do comprador.
    if (cfg.worker) {
      return post("/checkout", {
        pacotes: [pedido.principal.id].concat(pedido.adicional ? [pedido.adicional.id] : []),
        metodo: pedido.metodo,
        cliente: { nome: pedido.nome, email: pedido.email, telefone: (pedido.telefone || "").replace(/\D/g, ""), cpf: pedido.cpf },
        utm: typeof Rastreio !== "undefined" ? Rastreio.utm() : {},
        redirect_url: obrigado
      }, cfg.worker).then(function (j) {
        if (j.url && /^https:\/\//.test(j.url)) return j.url;
        var e = new Error(j.mensagem || "Não foi possível abrir o pagamento.");
        e.codigo = j.erro || j._status;
        throw e;
      });
    }

    var items = [{ description: "Pacote " + pedido.principal.nome + " · " + pedido.principal.takes.length + " takes 3D", price: centavos(pedido.principal.preco), quantity: 1 }];
    if (pedido.adicional) items.push({ description: "Pacote " + pedido.adicional.nome + " · " + pedido.adicional.takes.length + " takes 3D (oferta)", price: centavos(precoAdicional(pedido.adicional)), quantity: 1 });

    var corpo = { handle: cfg.infiniteTag, items: items, order_nsu: nsu, redirect_url: obrigado };
    var tel = (pedido.telefone || "").replace(/\D/g, "");
    corpo.customer = { name: pedido.nome, email: pedido.email };
    if (tel.length >= 10) corpo.customer.phone_number = "+55" + tel;

    return post("/links", corpo).then(function (j) {
      var url = urlDaResposta(j);
      if (url) return url;
      var e = new Error(j.message || "Não foi possível abrir o pagamento.");
      e.codigo = j.error || j._status;
      throw e;
    });
  }

  /*
   * Confere com a InfinitePay se o pagamento foi aprovado e se o valor bate com o pedido.
   * params: os que voltam na URL do obrigado (order_nsu, slug, transaction_nsu).
   * Devolve { status: "pago" | "pendente" | "invalido", pedido, forma, comprovante }.
   */
  function confere(params) {
    var pedido = lePedido(params.order_nsu);
    if (!pedido) return Promise.resolve({ status: "invalido" });
    var base = { pedido: pedido, forma: params.capture_method, comprovante: params.receipt_url };

    if (params.demo || demo()) return Promise.resolve(Object.assign({ status: params.demo && demo() ? "pago" : "invalido" }, base));
    if (!params.slug || !params.transaction_nsu) return Promise.resolve(Object.assign({ status: "pendente" }, base));

    // Worker: ele confere na InfinitePay e devolve os links dos drives só se estiver pago.
    if (cfg.worker) {
      var q = new URLSearchParams({ order_nsu: params.order_nsu, slug: params.slug, transaction_nsu: params.transaction_nsu });
      return fetch(cfg.worker + "/pedido?" + q).then(function (r) { return r.json(); }).then(function (j) {
        return Object.assign({}, base, { status: j.status === "pago" ? "pago" : "pendente", forma: j.forma || params.capture_method, drives: j.drives || {}, email: j.email });
      });
    }

    return post("/payment_check", {
      handle: cfg.infiniteTag,
      order_nsu: params.order_nsu,
      transaction_nsu: params.transaction_nsu,
      slug: params.slug
    }).then(function (j) {
      var pago = j.success === true && j.paid === true && Number(j.amount) >= centavos(pedido.total);
      return Object.assign({}, base, { status: pago ? "pago" : "pendente", forma: j.capture_method || params.capture_method });
    });
  }

  return { demo: demo, modo: modo, adicionalDe: adicionalDe, criaLink: criaLink, confere: confere, lePedido: lePedido };
})();
