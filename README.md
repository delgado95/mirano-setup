# Mirano Setup

Site de vendas dos pacotes de vídeos para profissionais de saúde. Cada pacote tem 30 vídeos sobre um tema.

Site publicado: https://delgado95.github.io/mirano-setup/

> Fase de validação. Os pacotes e preços são exemplos. Enquanto a InfiniteTag não for configurada, o checkout roda em modo demonstração.

## Como editar

| Quero mudar | Arquivo |
|---|---|
| Pacotes, preços, exemplos de vídeo, áreas | `pacotes.js` |
| Textos e layout da página inicial | `src/index.html` |
| Desenho de um tema | `ilustracoes.js` |
| Tela de pagamento | `checkout.html` |
| Página depois do pagamento | `obrigado.html` |
| InfiniteTag e integração de pagamento | `pagamento.js` |
| Link da pasta de cada pacote | `pacotes.js` (campo `drive`) |

Depois de editar, gere o site de novo:

```bash
node build.js
```

Isso recria `index.html`, `pacotes/*.html`, `sitemap.xml`, `robots.txt` e `site.webmanifest`. Não edite esses arquivos à mão.

Para um domínio próprio:

```bash
SITE_URL=https://seudominio.com.br node build.js
```

Se mudar a logo ou a imagem de compartilhamento, refaça os PNGs (precisa do Edge ou Chrome e do Python com Pillow):

```bash
bash ferramentas/gerar-imagens.sh
```

## Pagamentos (InfinitePay)

O checkout usa o Checkout Integrado da InfinitePay. Pix e cartão acontecem na página da InfinitePay. O site não guarda dados de cartão.

1. Na conta InfinitePay, ative o checkout externo (Configurações > Checkout).
2. Em `pagamento.js`, preencha `infiniteTag` com a sua InfiniteTag, sem o `$`.
3. Em `pacotes.js`, preencha o `drive` de cada pacote.

Como funciona:

1. `checkout.html` cria o link de pagamento na API da InfinitePay. O pedido (pacotes comprados) vai no `order_nsu`.
2. O comprador paga e volta para `obrigado.html`.
3. `obrigado.html` confere o pagamento em `payment_check`, compara o valor pago com o pedido e mostra os links dos pacotes.

Sem a InfiniteTag, o fluxo roda em modo demonstração e nenhum pagamento é criado. A InfinitePay não tem ambiente de testes: para testar de verdade, faça uma compra real (mínimo de R$ 1,00).

Limitações desta versão sem servidor:

- Os links dos drives ficam no código do site. Quem procurar consegue achar.
- Se o comprador fechar a página antes de voltar, ele não vê os links. Confira as vendas no app da InfinitePay e mande o acesso por e-mail.

Para resolver as duas, o próximo passo é uma função de servidor (Cloudflare Workers, por exemplo) que recebe o webhook da InfinitePay e manda o acesso por e-mail.

## Publicação

O GitHub Pages publica a branch `main` direto da raiz. O trabalho novo é feito em branches `feature/*` a partir da `develop` (git flow) e entra na `main` quando estiver pronto. Faça commit dos arquivos gerados junto com as suas mudanças.
