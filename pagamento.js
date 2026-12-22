/*
 * PAGAMENTO (InfinitePay · Checkout Integrado)
 * Usado por checkout.html e obrigado.html. Depende de pacotes.js.
 *
 * Para ligar os pagamentos de verdade:
 *   1. No app ou site da InfinitePay, ative o "Checkout" (Configurações > Checkout externo).
 *   2. Coloque sua InfiniteTag abaixo, sem o "$".
 *   3. Preencha o campo "drive" de cada pacote em pacotes.js.
 *
 * Com infiniteTag vazio o site fica em modo demonstração: o fluxo funciona,
 * mas nenhum pagamento é criado.
 */
var PAGAMENTO_CONFIG = {
  infiniteTag: "",
  api: "https://api.checkout.infinitepay.io"
};

var Pagamento = (function () {
  var cfg = PAGAMENTO_CONFIG;

  function demo() { return !cfg.infiniteTag; }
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

  function post(caminho, corpo) {
    return fetch(cfg.api + caminho, {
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

    if (params.demo) return Promise.resolve(Object.assign({ status: demo() ? "pago" : "invalido" }, base));
    if (!params.slug || !params.transaction_nsu) return Promise.resolve(Object.assign({ status: "pendente" }, base));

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

  return { demo: demo, adicionalDe: adicionalDe, criaLink: criaLink, confere: confere, lePedido: lePedido };
})();
