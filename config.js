/*
 * CONFIGURAÇÃO DO SISTEMA DE VENDAS DA MIRANO SETUP
 * Um só lugar para os dados da empresa e das integrações.
 * Lido pelo site (navegador) e pelo build.js. Depois de mudar, rode: node build.js
 *
 * Cada integração vazia fica em modo demonstração: o fluxo funciona na tela,
 * mas nada é enviado. O passo a passo para preencher está em docs/sistema-de-vendas.md.
 *
 * Nada aqui é segredo: tudo isso fica público no site. Chaves secretas
 * (Brevo, InfinitePay, planilha) vão só no Cloudflare Worker.
 */
var CONFIG = {
  // Aparece no rodapé e nas páginas de termos, privacidade e licença (exigido pelo Decreto 7.962/2013).
  empresa: {
    nome: "",        // nome completo ou razão social
    documento: "",   // CPF ou CNPJ
    cidade: "",      // cidade e estado, ex.: "São Paulo, SP"
    email: "",       // e-mail de suporte
    whatsapp: ""     // só números com DDD, ex.: "11988887777"
  },

  // Fase 1: InfiniteTag, sem o "$". Ative antes o checkout externo no app da InfinitePay.
  pagamento: {
    infiniteTag: ""
  },

  // Fase 2: medição. IDs públicos, não são senhas.
  rastreio: {
    metaPixel: "",   // ex.: "123456789012345"
    ga4: ""          // ex.: "G-XXXXXXXXXX"
  },

  integracoes: {
    // Fase 2: URL do app da planilha (Google Apps Script), termina em /exec.
    leads: "",
    // Fase 3: URL do Cloudflare Worker, ex.: "https://mirano-vendas.seu-usuario.workers.dev".
    // Com ela preenchida, o pagamento, a confirmação e a entrega passam pelo Worker.
    worker: ""
  }
};
