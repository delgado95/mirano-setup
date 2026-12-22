# Mirano Setup

Site de vendas dos pacotes de takes 3D para profissionais de saúde. Cada take é uma animação de 8 segundos em 9:16, sem texto e sem áudio, para o profissional narrar com a própria voz. Hoje são dois pacotes: Joelho (24 takes) e Punho e mão (11 takes).

Site publicado: https://delgado95.github.io/mirano-setup/

> Fase de validação. Os pacotes e preços são exemplos. Enquanto a InfiniteTag não for configurada, o checkout roda em modo demonstração.

## Como editar

| Quero mudar | Arquivo |
|---|---|
| Pacotes, preços, lista de takes, áreas, temas "em breve" | `pacotes.js` |
| Takes de amostra que rodam no site | `assets/takes/` (MP4 pequeno + JPG com o mesmo nome) |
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

## Amostras dos takes

As amostras do site ficam em `assets/takes/`, em baixa resolução, para a página carregar rápido e o arquivo original não vazar. Para trocar ou incluir uma:

```bash
ffmpeg -i "Take original.mp4" -an -vf "scale=270:-2,fps=24" -c:v libx264 -crf 31 -pix_fmt yuv420p -movflags +faststart assets/takes/nome.mp4
ffmpeg -ss 4 -i "Take original.mp4" -vf "scale=270:-2" -frames:v 1 assets/takes/nome.jpg
```

Depois use `nome` em `capa` ou `amostras` no `pacotes.js`, ou em `data-take="nome"` no `src/index.html`.

## Pagamentos (InfinitePay)

A tela de pagamento (`checkout.html`) valida nome, e-mail, CPF e WhatsApp, e o comprador escolhe Pix ou cartão. Ao clicar em pagar, ele vai para a página da InfinitePay. Lá aparecem o QR Code do Pix ou os campos do cartão. A InfinitePay não aceita cartão digitado em site de terceiros, então os dados do cartão nunca passam pelo nosso site.

### Passo a passo para ligar

1. **Conta.** Tenha uma conta InfinitePay (CPF ou CNPJ) com a sua InfiniteTag, o `$nome` que aparece no app.
2. **Ativar o checkout.** No app ou em app.infinitepay.io, vá em Configurações > Checkout e ative o checkout externo. Sem isso, a API responde `external_checkout_not_enabled`.
3. **InfiniteTag.** Em `pagamento.js`, preencha `infiniteTag` com a sua tag, sem o `$`.
4. **Pastas dos vídeos.** Para cada pacote, crie uma pasta no Google Drive com "qualquer pessoa com o link pode ver". Cole o link no campo `drive` do pacote em `pacotes.js`.
5. **Preços.** Confira `preco` e `oferta` (o preço quando o pacote entra como oferta no checkout) em `pacotes.js`.
6. **Gerar e publicar.** Rode `node build.js`, faça o commit e leve para a `main`. O GitHub Pages publica sozinho.
7. **Teste real.** A InfinitePay não tem ambiente de testes. Mude por um momento um preço para R$ 1,00, compre com Pix, confira se a página de obrigado mostra o pacote, depois volte o preço e estorne pelo app.

### Como funciona por dentro

1. `checkout.html` valida os campos e chama `Pagamento.criaLink`, em `pagamento.js`. Ele cria o link na API `POST /links` com os itens, o nome, o e-mail e o telefone. Os pacotes comprados vão codificados no `order_nsu`.
2. O comprador paga e volta para `obrigado.html` com `order_nsu`, `slug`, `transaction_nsu` e `capture_method` na URL.
3. `obrigado.html` chama `POST /payment_check`, confere se o valor pago cobre o pedido e só então mostra os links dos drives.

Sem a InfiniteTag, tudo roda em modo demonstração e nenhum pagamento é criado.

### Limitações (site sem servidor)

- A API não recebe CPF. Ele é validado na tela, mas ainda não é guardado em lugar nenhum.
- A escolha entre Pix e cartão serve para orientar o comprador. Na página da InfinitePay ele ainda pode trocar a forma de pagamento. Travar a forma exige a chave secreta da API, que só pode ficar num servidor.
- Os links dos drives ficam no código do site.
- Se o comprador fechar a aba antes de voltar, ele não vê os links. Confira as vendas no app e mande o acesso por e-mail.

Próximo passo para resolver tudo isso: uma função gratuita no Cloudflare Workers. Ela cria o link com a chave secreta, guarda nome, e-mail e CPF, recebe o webhook de pagamento aprovado e manda o acesso por e-mail.

## Publicação

O GitHub Pages publica a branch `main` direto da raiz. O trabalho novo é feito em branches `feature/*` a partir da `develop` (git flow) e entra na `main` quando estiver pronto. Faça commit dos arquivos gerados junto com as suas mudanças.
