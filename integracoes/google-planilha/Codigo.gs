/**
 * MIRANO SETUP · PLANILHA DE LEADS E VENDAS (Google Apps Script)
 *
 * Recebe:
 *   - leads do site (isca "takes grátis" e lista de espera)  → aba Leads
 *   - vendas confirmadas pelo Cloudflare Worker              → aba Vendas (exige a senha)
 *
 * Instalação (detalhes em docs/sistema-de-vendas.md, Fase 2):
 *   1. Crie uma planilha no Google Sheets. Menu Extensões > Apps Script. Cole este arquivo.
 *   2. Em Configurações do projeto > Propriedades do script, crie SEGREDO com uma senha longa.
 *   3. Rode a função prepararPlanilha uma vez (cria as abas com os cabeçalhos).
 *   4. Implantar > Nova implantação > App da Web. Executar como: você. Quem pode acessar: qualquer pessoa.
 *   5. Copie a URL que termina em /exec para config.js (integracoes.leads) e para o Worker (PLANILHA_URL).
 */

var ABAS = {
  Leads: ["Data", "Tipo", "Nome", "E-mail", "WhatsApp", "Profissão", "Tema", "Origem", "Mídia", "Campanha", "Conteúdo", "Página", "Status", "Responsável", "Observações"],
  Vendas: ["Data", "Pedido", "Pacotes", "Valor (R$)", "Forma", "Nome", "E-mail", "WhatsApp", "CPF", "Origem", "Mídia", "Campanha", "Comprovante"],
  Parceiros: ["Nome", "Tipo", "Contato", "Comissão (%)", "Link com UTM", "Vendas", "Status", "Observações"]
};

function prepararPlanilha() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(ABAS).forEach(function (nome) {
    var aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
    if (aba.getLastRow() === 0) {
      aba.appendRow(ABAS[nome]);
      aba.getRange(1, 1, 1, ABAS[nome].length).setFontWeight("bold").setBackground("#0F3942").setFontColor("#F3F0EA");
      aba.setFrozenRows(1);
    }
  });
  var leads = ss.getSheetByName("Leads");
  var status = SpreadsheetApp.newDataValidation().requireValueInList(["Novo", "Em contato", "Comprou", "Sem interesse"], true).build();
  leads.getRange(2, ABAS.Leads.indexOf("Status") + 1, 999, 1).setDataValidation(status);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents || "{}");
    var ss = SpreadsheetApp.getActive();

    if (d.tipo === "venda") {
      var segredo = PropertiesService.getScriptProperties().getProperty("SEGREDO");
      if (!segredo || d.segredo !== segredo) return resposta({ ok: false, erro: "nao_autorizado" });
      ss.getSheetByName("Vendas").appendRow([
        new Date(d.data || Date.now()), d.pedido, d.pacotes, Number(d.valor) || 0, forma(d.forma),
        d.nome, d.email, d.whatsapp, d.cpf, d.utm_source, d.utm_medium, d.utm_campaign, d.comprovante
      ].map(seguro));
      marcaComprou(ss, d.email);
      return resposta({ ok: true });
    }

    if (d.tipo === "isca" || d.tipo === "espera") {
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(d.email || ""))) return resposta({ ok: false, erro: "email_invalido" });
      ss.getSheetByName("Leads").appendRow([
        new Date(), d.tipo === "isca" ? "Takes grátis" : "Lista de espera", d.nome, d.email, d.whatsapp, d.profissao, d.tema,
        d.utm_source, d.utm_medium, d.utm_campaign, d.utm_content, d.pagina, "Novo", "", ""
      ].map(seguro));
      return resposta({ ok: true });
    }

    return resposta({ ok: false, erro: "tipo_desconhecido" });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Quem comprou e já era lead fica marcado como "Comprou" na aba Leads.
function marcaComprou(ss, email) {
  var aba = ss.getSheetByName("Leads");
  if (!email || aba.getLastRow() < 2) return;
  var col = ABAS.Leads.indexOf("E-mail") + 1, st = ABAS.Leads.indexOf("Status") + 1;
  var emails = aba.getRange(2, col, aba.getLastRow() - 1, 1).getValues();
  emails.forEach(function (l, i) { if (String(l[0]).toLowerCase() === String(email).toLowerCase()) aba.getRange(i + 2, st).setValue("Comprou"); });
}

function forma(f) { return f === "pix" ? "Pix" : f === "credit_card" ? "Cartão" : f || ""; }

// Texto que começa com = + - @ viraria fórmula na planilha. Isso evita injeção de fórmula.
function seguro(v) {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") return v;
  v = v.slice(0, 300);
  return /^[=+\-@]/.test(v) || /^\d{8,}$/.test(v) ? "'" + v : v; // números longos (CPF, WhatsApp) sem perder o zero
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
