/*
 * MIRANO SETUP · WORKER DE VENDAS (Cloudflare Workers)
 *
 * Rotas:
 *   POST /checkout   o site manda o pedido; o Worker calcula o preço, guarda o pedido
 *                    e cria o link de pagamento na InfinitePay.
 *   POST /webhook    a InfinitePay avisa que o pagamento foi aprovado; o Worker confere,
 *                    manda o e-mail com os drives e grava a venda na planilha.
 *   GET  /pedido     a página de obrigado pergunta se o pedido está pago e recebe os drives.
 *
 * Variáveis (wrangler.toml) e segredos (npx wrangler secret put NOME): veja docs/sistema-de-vendas.md.
 */
import { PACOTES } from "./catalogo.js";

const API = "https://api.checkout.infinitepay.io";
const DIAS_PEDIDO = 60;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (req.method === "POST" && url.pathname === "/checkout") return json(await checkout(req, env, url), 200, cors);
      if (req.method === "POST" && url.pathname === "/webhook") return webhook(req, env, ctx);
      if (req.method === "GET" && url.pathname === "/pedido") return json(await consultaPedido(url, env, ctx), 200, cors);
      if (url.pathname === "/") return json({ ok: true, servico: "mirano-vendas" }, 200, cors);
      return json({ erro: "rota_desconhecida" }, 404, cors);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e.stack || e);
      return json({ erro: e.codigo || "erro_interno", mensagem: e.publico || "Não foi possível concluir agora. Tente de novo." }, status, cors);
    }
  }
};

/* ---------- Rotas ---------- */

async function checkout(req, env) {
  const b = await req.json().catch(() => falha(400, "json_invalido"));
  const pedido = montaPedido(b.pacotes);
  const c = b.cliente || {};
  const cliente = {
    nome: limpa(c.nome, 120), email: limpa(c.email, 160).toLowerCase(),
    telefone: String(c.telefone || "").replace(/\D/g, "").slice(0, 11), cpf: String(c.cpf || "").replace(/\D/g, "").slice(0, 11)
  };
  if (cliente.nome.split(/\s+/).length < 2) falha(400, "nome_invalido", "Confira o nome.");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(cliente.email)) falha(400, "email_invalido", "Confira o e-mail.");
  if (cliente.cpf && !cpfOk(cliente.cpf)) falha(400, "cpf_invalido", "Confira o CPF.");

  const nsu = `ms_${pedido.ids.join(".")}_${Date.now().toString(36)}${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;
  const site = env.SITE_URL.replace(/\/+$/, "");
  const corpo = {
    handle: env.INFINITEPAY_HANDLE,
    items: pedido.itens.map((i) => ({ description: i.descricao, price: i.centavos, quantity: 1 })),
    order_nsu: nsu,
    redirect_url: `${site}/obrigado.html`,              // nunca o que veio do navegador: evita redirecionamento para fora
    webhook_url: `${new URL(req.url).origin}/webhook`,
    customer: { name: cliente.nome, email: cliente.email }
  };
  if (cliente.telefone.length >= 10) corpo.customer.phone_number = "+55" + cliente.telefone;

  const r = await infinitepay("/links", corpo);
  const link = [r.url, r.link, r.checkout_url, r.payment_url, r.data && r.data.url].find((u) => typeof u === "string" && u.startsWith("https://"));
  if (!link) {
    console.error("InfinitePay /links sem URL:", JSON.stringify(r).slice(0, 500));
    falha(502, r.error || "infinitepay_sem_link", r.error === "external_checkout_not_enabled" ? "O checkout da InfinitePay ainda não foi ativado." : undefined);
  }

  await env.PEDIDOS.put(nsu, JSON.stringify({
    nsu, ids: pedido.ids, total: pedido.total, cliente, metodo: b.metodo === "card" ? "card" : "pix",
    utm: limpaObj(b.utm), status: "aguardando", criado: new Date().toISOString()
  }), { expirationTtl: DIAS_PEDIDO * 86400 });

  return { url: link, pedido: nsu };
}

async function webhook(req, env, ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.order_nsu || !b.transaction_nsu || !b.invoice_slug) return new Response("dados incompletos", { status: 400 });
  // A InfinitePay pede resposta rápida: confirmamos em segundo plano.
  ctx.waitUntil(confirma(env, { nsu: b.order_nsu, slug: b.invoice_slug, transacao: b.transaction_nsu, comprovante: b.receipt_url }).catch((e) => console.error("webhook", e.stack || e)));
  return new Response("ok", { status: 200 });
}

async function consultaPedido(url, env, ctx) {
  const nsu = url.searchParams.get("order_nsu") || "";
  const slug = url.searchParams.get("slug") || "";
  const transacao = url.searchParams.get("transaction_nsu") || "";
  const p = await lePedido(env, nsu);
  if (!p) return { status: "invalido" };
  // Já pago: só entrega os drives para quem tem a mesma transação da compra.
  if (p.status === "pago") return p.transacao === transacao ? respostaPaga(p, env) : { status: "pendente" };
  if (!slug || !transacao) return { status: "pendente" };
  const pago = await confirma(env, { nsu, slug, transacao });
  return pago ? respostaPaga(pago, env) : { status: "pendente" };
}

/* ---------- Confirmação, e-mail e planilha ---------- */

async function confirma(env, { nsu, slug, transacao, comprovante }) {
  const p = await lePedido(env, nsu);
  if (!p) return null;
  if (p.status === "pago") return p;

  const c = await infinitepay("/payment_check", { handle: env.INFINITEPAY_HANDLE, order_nsu: nsu, transaction_nsu: transacao, slug });
  if (!(c.success === true && c.paid === true && Number(c.amount) >= Math.round(p.total * 100))) return null;

  Object.assign(p, { status: "pago", transacao, slug, forma: c.capture_method || "", pagoEm: new Date().toISOString(), comprovante: comprovante || p.comprovante || "" });
  await env.PEDIDOS.put(nsu, JSON.stringify(p), { expirationTtl: 400 * 86400 }); // guarda por mais tempo depois de pago

  const drives = drivesDe(p, env);
  const [email, planilha] = await Promise.allSettled([enviaEmail(env, p, drives), registraVenda(env, p)]);
  if (email.status === "rejected") console.error("e-mail", email.reason);
  if (planilha.status === "rejected") console.error("planilha", planilha.reason);
  return p;
}

function respostaPaga(p, env) {
  const [u, d] = p.cliente.email.split("@");
  return { status: "pago", forma: p.forma, drives: drivesDe(p, env), email: u.slice(0, 2) + "•••@" + d };
}

function drivesDe(p, env) {
  let todos = {};
  try { todos = JSON.parse(env.DRIVES || "{}"); } catch (e) { console.error("DRIVES não é um JSON válido"); }
  return Object.fromEntries(p.ids.map((id) => [id, todos[id] || ""]));
}

async function enviaEmail(env, p, drives) {
  if (!env.BREVO_API_KEY) return console.log("BREVO_API_KEY vazio: e-mail não enviado para", p.nsu);
  const nomes = Object.fromEntries(PACOTES.map((x) => [x.id, x.nome]));
  const linhas = p.ids.map((id) => drives[id]
    ? `<li><b>Pacote ${html(nomes[id])}</b>: <a href="${html(drives[id])}">abrir a pasta dos takes</a></li>`
    : `<li><b>Pacote ${html(nomes[id])}</b>: o link chega em até 24 horas.</li>`).join("");
  const primeiro = html(p.cliente.nome.split(" ")[0]);
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: env.EMAIL_NOME || "Mirano Setup", email: env.EMAIL_REMETENTE },
      to: [{ email: p.cliente.email, name: p.cliente.nome }],
      subject: "Seus takes da Mirano Setup chegaram",
      htmlContent: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#10303A">
<p>Olá, ${primeiro}!</p>
<p>Seu pagamento foi confirmado. Aqui estão os seus pacotes:</p>
<ul>${linhas}</ul>
<p>Dica: salve a pasta no seu Google Drive para não perder o acesso.</p>
<p>Lembre que a licença é pessoal: os takes são para os seus perfis e não podem ser repassados. <a href="${html(env.SITE_URL)}/licenca.html">Ver a licença de uso</a>.</p>
<p>Qualquer dúvida, é só responder este e-mail.</p>
<p>Equipe Mirano Setup</p></div>`
    })
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

async function registraVenda(env, p) {
  if (!env.PLANILHA_URL) return console.log("PLANILHA_URL vazio: venda não registrada", p.nsu);
  const r = await fetch(env.PLANILHA_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      tipo: "venda", segredo: env.PLANILHA_SEGREDO, pedido: p.nsu, pacotes: p.ids.join(" + "), valor: p.total,
      forma: p.forma, nome: p.cliente.nome, email: p.cliente.email, whatsapp: p.cliente.telefone, cpf: p.cliente.cpf,
      comprovante: p.comprovante, data: p.pagoEm, ...p.utm
    })
  });
  if (!r.ok) throw new Error(`Planilha ${r.status}`);
}

/* ---------- Catálogo e utilitários ---------- */

function montaPedido(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 2) falha(400, "pacotes_invalidos");
  const principal = PACOTES.find((p) => p.id === ids[0]);
  if (!principal) falha(400, "pacote_desconhecido");
  const itens = [{ id: principal.id, descricao: `Pacote ${principal.nome} · ${principal.takes} takes 3D`, centavos: Math.round(principal.preco * 100) }];
  if (ids[1]) {
    const extra = PACOTES.find((p) => p.area === principal.area && p.id !== principal.id);
    if (!extra || extra.id !== ids[1]) falha(400, "oferta_invalida");
    itens.push({ id: extra.id, descricao: `Pacote ${extra.nome} · ${extra.takes} takes 3D (oferta)`, centavos: Math.round(extra.oferta * 100) });
  }
  return { ids: itens.map((i) => i.id), itens, total: itens.reduce((s, i) => s + i.centavos, 0) / 100 };
}

async function lePedido(env, nsu) {
  if (!/^ms_[a-z0-9.-]+_[a-z0-9]+$/.test(nsu)) return null;
  const v = await env.PEDIDOS.get(nsu);
  return v ? JSON.parse(v) : null;
}

async function infinitepay(caminho, corpo) {
  const r = await fetch(API + caminho, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  return r.json().catch(() => ({ _status: r.status }));
}

function corsHeaders(req, env) {
  const origem = req.headers.get("Origin") || "";
  const permitidas = String(env.ORIGENS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": permitidas.includes(origem) ? origem : permitidas[0] || "",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}

function cpfOk(c) {
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== +c[t]) return false;
  }
  return true;
}

const json = (obj, status, headers) => new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
const limpa = (v, max) => String(v || "").trim().slice(0, max);
const limpaObj = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => /^(utm_[a-z]+|landing)$/.test(k)).map(([k, v]) => [k, limpa(v, 100)]));
const html = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function falha(status, codigo, publico) { const e = new Error(codigo); e.status = status; e.codigo = codigo; e.publico = publico; throw e; }
