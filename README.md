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
| Dados da empresa, InfiniteTag, Pixel, GA4, planilha e Worker | `config.js` |
| Integração de pagamento | `pagamento.js` |
| Rastreio (UTMs, Pixel, GA4) e envio de leads | `rastreio.js`, `captura.js` |
| Isca, termos, privacidade e licença | gerados pelo `build.js` |
| Planilha Google e Cloudflare Worker | `integracoes/` |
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

## Sistema de vendas

Captação de leads, pagamento pela InfinitePay, entrega automática, planilha e medição. O passo a passo completo, por fase, está em [docs/sistema-de-vendas.md](docs/sistema-de-vendas.md).

Resumo: tudo que o time precisa preencher fica em `config.js`. Cada peça vazia roda em modo demonstração.

## Publicação

O GitHub Pages publica a branch `main` direto da raiz. O trabalho novo é feito em branches `feature/*` a partir da `develop` (git flow) e entra na `main` quando estiver pronto. Faça commit dos arquivos gerados junto com as suas mudanças.
