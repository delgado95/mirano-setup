# Sistema de vendas da Mirano Setup

Como o site capta leads, vende, entrega e mede. Cada peça funciona sozinha em modo demonstração até receber os dados dela em `config.js` (site) ou em `integracoes/cloudflare-worker/wrangler.toml` (servidor).

## Visão geral

```
Instagram / anúncio / agência  (links com UTM)
          │
          ▼
   Site (GitHub Pages) ──── gratis.html e lista de espera ────► Planilha Google · aba Leads
          │
          ▼
   checkout.html ──► Cloudflare Worker ──► InfinitePay (Pix ou cartão)
                            ▲                     │
                            └──── aviso de pago ──┘
                            │
                            ├──► e-mail com os drives (Brevo)
                            ├──► Planilha Google · aba Vendas
                            └──► obrigado.html mostra os drives

   Em todas as páginas: Pixel da Meta + Google Analytics (Lead, InitiateCheckout, Purchase)
```

| Peça | Arquivo | Fica pronta quando |
|---|---|---|
| Dados da empresa, rodapé, páginas legais | `config.js` → `empresa` | nome, documento, cidade, e-mail e WhatsApp preenchidos |
| Pagamento direto (sem servidor) | `config.js` → `pagamento.infiniteTag` | InfiniteTag preenchida e checkout ativado na InfinitePay |
| Pixel e Analytics | `config.js` → `rastreio` | IDs preenchidos |
| Planilha de leads e vendas | `integracoes/google-planilha/Codigo.gs` | app publicado e URL em `config.js` → `integracoes.leads` |
| Worker (pagamento, entrega, registro) | `integracoes/cloudflare-worker/` | Worker publicado e URL em `config.js` → `integracoes.worker` |

Depois de mudar `config.js` ou `pacotes.js`, rode `node build.js` e faça o commit.

## Fase 1 · Vender

1. **Dados da empresa.** Em `config.js`, preencha `empresa`: nome ou razão social, CPF ou CNPJ, cidade, e-mail e WhatsApp (só números, com DDD). Eles aparecem no rodapé e nas páginas `termos.html`, `privacidade.html` e `licenca.html`. Enquanto estiverem vazios, aparecem marcados em dourado.
2. **Revisão jurídica.** Os textos de termos, privacidade e licença são um modelo inicial. Peça para um advogado revisar antes de vender em escala.
3. **InfinitePay.** No app, vá em Configurações > Checkout e ative o checkout externo. Copie a sua InfiniteTag (o `$nome`) sem o `$` para `config.js` → `pagamento.infiniteTag`.
4. **Drives.** Para cada pacote, crie uma pasta no Google Drive com "qualquer pessoa com o link pode ver".
   - Sem Worker: cole o link no campo `drive` do pacote em `pacotes.js`. Ele fica visível no código do site.
   - Com Worker (Fase 3): deixe `drive` vazio e coloque os links no segredo `DRIVES` do Worker.
5. **Teste real.** A InfinitePay não tem ambiente de testes. Mude um preço para R$ 1,00, compre com Pix, confira a página de obrigado, volte o preço e estorne pelo app.

## Fase 2 · Captar e medir

### Planilha Google

1. Crie uma planilha nova no Google Sheets, por exemplo "Mirano Setup · Leads e vendas".
2. Menu **Extensões > Apps Script**. Apague o conteúdo e cole `integracoes/google-planilha/Codigo.gs`. Salve.
3. **Configurações do projeto** (engrenagem) **> Propriedades do script > Adicionar**: nome `SEGREDO`, valor uma senha longa. Guarde essa senha para o Worker.
4. No editor, escolha a função `prepararPlanilha` e clique em **Executar**. Autorize. Ela cria as abas Leads, Vendas e Parceiros.
5. **Implantar > Nova implantação > Tipo: App da Web**. Executar como: **você**. Quem pode acessar: **qualquer pessoa**. Implante e copie a URL que termina em `/exec`.
6. Cole a URL em `config.js` → `integracoes.leads`.
7. Teste: abra `gratis.html`, preencha e confira se a linha aparece na aba Leads.

Ao mudar o código depois, use **Implantar > Gerenciar implantações > Editar > Nova versão**, para manter a mesma URL.

### Pixel da Meta e Google Analytics

1. **Pixel:** no Gerenciador de Eventos da Meta, crie um conjunto de dados do tipo Web e copie o ID (só números) para `config.js` → `rastreio.metaPixel`.
2. **GA4:** no Google Analytics, crie uma propriedade e um fluxo de dados Web. Copie o ID de métrica (`G-...`) para `config.js` → `rastreio.ga4`.
3. Eventos que o site já dispara:

| Momento | Meta | GA4 |
|---|---|---|
| Qualquer página | PageView | page_view |
| Formulário de takes grátis ou lista de espera | Lead | generate_lead |
| Clique em pagar no checkout | InitiateCheckout | begin_checkout |
| Pagamento confirmado na página de obrigado | Purchase (com valor) | purchase (com valor) |

4. A compra é contada uma vez por pedido, mesmo se a pessoa recarregar a página de obrigado.

### UTMs

Use links com UTM em todo lugar de onde vier tráfego. As UTMs da primeira visita vão junto com o lead e com a venda para a planilha.

| Onde | Exemplo |
|---|---|
| Bio do Instagram | `.../?utm_source=instagram&utm_medium=bio` |
| Anúncio da isca | `.../gratis.html?utm_source=meta&utm_medium=pago&utm_campaign=isca-joelho&utm_content=video-1` |
| Agência parceira | `.../?utm_source=parceiro&utm_medium=indicacao&utm_campaign=nome-da-agencia` |
| Mensagem direta | `.../gratis.html?utm_source=instagram&utm_medium=dm&utm_campaign=prospeccao` |

Cadastre cada parceiro e o link dele na aba Parceiros da planilha.

## Fase 3 · Entrega automática (Cloudflare Worker)

O Worker passa a criar o pagamento, guarda o pedido com nome, e-mail e CPF, recebe o aviso de pagamento da InfinitePay, manda o e-mail com os drives e registra a venda. Os links dos drives deixam de ficar no site. Plano gratuito do Cloudflare: 100 mil requisições por dia.

### Contas

1. **Cloudflare:** crie uma conta em dash.cloudflare.com.
2. **Brevo:** crie uma conta em brevo.com (gratuito até 300 e-mails por dia). Em **Remetentes**, cadastre e confirme o e-mail que vai enviar (ex.: o e-mail de suporte). Em **SMTP e API > Chaves de API**, gere uma chave.

### Publicar o Worker

Precisa do Node.js instalado. No terminal, dentro de `integracoes/cloudflare-worker`:

```bash
npx wrangler login
npx wrangler kv namespace create PEDIDOS
```

1. Copie o `id` que aparecer para `wrangler.toml` → `[[kv_namespaces]]`.
2. Em `wrangler.toml`, preencha `INFINITEPAY_HANDLE` e `EMAIL_REMETENTE`. Confira `SITE_URL` e `ORIGENS`.
3. Crie os segredos (cada comando pede o valor):

```bash
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put PLANILHA_URL        # a URL /exec da planilha
npx wrangler secret put PLANILHA_SEGREDO    # a mesma senha SEGREDO da planilha
npx wrangler secret put DRIVES              # {"joelho":"https://drive...","punho-e-mao":"https://drive..."}
```

4. Publique:

```bash
npx wrangler deploy
```

5. Copie a URL do Worker (`https://mirano-vendas.<usuario>.workers.dev`) para `config.js` → `integracoes.worker`. Rode `node build.js` e publique o site.
6. Teste: abra a URL do Worker no navegador. Deve aparecer `{"ok":true,"servico":"mirano-vendas"}`. Depois faça a compra de R$ 1,00 da Fase 1.

Para ver erros em tempo real: `npx wrangler tail`.

Sempre que mudar preços ou pacotes, rode `node build.js` (ele atualiza `catalogo.js`) e `npx wrangler deploy` de novo.

### Segurança

- O preço é calculado no Worker, a partir do catálogo. Mudar o preço no navegador não muda a cobrança.
- O aviso de pagamento é sempre conferido na InfinitePay (`payment_check`) antes de entregar.
- Os drives só são mostrados para quem volta com a transação da própria compra.
- Chaves (Brevo, senha da planilha, drives) ficam só nos segredos do Worker, nunca no site.

## Pendências fora do código

- Revisão jurídica de termos, privacidade e licença.
- Emissão de nota fiscal (depende de como a empresa está aberta; fale com o contador).
- Imagem de compartilhamento (`assets/og-image.png`) ainda é da versão antiga do site.
