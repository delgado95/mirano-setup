# Vídeo exemplo

Gera os vídeos de `assets/exemplos/`: um profissional ilustrado narrando, com os takes do pacote entrando por cima da fala.

1. Edite as falas em `roteiro.json`. `"p"` é o profissional na tela, `"t"` é um take (nome do arquivo em `assets/takes`).
2. Gere a narração (voz Maria, do Windows): `powershell -ExecutionPolicy Bypass -File tts.ps1 <caminho desta pasta>`
3. Monte o vídeo: `python render.py joelho ../../assets/takes ../../assets/exemplos/joelho.mp4`
4. Capa: `ffmpeg -ss 0.6 -i ../../assets/exemplos/joelho.mp4 -frames:v 1 -q:v 4 ../../assets/exemplos/joelho.jpg`

Precisa de Python com numpy e Pillow, e do ffmpeg. Para o vídeo definitivo, troque pela gravação de um profissional de verdade usando os takes.
