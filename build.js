#!/usr/bin/env node
/*
 * GERADOR DO SITE DA MIRANO SETUP
 *
 * Uso:   node build.js
 *        SITE_URL=https://seudominio.com.br node build.js
 *
 * Lê:    src/index.html (modelo), config.js (empresa e integrações), pacotes.js (catálogo), ilustracoes.js (desenhos)
 * Gera:  index.html, pacotes/<id>.html, gratis.html, termos.html, privacidade.html, licenca.html,
 *        sitemap.xml, robots.txt, site.webmanifest
 *
 * Edite sempre src/index.html e pacotes.js, nunca o index.html gerado.
 * Rode este script de novo depois de qualquer mudança.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// Domínio final do site, sem barra no fim. É usado no Google, no sitemap e nos links de compartilhamento.
const SITE_URL = (process.env.SITE_URL || "https://delgado95.github.io/mirano-setup").replace(/\/+$/, "");
const MARCA = "Mirano Setup";
const OG_IMAGE = SITE_URL + "/assets/og-image.png";

const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), s); console.log("  gerado  " + f); };

// Carrega os dados do catálogo e das ilustrações
const ctx = { document: { querySelectorAll: () => [] } };
vm.createContext(ctx);
for (const f of ["config.js", "pacotes.js", "ilustracoes.js"]) vm.runInContext(read(f), ctx, { filename: f });
const { AREAS, PACOTES, ilustra } = ctx;
// "const" no topo de um script não vira propriedade do contexto; "var" vira. config.js usa var.
const CONFIG = ctx.CONFIG || { empresa: {}, integracoes: {} };
const EMP = CONFIG.empresa || {};

// Utilitários
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/ /g, " ");
const minusc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const hoje = new Date().toISOString().slice(0, 10);
const jsonld = (obj) => '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, "\\u003c") + "</script>";
const PLAY = '<svg aria-hidden="true"><use href="#i-play"/></svg>';
const urlPacote = (p) => `${SITE_URL}/pacotes/${p.id}.html`;
// Take em loop, sem som. base = "" na página inicial, "../" dentro de /pacotes
// Vídeo exemplo: um profissional narrando com os takes do pacote entrando por cima (assets/exemplos).
const telefone = (p, base) => `<figure class="phone">
        <div class="tela"><video src="${base}assets/exemplos/${p.exemplo}.mp4" poster="${base}assets/exemplos/${p.exemplo}.jpg" controls playsinline preload="none" aria-label="Vídeo exemplo com takes do pacote ${esc(p.nome)}"></video></div>
        <figcaption>Pacote ${esc(p.nome)}</figcaption>
      </figure>`;
const demo = (lista, base, titulo, colado) => !lista.length ? "" : `<section class="band" id="exemplo" aria-labelledby="demo-t"${colado ? ' style="padding-top:0"' : ""}>
  <div class="wrap demo">
    <div class="demo-copy">
      <span class="label">Exemplo de uso</span>
      <h2 id="demo-t">${titulo}</h2>
      <p class="lead">O profissional explica com a própria voz e o take 3D entra na hora em que ele fala do assunto. Dá para fazer no celular, em poucos minutos.</p>
      <ol>
        <li><span><strong>Grave a sua fala</strong> com o celular, como você explicaria no consultório.</span></li>
        <li><span><strong>Coloque o take</strong> no trecho em que você fala da estrutura ou do procedimento. Ele pode ocupar a tela toda ou ficar atrás de você.</span></li>
        <li><span><strong>Legende e poste</strong> no Reels, no TikTok ou no Shorts.</span></li>
      </ol>
      <p class="demo-nota">Exemplo ilustrativo: o profissional é uma animação e a voz é sintética. Os takes são os mesmos que vêm no pacote.</p>
    </div>
    <div class="demo-vids">
      ${lista.map((p) => telefone(p, base)).join("\n      ")}
    </div>
  </div>
</section>`;

// Dentro de "Como funciona" na página inicial: o exemplo pronto, logo depois dos 3 passos.
const demoComo = (lista) => !lista.length ? "" : `    <div class="demo demo-como" id="exemplo">
      <div class="demo-copy">
        <span class="label">Exemplo de uso</span>
        <h3>Veja como fica no vídeo do profissional</h3>
        <p class="lead">O profissional explica com a própria voz e o take 3D entra na hora em que ele fala do assunto. O take pode ocupar a tela toda ou ficar atrás de você, e o vídeo sai pronto para o Reels, o TikTok ou o Shorts.</p>
        <p class="demo-nota">Exemplo ilustrativo: o profissional é uma animação e a voz é sintética. Os takes são os mesmos que vêm no pacote.</p>
      </div>
      <div class="demo-vids">
        ${lista.map((p) => telefone(p, "")).join("\n        ")}
      </div>
    </div>
`;

const vid = (nome, base, cls) => `<video class="${cls || "vid"}" src="${base}assets/takes/${nome}.mp4" poster="${base}assets/takes/${nome}.jpg" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>`;
const nTakes = (p) => p.takes.length;

// Dado da empresa, ou um marcador visível enquanto não for preenchido em config.js
const emp = (campo, rotulo) => EMP[campo] ? esc(EMP[campo]) : `<mark class="todo">${esc(rotulo)}</mark>`;
const waNum = String(EMP.whatsapp || "").replace(/\D/g, "");
const waLink = (msg) => waNum ? `https://wa.me/55${waNum}?text=${encodeURIComponent(msg)}` : "";
const contatoHtml = () => [EMP.email ? `<a href="mailto:${esc(EMP.email)}">${esc(EMP.email)}</a>` : "", waNum ? `<a href="${waLink("Olá! Vim pelo site da Mirano Setup.")}" target="_blank" rel="noopener">WhatsApp</a>` : ""].filter(Boolean).join(" · ") || emp("email", "e-mail de suporte");

const rodape = (base) => `<footer class="band">
  <div class="wrap">
    <a class="brand" href="${base}index.html" aria-label="${MARCA}, página inicial"><svg aria-hidden="true"><use href="#logo"/></svg><span class="wordmark"><b>MIRANO</b><span>SETUP</span></span></a>
    <nav class="foot-links" aria-label="Institucional">
      <a href="${base}gratis.html">Takes grátis</a>
      <a href="${base}termos.html">Termos de uso</a>
      <a href="${base}privacidade.html">Privacidade</a>
      <a href="${base}licenca.html">Licença de uso</a>
    </nav>
    <p class="foot-id">© ${new Date().getFullYear()} ${MARCA} · ${emp("nome", "nome ou razão social")} · ${emp("documento", "CPF ou CNPJ")} · ${emp("cidade", "cidade")} · ${contatoHtml()}</p>
  </div>
</footer>${waNum ? `
<a class="wa-float" href="${waLink("Olá! Tenho uma dúvida sobre os pacotes da Mirano Setup.")}" target="_blank" rel="noopener" aria-label="Falar no WhatsApp"><svg aria-hidden="true"><use href="#i-wa"/></svg></a>` : ""}`;

const scripts = (base, extra) => [`<script src="${base}config.js"></script>`, `<script src="${base}rastreio.js"></script>`, `<script src="${base}captura.js" defer></script>`].concat(extra || []).join("\n");
const descPacote = (p) => `${nTakes(p)} animações 3D de ${minusc(p.nome)} para ${AREAS[p.area].publico}. Takes de 8 segundos em 9:16, sem texto e sem áudio, para você explicar com a sua voz. Pagamento único de ${brl(p.preco)}.`;

// Confere o catálogo antes de gerar
const ids = new Set();
for (const p of PACOTES) {
  if (!Array.isArray(p.takes) || !p.takes.length) throw new Error(`o pacote "${p.id}" precisa da lista de takes`);
  if (p.exemplo && !fs.existsSync(path.join(ROOT, "assets/exemplos", p.exemplo + ".mp4"))) throw new Error(`vídeo exemplo não encontrado: assets/exemplos/${p.exemplo}.mp4`);
  for (const v of [p.capa].concat(p.amostras || [])) if (!fs.existsSync(path.join(ROOT, "assets/takes", v + ".mp4"))) throw new Error(`take de amostra não encontrado: assets/takes/${v}.mp4`);
  if (!/^[a-z0-9-]+$/.test(p.id)) throw new Error(`id inválido em pacotes.js: "${p.id}". Use só letras minúsculas, números e hífen.`);
  if (ids.has(p.id)) throw new Error(`id repetido em pacotes.js: "${p.id}"`);
  if (!AREAS[p.area]) throw new Error(`área desconhecida "${p.area}" no pacote "${p.id}"`);
  ids.add(p.id);
}

// Card de pacote. base = "" na página inicial, "../" dentro de /pacotes
function card(p, base) {
  const a = AREAS[p.area];
  const i = PACOTES.indexOf(p);
  const buy = p.link
    ? `<a class="btn btn-gold" href="${esc(p.link)}" target="_blank" rel="noopener" aria-label="Comprar pacote ${esc(p.nome)}">Comprar</a>`
    : `<a class="btn btn-gold" href="${base}checkout.html#${p.id}" rel="nofollow" aria-label="Comprar pacote ${esc(p.nome)}">Comprar</a>`;
  return `      <article class="pack" data-area="${p.area}" data-busca="${esc(norm([p.nome, a.nome, a.publico].concat(p.takes).join(" ")))}">
        <div class="pack-cover ${i % 2 ? "art-alt" : "art"}">${vid(p.capa, base, "vid-bg")}<i class="shade" aria-hidden="true"></i><span class="area">${esc(a.nome)}</span><span class="count">${nTakes(p)} takes 3D</span><h3><a href="${base}pacotes/${p.id}.html">${esc(p.nome)}</a></h3></div>
        <div class="pack-body">
          <ul class="samples">${p.takes.slice(0, 3).map((e) => `<li>${PLAY}${esc(e)}</li>`).join("")}<li>${PLAY}e mais ${nTakes(p) - 3} takes</li></ul>
          <div class="pack-foot"><div class="pack-price"><small>pagamento único</small><strong>${brl(p.preco)}</strong></div>${buy}</div>
        </div>
      </article>`;
}

function seoTags({ title, description, url, type }) {
  return [
    `<link rel="canonical" href="${url}">`,
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:type" content="${type || "website"}">`,
    `<meta property="og:site_name" content="${MARCA}">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${OG_IMAGE}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${MARCA}: animações 3D de anatomia para profissionais de saúde">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${OG_IMAGE}">`
  ].join("\n");
}

const organizacao = {
  "@type": "Organization",
  "@id": SITE_URL + "/#organizacao",
  name: MARCA,
  url: SITE_URL + "/",
  logo: SITE_URL + "/assets/icon-512.png"
};

const produto = (p) => ({
  "@type": "Product",
  "@id": urlPacote(p) + "#produto",
  name: `Pacote ${p.nome}: ${nTakes(p)} takes 3D`,
  description: descPacote(p),
  image: OG_IMAGE,
  category: AREAS[p.area].nome,
  brand: { "@id": organizacao["@id"] },
  offers: {
    "@type": "Offer",
    url: urlPacote(p),
    price: p.preco.toFixed(2),
    priceCurrency: "BRL",
    availability: "https://schema.org/InStock"
  }
});

// ---------- Página inicial ----------
const src = read("src/index.html");
const title = (src.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
const description = (src.match(/<meta name="description" content="([^"]*)"/) || [])[1];

// Perguntas frequentes direto do HTML, para o FAQ estruturado
const faq = [...src.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => ({
  "@type": "Question",
  name: m[1].trim(),
  acceptedAnswer: { "@type": "Answer", text: m[2].trim() }
}));

const areasUsadas = Object.keys(AREAS).filter((k) => PACOTES.some((p) => p.area === k));

const filtros = ['<button class="filter" type="button" data-area="todas" aria-pressed="true">Todos</button>']
  .concat(areasUsadas.map((k) => `<button class="filter" type="button" data-area="${k}" aria-pressed="false">${esc(AREAS[k].nome)}</button>`))
  .join("");

const publico = areasUsadas.map((k) => {
  const a = AREAS[k];
  const lista = PACOTES.filter((p) => p.area === k);
  const quem = a.publico.charAt(0).toUpperCase() + a.publico.slice(1);
  return `      <div class="who-item">
        <h3>${esc(quem)}</h3>
        <p>Animações de ${esc(a.nome.toLowerCase())} para mostrar ao paciente o que você explica no consultório, com a sua voz.</p>
        <nav aria-label="Pacotes de ${esc(a.nome)}">${lista.map((p) => `<a href="pacotes/${p.id}.html">${esc(p.nome)}</a>`).join("")}</nav>
      </div>`;
}).join("\n");

const indexLd = jsonld({
  "@context": "https://schema.org",
  "@graph": [
    organizacao,
    { "@type": "WebSite", "@id": SITE_URL + "/#site", url: SITE_URL + "/", name: MARCA, inLanguage: "pt-BR", publisher: { "@id": organizacao["@id"] } },
    {
      "@type": "ItemList",
      name: "Pacotes de takes 3D",
      itemListElement: PACOTES.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: urlPacote(p), name: `Pacote ${p.nome}` }))
    },
    { "@type": "FAQPage", mainEntity: faq }
  ]
});

let index = src
  .replace("{{SEO}}", seoTags({ title, description, url: SITE_URL + "/" }) + "\n" + indexLd)
  .replace("{{PRECO_MIN}}", brl(Math.min(...PACOTES.map((p) => p.preco))))
  .replace(/\{\{TOTAL_TAKES\}\}/g, String(PACOTES.reduce((s, p) => s + nTakes(p), 0)))
  .replace("{{EM_BREVE}}", (ctx.EM_BREVE || []).map((t) => `<span>${esc(t)}</span>`).join(""))
  .replace("{{EM_BREVE_OPCOES}}", (ctx.EM_BREVE || []).map((t) => `<option>${esc(t)}</option>`).join(""))
  .replace("{{EXEMPLOS}}", () => demoComo(PACOTES.filter((p) => p.exemplo)))
  .replace("{{RODAPE}}", () => rodape(""))
  .replace("{{SCRIPTS}}", () => scripts(""))
  // Takes marcados com data-take="nome" viram vídeo em loop
  .replace(/(<[^>]*?)\sdata-take="([^"]+)"([^>]*>)/g, (m, a, nome, b) => a + b + vid(nome, "", "vid-bg") + '<i class="shade" aria-hidden="true"></i>')
  .replace("{{FILTROS_OCULTO}}", areasUsadas.length > 1 ? "" : " hidden")
  .replace("{{FILTROS}}", filtros)
  .replace("{{CATALOGO}}", PACOTES.map((p) => card(p, "")).join("\n"))
  .replace("{{PUBLICO}}", publico)
  // Desenhos dos elementos marcados com data-ilu="id"
  .replace(/(<[^>]*?)\sdata-ilu="([^"]+)"([^>]*>)/g, (m, a, id, b) => a + b + ilustra(id, "ilu"));

const sobrou = index.match(/\{\{[A-Z_]+\}\}/);
if (sobrou) throw new Error("Marcador não preenchido em src/index.html: " + sobrou[0]);

index = "<!-- Arquivo gerado por build.js a partir de src/index.html. Não edite aqui. -->\n" + index;
write("index.html", index);

// ---------- Páginas dos pacotes ----------
const estilo = src.match(/<style>[\s\S]*?<\/style>/)[0];
const sprite = src.match(/<svg width="0" height="0"[\s\S]*?\n<\/svg>/)[0];

const estiloPacote = `<style>
.crumbs { display: flex; flex-wrap: wrap; gap: 8px; color: var(--muted); font-size: .9rem; margin: 0 0 28px; padding: 0; list-style: none; }
.crumbs li + li::before { content: "/"; margin-right: 8px; color: var(--line-2); }
.crumbs a { text-decoration: none; }
.crumbs a:hover { color: var(--fg); }
.pk-hero .wrap { display: grid; grid-template-columns: 1.1fr .9fr; gap: 48px; align-items: center; }
.pk-copy { display: grid; gap: 22px; min-width: 0; }
.pk-cover { position: relative; border-radius: 20px; border: 1px solid var(--line-2); min-height: 380px; overflow: hidden; display: grid; place-items: center; }
.pk-cover .ilu { width: min(240px, 70%); height: auto; aspect-ratio: 1; color: var(--gold-hi); }
.pk-cover .count { z-index: 1; position: absolute; left: 20px; top: 18px; font-size: .8rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--gold-hi); }
.pk-cover .dur { z-index: 1; position: absolute; right: 20px; bottom: 18px; font-size: .9rem; color: #D5DCDF; }
.ex-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.ex-list li { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 20px; display: grid; gap: 8px; }
.ex-list li span { color: var(--gold); font-weight: 700; font-size: .85rem; font-variant-numeric: tabular-nums; }
.ex-list li strong { font-size: 1.05rem; line-height: 1.3; }
.ex-more { margin-top: 14px; color: var(--muted); }
.inside > div { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 20px; display: grid; gap: 6px; align-content: start; }
.inside > div strong { font-size: 2rem; line-height: 1; letter-spacing: -0.02em; }
.inside > div span { color: var(--muted); font-size: .93rem; }
.am-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; max-width: 760px; }
.am { position: relative; aspect-ratio: 9 / 16; border-radius: 14px; overflow: hidden; border: 1px solid var(--line-2); background: var(--panel); }
.pk-cover { aspect-ratio: 9 / 16; max-width: 340px; min-height: 0 !important; justify-self: center; width: 100%; }
@media (max-width: 900px) { .pk-hero .wrap { grid-template-columns: 1fr; } .am-list { gap: 8px; } .ex-list { grid-template-columns: 1fr; } }
</style>`;

const cabecalho = (base) => `<header class="band">
  <div class="wrap">
    <a class="brand" href="${base}index.html" aria-label="${MARCA}, página inicial">
      <svg aria-hidden="true"><use href="#logo"/></svg>
      <span class="wordmark"><b>MIRANO</b><span>SETUP</span></span>
    </a>
    <nav class="main" aria-label="Seções">
      <a href="${base}index.html#pacotes">Pacotes</a>
      <a href="${base}index.html#para-quem">Para quem é</a>
      <a href="${base}index.html#duvidas">Dúvidas</a>
    </nav>
    <a class="btn btn-gold" href="${base}index.html#pacotes">Ver pacotes</a>
  </div>
</header>`;



for (const p of PACOTES) {
  const a = AREAS[p.area];
  const t = `Pacote ${p.nome}: ${nTakes(p)} animações 3D para explicar com a sua voz | ${MARCA}`;
  const d = descPacote(p);
  const url = urlPacote(p);
  const mesmos = PACOTES.filter((x) => x.area === p.area && x.id !== p.id);
  const relacionados = (mesmos.length ? mesmos : PACOTES.filter((x) => x.id !== p.id)).slice(0, 3);
  const buy = p.link
    ? `<a class="btn btn-gold" href="${esc(p.link)}" target="_blank" rel="noopener">Comprar por ${brl(p.preco)}</a>`
    : `<a class="btn btn-gold" href="../checkout.html#${p.id}" rel="nofollow">Comprar por ${brl(p.preco)}</a>`;

  const ld = jsonld({
    "@context": "https://schema.org",
    "@graph": [
      organizacao,
      produto(p),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: SITE_URL + "/" },
          { "@type": "ListItem", position: 2, name: a.nome, item: SITE_URL + "/#pacotes" },
          { "@type": "ListItem", position: 3, name: `Pacote ${p.nome}`, item: url }
        ]
      }
    ]
  });

  const html = `<!doctype html>
<!-- Arquivo gerado por build.js. Não edite aqui: mude pacotes.js e rode node build.js. -->
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(t)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="${esc(d)}">
${seoTags({ title: t, description: d, url, type: "product" })}
${ld}
<meta name="theme-color" content="#0F3942">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="icon" href="../assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
<link rel="manifest" href="../site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700;800&display=swap">
${estilo}
${estiloPacote}
</head>
<body>
${sprite}

${cabecalho("../")}

<main>
<section class="band hero pk-hero">
  <div class="wrap">
    <div class="pk-copy">
      <nav aria-label="Você está em">
        <ol class="crumbs">
          <li><a href="../index.html">Início</a></li>
          <li><a href="../index.html#pacotes">${esc(a.nome)}</a></li>
          <li aria-current="page">${esc(p.nome)}</li>
        </ol>
      </nav>
      <span class="label">${esc(a.nome)} · ${nTakes(p)} takes 3D</span>
      <h1>Pacote ${esc(p.nome)}: <span class="gold">${nTakes(p)} animações 3D para explicar com a sua voz</span></h1>
      <p class="lead">Takes de anatomia e procedimentos de ${esc(minusc(p.nome))} para ${esc(a.publico)}. Você grava a explicação, coloca o take por baixo e o paciente vê o que você está falando.</p>
      <div class="buy-row">${buy}</div>
      <div class="facts">
        <span><svg aria-hidden="true"><use href="#i-check"/></svg>Vertical 9:16</span>
        <span><svg aria-hidden="true"><use href="#i-check"/></svg>Sem texto e sem áudio</span>
        <span><svg aria-hidden="true"><use href="#i-check"/></svg>Sem marca d'água</span>
        <span><svg aria-hidden="true"><use href="#i-check"/></svg>Garantia de 7 dias</span>
      </div>
    </div>
    <div class="pk-cover ${PACOTES.indexOf(p) % 2 ? "art-alt" : "art"}" aria-hidden="true">
      ${vid(p.capa, "../", "vid-bg")}<i class="shade" aria-hidden="true"></i>
      <span class="count">${nTakes(p)} takes 3D</span>
      <span class="dur">8 segundos cada</span>
    </div>
  </div>
</section>

${p.exemplo ? demo([p], "../", "Veja os takes de " + esc(minusc(p.nome)) + " num vídeo pronto", true) : ""}

<section class="band" aria-labelledby="ex-t" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head">
      <h2 id="ex-t">Veja alguns takes do pacote ${esc(p.nome)}</h2>
    </div>
    <div class="am-list">
${(p.amostras || []).map((v) => `      <div class="am">${vid(v, "../", "vid-bg")}</div>`).join("\n")}
    </div>
    <div class="sec-head" style="margin-top:48px"><h2>Todos os ${nTakes(p)} takes</h2></div>
    <ul class="ex-list">
${p.takes.map((e, i) => `      <li><span>Take ${String(i + 1).padStart(2, "0")}</span><strong>${esc(e)}</strong></li>`).join("\n")}
    </ul>
    <p class="ex-more">Amostras em baixa resolução. No pacote, os arquivos vêm em 720p.</p>
  </div>
</section>

<section class="band" aria-labelledby="in-t" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head"><h2 id="in-t">O que vem no pacote</h2></div>
    <div class="inside">
      <div><strong>${nTakes(p)}</strong><span>takes 3D de ${esc(minusc(p.nome))}, um assunto em cada</span></div>
      <div><strong>9:16</strong><span>formato vertical para Reels, TikTok e Shorts</span></div>
      <div><strong>8s</strong><span>por take, em MP4 720p, para juntar no CapCut ou no editor que você usa</span></div>
      <div><strong>0</strong><span>texto, áudio ou marca d'água: o vídeo fica com a sua cara</span></div>
    </div>
  </div>
</section>

<section class="band" aria-labelledby="rel-t" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head"><h2 id="rel-t">${mesmos.length ? "Outros pacotes de " + esc(a.nome) : "Outros pacotes"}</h2></div>
    <div class="packs">
${relacionados.map((x) => card(x, "../")).join("\n")}
    </div>
  </div>
</section>
</main>

${rodape("../")}
${scripts("../")}
</body>
</html>
`;
  write(`pacotes/${p.id}.html`, html);
}

// Remove páginas de pacotes que saíram do catálogo
const dirPac = path.join(ROOT, "pacotes");
for (const f of fs.readdirSync(dirPac)) {
  if (f.endsWith(".html") && !ids.has(f.slice(0, -5))) { fs.unlinkSync(path.join(dirPac, f)); console.log("  removido pacotes/" + f); }
}

// ---------- Páginas simples: isca, termos, privacidade, licença ----------
function pagina({ arquivo, titulo, descricao, corpo, indexar = true, extraScripts = [] }) {
  const url = `${SITE_URL}/${arquivo}`;
  write(arquivo, `<!doctype html>
<!-- Arquivo gerado por build.js. Não edite aqui: mude build.js ou config.js e rode node build.js. -->
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)} | ${MARCA}</title>
<meta name="description" content="${esc(descricao)}">
${indexar ? seoTags({ title: `${titulo} | ${MARCA}`, description: descricao, url }) : '<meta name="robots" content="noindex, follow">'}
<meta name="theme-color" content="#0F3942">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@300;400;500;600;700;800&display=swap">
${estilo}
${estiloPacote}
</head>
<body>
${sprite}
${cabecalho("")}
<main>
${corpo}
</main>
${rodape("")}
${scripts("", extraScripts)}
</body>
</html>
`);
}

const atualizado = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const vendedor = `${emp("nome", "nome ou razão social")}, ${emp("documento", "CPF ou CNPJ")}, com sede em ${emp("cidade", "cidade")}`;
const canal = contatoHtml();
const listaPacotes = PACOTES.map((p) => `Pacote ${esc(p.nome)}`).join(" e ");

// Isca: 3 takes grátis em troca de contato. Os takes liberados são as amostras do tema escolhido.
const iscaTakes = Object.fromEntries(PACOTES.map((p) => [p.id, (p.amostras || []).slice(0, 3)]));
pagina({
  arquivo: "gratis.html",
  titulo: "3 takes 3D grátis para testar no seu perfil",
  descricao: `Baixe 3 animações 3D de ${PACOTES.map((p) => minusc(p.nome)).join(" ou ")} sem texto e sem áudio para gravar com a sua voz e postar. Grátis para ${AREAS[PACOTES[0].area].publico}.`,
  corpo: `<section class="band pk-hero">
  <div class="wrap">
    <div class="pk-copy">
      <span class="label">Grátis</span>
      <h1>3 takes 3D para você testar <span class="gold">no seu perfil.</span></h1>
      <p class="lead">Escolha o tema, deixe seu contato e baixe na hora. Grave a sua explicação por cima e poste. Se gostar, o pacote completo está aqui no site.</p>
      <form class="cap-form" id="isca" data-lead="isca" novalidate>
        <div class="cf-row cf-hide">
          <div class="cf-field"><label for="isca-nome">Nome completo</label><input id="isca-nome" name="nome" autocomplete="name" placeholder="Seu nome"></div>
          <div class="cf-field"><label for="isca-email">E-mail</label><input id="isca-email" name="email" type="email" autocomplete="email" placeholder="voce@email.com"></div>
        </div>
        <div class="cf-row cf-hide">
          <div class="cf-field"><label for="isca-wa">WhatsApp</label><input id="isca-wa" name="whatsapp" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" required></div>
          <div class="cf-field"><label for="isca-prof">Você é</label><select id="isca-prof" name="profissao"><option value="">Escolha</option><option>Ortopedista</option><option>Fisioterapeuta</option><option>Cirurgião de mão</option><option>Educador físico</option><option>Social media ou agência</option><option>Outro</option></select></div>
        </div>
        <div class="cf-field cf-hide"><label for="isca-tema">Tema dos takes</label><select id="isca-tema" name="tema"><option value="">Escolha</option>${PACOTES.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}</select></div>
        <button class="btn btn-gold cf-hide" type="submit">Quero meus 3 takes ${PLAY}</button>
        <p class="cf-note cf-hide">Usamos seu contato para enviar os takes e novidades da ${MARCA}. Veja a <a href="privacidade.html">política de privacidade</a>.</p>
        <p class="cf-ok" data-ok hidden>Pronto! Seus takes estão logo abaixo.</p>
        <p class="cf-fail" hidden>Não deu para enviar agora. Tente de novo em instantes.</p>
      </form>
    </div>
    <div class="pk-cover art">${vid(PACOTES[0].capa, "", "vid-bg")}<i class="shade" aria-hidden="true"></i><span class="count">Amostra grátis</span></div>
  </div>
</section>

<section class="band" id="downloads" aria-labelledby="dl-t" hidden>
  <div class="wrap">
    <div class="sec-head"><h2 id="dl-t">Seus takes</h2><p class="lead">Toque em baixar em cada um. No celular, abra e salve o vídeo.</p></div>
    <div class="am-list" id="dl-list"></div>
    <p style="margin-top:28px"><a class="btn btn-gold" id="dl-pack" href="index.html#pacotes">Ver o pacote completo</a></p>
  </div>
</section>`,
  extraScripts: [`<script>
(function () {
  var TAKES = ${JSON.stringify(iscaTakes)};
  var form = document.getElementById("isca");
  form.addEventListener("mirano:lead", function (e) {
    var tema = e.detail.tema, lista = TAKES[tema] || [];
    document.getElementById("dl-list").innerHTML = lista.map(function (n) {
      return '<div class="am"><video class="vid-bg" src="assets/takes/' + n + '.mp4" poster="assets/takes/' + n + '.jpg" autoplay muted loop playsinline></video>'
        + '<a class="btn btn-gold" style="position:absolute;left:10px;right:10px;bottom:10px;padding:10px" href="assets/takes/' + n + '.mp4" download>Baixar</a></div>';
    }).join("");
    document.getElementById("dl-pack").href = "pacotes/" + tema + ".html";
    var sec = document.getElementById("downloads");
    sec.hidden = false;
    sec.scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();
</script>`]
});

const legal = (h1, corpo) => `<section class="band"><div class="wrap legal">
  <h1>${h1}</h1>
  <p class="upd">Atualizado em ${atualizado}.</p>
${corpo}
</div></section>`;

pagina({
  arquivo: "termos.html",
  titulo: "Termos de uso",
  descricao: `Termos de uso e de compra dos pacotes de takes 3D da ${MARCA}.`,
  corpo: legal("Termos de uso", `
  <p>Estes termos valem para quem navega neste site e para quem compra os pacotes de takes 3D da ${MARCA}, vendidos por ${vendedor}.</p>
  <h2>1. O que é vendido</h2>
  <p>Pacotes digitais de animações 3D curtas (takes), sem texto e sem áudio, para uso em conteúdo educativo de profissionais de saúde. Hoje: ${listaPacotes}. A lista de takes de cada pacote está na página dele.</p>
  <h2>2. Compra e pagamento</h2>
  <p>O pagamento é único, por Pix ou cartão de crédito, processado pela InfinitePay. Não guardamos dados de cartão. O preço é o que aparece na tela de pagamento no momento da compra.</p>
  <h2>3. Entrega</h2>
  <p>Depois da confirmação do pagamento, o comprador recebe o link da pasta com os arquivos em MP4. No Pix a confirmação costuma ser imediata; no cartão, leva alguns minutos. Se o link não chegar em 24 horas, fale com a gente: ${canal}.</p>
  <h2>4. Uso dos takes</h2>
  <p>A compra dá uma licença de uso, não a propriedade dos arquivos. O que pode e o que não pode está na <a href="licenca.html">licença de uso</a>.</p>
  <h2>5. Garantia e arrependimento</h2>
  <p>Você pode desistir da compra em até 7 dias a partir do pagamento, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Peça pelo ${canal}, informando o e-mail usado na compra. O valor é devolvido pelo mesmo meio de pagamento.</p>
  <h2>6. Responsabilidade pelo conteúdo publicado</h2>
  <p>Os takes são ilustrações educativas e não substituem consulta. O que o profissional fala, escreve ou promete ao publicar é responsabilidade dele, inclusive diante do seu conselho profissional (CFM, COFFITO, CREF e outros).</p>
  <h2>7. Mudanças nestes termos</h2>
  <p>Podemos atualizar estes termos. A versão que vale para cada compra é a publicada no dia do pagamento.</p>
  <h2>8. Contato e foro</h2>
  <p>Dúvidas: ${canal}. Fica eleito o foro da comarca do consumidor.</p>`)
});

pagina({
  arquivo: "privacidade.html",
  titulo: "Política de privacidade",
  descricao: `Como a ${MARCA} coleta, usa e protege os seus dados, de acordo com a LGPD.`,
  corpo: legal("Política de privacidade", `
  <p>Esta política explica como ${vendedor}, responsável pela ${MARCA}, trata os seus dados pessoais, de acordo com a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
  <h2>1. Dados que coletamos</h2>
  <ul>
    <li><b>Na compra:</b> nome, e-mail, CPF e WhatsApp.</li>
    <li><b>Nos formulários de takes grátis e lista de espera:</b> nome, e-mail, WhatsApp, profissão e tema de interesse.</li>
    <li><b>Na navegação:</b> páginas visitadas, origem da visita (parâmetros UTM) e dados de cookies do Google Analytics e do Pixel da Meta.</li>
  </ul>
  <h2>2. Para que usamos</h2>
  <ul>
    <li>Entregar o pacote comprado e dar suporte (execução de contrato).</li>
    <li>Emitir documentos fiscais e cumprir obrigações legais (obrigação legal).</li>
    <li>Enviar os takes grátis, avisar sobre novos pacotes e ofertas (consentimento, que você pode retirar a qualquer momento).</li>
    <li>Medir quais campanhas trazem visitas e vendas (legítimo interesse).</li>
  </ul>
  <h2>3. Com quem compartilhamos</h2>
  <p>Só com os serviços necessários para funcionar: InfinitePay (pagamento), Google (planilha de pedidos e Analytics), Meta (Pixel de anúncios), Brevo (envio de e-mail) e Cloudflare (servidor). Não vendemos seus dados.</p>
  <h2>4. Por quanto tempo guardamos</h2>
  <p>Dados de compra: pelo prazo exigido pela legislação fiscal (5 anos). Dados de contato para novidades: até você pedir a exclusão.</p>
  <h2>5. Seus direitos</h2>
  <p>Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e retirar o consentimento, pelo ${canal}. Respondemos em até 15 dias.</p>
  <h2>6. Cookies</h2>
  <p>Usamos cookies de medição (Google Analytics) e de anúncios (Meta). Você pode bloqueá-los nas configurações do seu navegador.</p>`)
});

pagina({
  arquivo: "licenca.html",
  titulo: "Licença de uso dos takes",
  descricao: `O que você pode e não pode fazer com os takes 3D comprados na ${MARCA}.`,
  corpo: legal("Licença de uso dos takes", `
  <p>Ao comprar um pacote, você recebe uma licença pessoal, não exclusiva e intransferível para usar os takes, concedida por ${vendedor}. Os arquivos continuam sendo da ${MARCA}.</p>
  <h2>Você pode</h2>
  <ul>
    <li>Usar os takes em vídeos para os seus perfis e canais profissionais (Instagram, TikTok, YouTube, site, WhatsApp).</li>
    <li>Editar, cortar, juntar, colocar sua voz, legenda e marca.</li>
    <li>Usar em anúncios pagos do seu próprio perfil ou da sua clínica.</li>
    <li>Mostrar no consultório, em aulas e palestras suas.</li>
  </ul>
  <h2>Você não pode</h2>
  <ul>
    <li>Revender, repassar, compartilhar a pasta ou os arquivos originais com outras pessoas.</li>
    <li>Publicar os takes em bancos de imagens, sites de download ou marketplaces.</li>
    <li>Usar os takes para outros profissionais ou clientes que não compraram a licença.</li>
    <li>Dizer que você criou as animações.</li>
  </ul>
  <h2>Agências e social medias</h2>
  <p>Cada profissional atendido precisa da própria licença. Para atender vários clientes, fale com a gente sobre a licença para agências: ${canal}.</p>
  <h2>Se a licença for descumprida</h2>
  <p>A licença é cancelada e a ${MARCA} pode pedir a remoção do conteúdo e reparação, conforme a Lei de Direitos Autorais (Lei 9.610/1998).</p>`)
});

// ---------- Catálogo do Cloudflare Worker ----------
// O Worker calcula o preço do lado do servidor, a partir desta cópia do catálogo.
write("integracoes/cloudflare-worker/catalogo.js", `// Gerado por build.js a partir de pacotes.js. Não edite aqui.
export const PACOTES = ${JSON.stringify(PACOTES.map((p) => ({ id: p.id, nome: p.nome, area: p.area, preco: p.preco, oferta: p.oferta || p.preco, takes: nTakes(p) })), null, 2)};
`);

// ---------- sitemap, robots e manifesto ----------
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}/</loc><lastmod>${hoje}</lastmod><priority>1.0</priority></url>
${PACOTES.map((p) => `  <url><loc>${urlPacote(p)}</loc><lastmod>${hoje}</lastmod><priority>0.8</priority></url>`).join("\n")}
${["gratis.html", "termos.html", "privacidade.html", "licenca.html"].map((f) => `  <url><loc>${SITE_URL}/${f}</loc><lastmod>${hoje}</lastmod><priority>${f === "gratis.html" ? "0.7" : "0.3"}</priority></url>`).join("\n")}
</urlset>
`);

write("robots.txt", `User-agent: *
Allow: /
Disallow: /checkout.html
Disallow: /obrigado.html
Disallow: /src/
Disallow: /ferramentas/

Sitemap: ${SITE_URL}/sitemap.xml
`);

write("site.webmanifest", JSON.stringify({
  name: MARCA,
  short_name: "Mirano",
  description: description,
  start_url: "./",
  display: "standalone",
  background_color: "#0F3942",
  theme_color: "#0F3942",
  icons: [
    { src: "assets/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "assets/icon-512.png", sizes: "512x512", type: "image/png" }
  ]
}, null, 2) + "\n");

console.log(`\nPronto. ${PACOTES.length} pacotes, domínio ${SITE_URL}`);
