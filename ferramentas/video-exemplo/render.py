"""Monta o vídeo exemplo: profissional ilustrado narrando, com os takes do pacote entrando por cima da fala.
uso: python render.py <pacote> <pasta_takes> <saida.mp4> [--preview]"""
import json, math, subprocess, sys, wave, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

PAC, TAKES, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
PREVIEW = "--preview" in sys.argv
AQUI = os.path.dirname(os.path.abspath(__file__))
W, H, FPS, SS = 540, 960, 24, 2   # SS = supersampling do desenho
GAP = 0.35                        # respiro entre as falas (s)

NAVY = (12, 47, 55); BG1 = (14, 52, 60); BG2 = (8, 30, 36)
GOLD = (210, 180, 140); FG = (243, 240, 234); TEAL = (43, 163, 180)
FONT_B = "C:/Windows/Fonts/segoeuib.ttf"; FONT_R = "C:/Windows/Fonts/segoeui.ttf"

roteiro = json.load(open(os.path.join(AQUI, "roteiro.json"), encoding="utf-8"))[PAC]

# ---------- áudio ----------
def le_wav(p):
    with wave.open(p) as w:
        sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    return sr, a

segs, partes, sr = [], [], 22050
t = 0.0
for i, (tipo, take, texto) in enumerate(roteiro):
    sr, a = le_wav(os.path.join(AQUI, f"{PAC}-{i}.wav"))
    # fim real da fala (corta o silêncio do fim)
    env = np.convolve(np.abs(a), np.ones(441) / 441, "same")
    fala = np.where(env > 0.01)[0]
    ini_f, fim_f = (fala[0], fala[-1]) if len(fala) else (0, len(a))
    a = a[max(0, ini_f - 400): fim_f + 2000]
    dur = len(a) / sr + GAP
    segs.append(dict(tipo=tipo, take=take, texto=texto, t0=t, t1=t + dur, fala=len(a) / sr))
    partes.append(a); partes.append(np.zeros(int(GAP * sr), np.float32))
    t += dur
FIM = 3.5   # cartão final explicando o exemplo
segs.append(dict(tipo="f", take="", texto="", t0=t, t1=t + FIM, fala=0))
partes.append(np.zeros(int(FIM * sr), np.float32)); t += FIM
audio = np.concatenate(partes)
TOTAL = t
NF = int(math.ceil(TOTAL * FPS))
if PREVIEW: NF = min(NF, 1)

# abertura da boca por quadro (0..1)
spf = sr / FPS
boca = np.array([np.sqrt(np.mean(audio[int(k * spf): int((k + 1) * spf)] ** 2)) if int(k * spf) < len(audio) else 0 for k in range(int(math.ceil(TOTAL * FPS)) + 1)])
boca = np.clip(boca / (np.percentile(boca[boca > 0.005], 90) if (boca > 0.005).any() else 1), 0, 1)
boca = np.convolve(boca, [0.25, 0.5, 0.25], "same")

wav_out = os.path.join(AQUI, f"{PAC}-voz.wav")
with wave.open(wav_out, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())

# ---------- takes ----------
def quadros_take(nome):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(TAKES, nome + ".mp4"),
                        "-vf", f"scale={W}:{H}:flags=lanczos", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                       capture_output=True, check=True).stdout
    return np.frombuffer(p, np.uint8).reshape(-1, H, W, 3)
TK = {s["take"]: quadros_take(s["take"]) for s in segs if s["tipo"] == "t"}

# ---------- cenário (consultório) ----------
def cenario():
    w, h = W * SS, H * SS
    g = np.linspace(0, 1, h)[:, None]
    img = (np.array(BG1) * (1 - g) + np.array(BG2) * g)[:, None, :].repeat(w, 1)
    im = Image.fromarray(img.reshape(h, w, 3).astype(np.uint8))
    d = ImageDraw.Draw(im)
    # janela com luz à esquerda
    d.rounded_rectangle([60 * SS, 120 * SS, 210 * SS, 470 * SS], 10 * SS, fill=(30, 78, 86))
    d.rectangle([132 * SS, 120 * SS, 138 * SS, 470 * SS], fill=(20, 60, 68))
    d.rectangle([60 * SS, 290 * SS, 210 * SS, 296 * SS], fill=(20, 60, 68))
    # quadro de anatomia na parede (usa a capa do primeiro take)
    capa = next(s["take"] for s in segs if s["tipo"] == "t")
    q = Image.open(os.path.join(TAKES, capa + ".jpg")).convert("RGB").resize((120 * SS, 210 * SS))
    d.rounded_rectangle([362 * SS, 150 * SS, 494 * SS, 372 * SS], 6 * SS, fill=(190, 160, 120))
    im.paste(q, (368 * SS, 156 * SS))
    # prateleira e plantinha
    d.rectangle([300 * SS, 470 * SS, 540 * SS, 480 * SS], fill=(26, 70, 78))
    d.rounded_rectangle([330 * SS, 425 * SS, 362 * SS, 470 * SS], 5 * SS, fill=(160, 120, 90))
    for k, (dx, dy) in enumerate([(-14, -38), (0, -52), (14, -40), (-6, -28), (8, -30)]):
        d.ellipse([(346 + dx - 9) * SS, (430 + dy - 16) * SS, (346 + dx + 9) * SS, (430 + dy + 16) * SS], fill=(52, 120, 92) if k % 2 else (64, 140, 104))
    d.rounded_rectangle([420 * SS, 440 * SS, 470 * SS, 470 * SS], 3 * SS, fill=(70, 110, 120))
    d.rounded_rectangle([474 * SS, 430 * SS, 500 * SS, 470 * SS], 3 * SS, fill=GOLD)
    return im.filter(ImageFilter.GaussianBlur(5 * SS))   # fundo desfocado, como câmera de celular
CEN = cenario()

PELE = (224, 172, 132); PELE_S = (200, 146, 108); CABELO = (54, 36, 28)
JALECO = (246, 246, 242); JALECO_S = (214, 218, 216); SCRUB = (34, 120, 132)

def profissional(t, aberta, zoom=1.0):
    im = CEN.copy(); d = ImageDraw.Draw(im)
    S = SS
    bob = math.sin(t * 1.7) * 3 + aberta * 2.5
    sway = math.sin(t * 0.9) * 4
    cx, cy = 270 + sway, 420 + bob     # centro da cabeça
    P = lambda x, y: ((cx + x) * S, (cy + y) * S)
    def el(x0, y0, x1, y1, **k): d.ellipse([*P(x0, y0), *P(x1, y1)], **k)
    # tronco
    d.rounded_rectangle([(cx - 205) * S, (cy + 170) * S, (cx + 205) * S, (cy + 700) * S], 120 * S, fill=JALECO)
    d.polygon([P(-70, 150), P(70, 150), P(0, 270)], fill=SCRUB)                          # gola V
    d.polygon([P(-70, 150), P(-10, 280), P(-120, 330), P(-150, 190)], fill=JALECO_S)     # lapela esq
    d.polygon([P(70, 150), P(10, 280), P(120, 330), P(150, 190)], fill=JALECO_S)         # lapela dir
    # pescoço
    d.rounded_rectangle([*P(-40, 80), *P(40, 190)], 18 * S, fill=PELE_S)
    # estetoscópio
    d.arc([*P(-95, 140), *P(95, 360)], 20, 160, fill=(70, 78, 86), width=7 * S)
    el(-12, 340, 22, 374, fill=(150, 160, 168), outline=(70, 78, 86), width=5 * S)
    # crachá
    d.rounded_rectangle([*P(95, 300), *P(150, 340)], 5 * S, fill=FG, outline=(190, 190, 190), width=2 * S)
    d.rectangle([*P(103, 310), *P(142, 316)], fill=SCRUB)
    # cabelo de trás
    el(-118, -150, 118, 150, fill=CABELO)
    d.rounded_rectangle([*P(-116, -20), *P(116, 150)], 70 * S, fill=CABELO)
    # orelhas e rosto
    el(-112, -10, -78, 50, fill=PELE_S); el(78, -10, 112, 50, fill=PELE_S)
    el(-95, -120, 95, 135, fill=PELE)
    # franja
    d.chord([*P(-102, -142), *P(102, 40)], 180, 360, fill=CABELO)
    d.polygon([P(-100, -50), P(-30, -95), P(-96, 10)], fill=CABELO)
    # sobrancelhas
    lev = aberta * 3
    d.line([P(-62, -24 - lev), P(-22, -30 - lev)], fill=CABELO, width=7 * S)
    d.line([P(22, -30 - lev), P(62, -24 - lev)], fill=CABELO, width=7 * S)
    # olhos (piscam a cada ~3,7 s)
    fase = (t % 3.7)
    ab = 1.0 if fase > 0.14 else abs(fase - 0.07) / 0.07
    hy = max(1.5, 11 * ab)
    for ox in (-42, 42):
        el(ox - 14, 2 - hy, ox + 14, 2 + hy, fill=(255, 255, 255))
        if ab > 0.3: el(ox - 8, 2 - min(hy, 8), ox + 8, 2 + min(hy, 8), fill=(52, 34, 26))
    # nariz e bochechas
    d.arc([*P(-12, 20), *P(12, 52)], 20, 160, fill=PELE_S, width=4 * S)
    el(-78, 40, -46, 62, fill=(232, 156, 130)); el(46, 40, 78, 62, fill=(232, 156, 130))
    # boca
    a = max(0.0, aberta)
    if a < 0.12:
        d.arc([*P(-26, 62), *P(26, 86)], 15, 165, fill=(150, 70, 70), width=5 * S)
    else:
        bw, bh = 24 + a * 6, 4 + a * 18
        el(-bw, 78 - bh / 2, bw, 78 + bh, fill=(110, 40, 46))
        el(-bw * .6, 78 + bh * .35, bw * .6, 78 + bh, fill=(200, 100, 100))   # língua
        d.chord([*P(-bw * .8, 78 - bh / 2), *P(bw * .8, 78 + bh * .4)], 180, 360, fill=(250, 250, 250))  # dentes
    im = im.resize((W, H), Image.LANCZOS)
    if zoom != 1.0:
        zw, zh = int(W / zoom), int(H / zoom)
        x0, y0 = (W - zw) // 2, int((H - zh) * 0.35)
        im = im.crop((x0, y0, x0 + zw, y0 + zh)).resize((W, H), Image.LANCZOS)
    return im

# ---------- textos ----------
F_LEG = ImageFont.truetype(FONT_B, 38); F_TAG = ImageFont.truetype(FONT_B, 17); F_HAN = ImageFont.truetype(FONT_B, 19)

def pedacos(texto, n=3):
    pal = texto.split(); out = []; cur = []
    for p in pal:
        cur.append(p)
        if len(cur) >= n or p[-1] in ".?!,": out.append(" ".join(cur)); cur = []
    if cur: out.append(" ".join(cur))
    return out

def legenda(d, s, tl):
    if tl > s["fala"] + 0.1: return
    ps = pedacos(s["texto"]); pesos = np.array([len(p) + 3 for p in ps], float); lim = np.cumsum(pesos) / pesos.sum() * s["fala"]
    k = int(np.searchsorted(lim, tl, "right")); k = min(k, len(ps) - 1)
    txt = ps[k].upper()
    # quebra se não couber
    linhas = [txt]
    if d.textlength(txt, font=F_LEG) > W - 70:
        pal = txt.split(); m = (len(pal) + 1) // 2; linhas = [" ".join(pal[:m]), " ".join(pal[m:])]
    y = (700 if s["tipo"] == "p" else 610) - (len(linhas) - 1) * 26
    for i, ln in enumerate(linhas):
        wdt = d.textlength(ln, font=F_LEG)
        # pop de entrada: a palavra nova destaca em dourado no primeiro instante
        ini = lim[k - 1] if k else 0
        cor = GOLD if tl - ini < 0.18 else FG
        d.text(((W - wdt) / 2, y + i * 52), ln, font=F_LEG, fill=cor, stroke_width=5, stroke_fill=(8, 22, 26))

def tag_take(d):
    txt = "TAKE 3D  ·  MIRANO SETUP"
    wdt = d.textlength(txt, font=F_TAG)
    d.rounded_rectangle([20, 62, 20 + wdt + 28, 62 + 34], 17, fill=(12, 47, 55, 215), outline=GOLD, width=2)
    d.text((34, 68), txt, font=F_TAG, fill=GOLD)

F_AVI = ImageFont.truetype(FONT_B, 15); F_AVI2 = ImageFont.truetype(FONT_B, 19)
F_FIM1 = ImageFont.truetype(FONT_B, 34); F_FIM2 = ImageFont.truetype(FONT_R, 23); F_FIM3 = ImageFont.truetype(FONT_B, 18)

def pilula(d, txt, x, y, font, cor, fundo, borda=None):
    wdt = d.textlength(txt, font=font)
    d.rounded_rectangle([x, y, x + wdt + 24, y + 30], 15, fill=fundo, outline=borda, width=2 if borda else 0)
    d.text((x + 12, y + 4), txt, font=font, fill=cor)
    return wdt + 24

def aviso_personagem(d):
    """deixa claro, o tempo todo, que o boneco só ocupa o lugar do vídeo do profissional"""
    pilula(d, "PERSONAGEM ILUSTRATIVO", 20, 62, F_AVI, FG, (8, 22, 26, 190))
    txt = "No seu vídeo, aqui é você falando"
    wdt = d.textlength(txt, font=F_AVI2)
    d.rounded_rectangle([(W - wdt) / 2 - 16, H - 96, (W + wdt) / 2 + 16, H - 58], 17, fill=(8, 22, 26, 200), outline=GOLD, width=2)
    d.text(((W - wdt) / 2, H - 88), txt, font=F_AVI2, fill=GOLD)

def rotulo_pip(d):
    x, D = W - 176 - 22, 176
    txt = "SEU VÍDEO"; wdt = d.textlength(txt, font=F_AVI)
    pilula(d, txt, x + (D - wdt - 24) / 2, H - 48 - D - 22, F_AVI, (16, 48, 58), GOLD)

def cartao_final(tl):
    im = CEN.copy().resize((W, H), Image.LANCZOS)
    im = Image.blend(im, Image.new("RGB", (W, H), (8, 26, 31)), 0.55).convert("RGBA")
    d = ImageDraw.Draw(im, "RGBA")
    a = min(1.0, tl / 0.4)   # aparece rápido
    c = lambda rgb: (*rgb, int(255 * a))
    linhas = [("O personagem é ilustrativo.", F_FIM1, FG), ("", None, None),
              ("Grave o seu vídeo falando", F_FIM2, FG), ("e coloque os takes 3D", F_FIM2, FG), ("por cima, como sobreposição.", F_FIM2, FG)]
    y = 330
    for txt, f, cor in linhas:
        if not txt: y += 22; continue
        wdt = d.textlength(txt, font=f); d.text(((W - wdt) / 2, y), txt, font=f, fill=c(cor)); y += 50 if f is F_FIM1 else 36
    d.line([(W / 2 - 40, y + 30), (W / 2 + 40, y + 30)], fill=c(GOLD), width=2)
    txt = "TAKES 3D  ·  MIRANO SETUP"; wdt = d.textlength(txt, font=F_FIM3)
    d.text(((W - wdt) / 2, y + 52), txt, font=F_FIM3, fill=c(GOLD))
    return im

def handle(d):
    d.ellipse([20, 20, 52, 52], fill=SCRUB, outline=FG, width=2)
    d.text((62, 23), "@seu.perfil", font=F_HAN, fill=FG, stroke_width=2, stroke_fill=(8, 22, 26))

def pip(base, t, aberta):
    """o profissional num círculo no canto, enquanto o take roda"""
    p = profissional(t, aberta)
    D = 176
    rosto = p.crop((270 - 175, 230, 270 + 175, 230 + 350)).resize((D, D), Image.LANCZOS)
    m = Image.new("L", (D * 4, D * 4), 0); ImageDraw.Draw(m).ellipse([0, 0, D * 4 - 1, D * 4 - 1], fill=255)
    m = m.resize((D, D), Image.LANCZOS)
    x, y = W - D - 22, H - D - 48
    sombra = Image.new("RGBA", base.size, 0); ImageDraw.Draw(sombra).ellipse([x - 4, y + 2, x + D + 6, y + D + 10], fill=(0, 0, 0, 110))
    base.alpha_composite(sombra.filter(ImageFilter.GaussianBlur(6)))
    base.paste(rosto, (x, y), m)
    ImageDraw.Draw(base).ellipse([x - 3, y - 3, x + D + 3, y + D + 3], outline=GOLD, width=4)

# ---------- render ----------
enc = None
if not PREVIEW:
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-i", wav_out, "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "96k", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-movflags", "+faststart", "-shortest", OUT],
                           stdin=subprocess.PIPE)

quadros = range(NF) if not PREVIEW else [int(x * FPS) for x in [float(v) for v in sys.argv[sys.argv.index("--preview") + 1].split(",")]]
np_ = 0
for f in quadros:
    t = f / FPS
    s = next((s for s in segs if s["t0"] <= t < s["t1"]), segs[-1])
    tl = t - s["t0"]; ab = float(boca[min(f, len(boca) - 1)])
    if s["tipo"] == "f":
        im = cartao_final(tl); rgb = im.convert("RGB")
        if PREVIEW: rgb.save(OUT.replace(".mp4", f"-{np_}.png")); np_ += 1
        else: enc.stdin.write(rgb.tobytes())
        continue
    if s["tipo"] == "p":
        idx = [x for x in segs if x["tipo"] == "p"].index(s)
        z = 1.0 + 0.10 * idx + 0.02 * tl / max(0.1, s["t1"] - s["t0"])   # leve aproximação, cada fala mais perto
        im = profissional(t, ab, z).convert("RGBA")
    else:
        fr = TK[s["take"]]; im = Image.fromarray(fr[min(int(tl * FPS), len(fr) - 1)]).convert("RGBA")
        pip(im, t, ab)
    d = ImageDraw.Draw(im, "RGBA")
    handle(d)
    if s["tipo"] == "t": tag_take(d); rotulo_pip(d)
    else: aviso_personagem(d)
    legenda(d, s, tl)
    rgb = im.convert("RGB")
    if PREVIEW: rgb.save(OUT.replace(".mp4", f"-{np_}.png")); np_ += 1
    else: enc.stdin.write(rgb.tobytes())
if enc: enc.stdin.close(); enc.wait()
print(f"{PAC}: {TOTAL:.1f}s, {NF} quadros")
