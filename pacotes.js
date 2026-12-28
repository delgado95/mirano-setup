/*
 * CATÁLOGO DA MIRANO SETUP
 * Usado pela página de vendas (index.html) e pela tela de pagamento (checkout.html).
 *
 * id       → identificador na URL (checkout.html#joelho). Só letras minúsculas, números e hífen.
 * area     → uma das chaves de AREAS
 * preco    → valor em reais
 * link     → link de pagamento externo (Kiwify, Hotmart etc.). Deixe "" para usar o checkout.html (InfinitePay).
 * drive    → link da pasta com os takes. Aparece para o comprador depois que o pagamento é confirmado.
 * capa     → take que roda no card e no topo da página do pacote (arquivo em assets/takes, sem extensão)
 * amostras → takes que aparecem como amostra na página do pacote (assets/takes)
 * takes    → nome de cada take do pacote. A quantidade do pacote é contada daqui.
 * exemplo  → vídeo de um profissional usando os takes (assets/exemplos, sem extensão). Deixe "" se não tiver.
 */
/*
 * publico → quem atende essa área. Aparece na seção "Para quem é", nas páginas dos pacotes
 *           e nas descrições que o Google mostra. Escreva como as pessoas buscam.
 */
var AREAS = {
  orto: { nome: "Ortopedia", publico: "ortopedistas, cirurgiões de mão e fisioterapeutas" }
};

var PACOTES = [
  {
    id: "joelho", nome: "Joelho", area: "orto", preco: 97.00, link: "", drive: "",
    capa: "joelho-acido-hialuronico", exemplo: "joelho",
    amostras: ["joelho-meniscos", "joelho-artroscopia", "joelho-prp"],
    takes: [
      "Anel que revela o joelho", "Agulha de infiltração", "Líquido na cartilagem", "Joelho dobrando",
      "Tendão patelar sob carga", "Tendão patelar inflamando", "Tendão patelar recuperando",
      "Ligamento cruzado anterior", "Ligamento cruzado posterior", "Ligamento colateral medial", "Ligamento colateral lateral",
      "Meniscos", "Cirurgia do ligamento cruzado", "Infiltração guiada por ultrassom", "Ácido hialurônico",
      "Corticoide", "PRP", "Joelho com artrose", "Artroscopia", "Sutura de menisco", "Meniscectomia parcial",
      "Prótese total", "Prótese parcial", "Pessoa com dor no joelho"
    ]
  },
  {
    id: "punho-e-mao", nome: "Punho e mão", area: "orto", preco: 57.00, link: "", drive: "",
    capa: "punho-anatomia-da-mao", exemplo: "punho-e-mao",
    amostras: ["punho-mao-fechando", "punho-dedo-em-gatilho", "punho-placa"],
    takes: [
      "Anatomia da mão", "Ossos do punho", "Ligamentos da mão", "Tendões e dedos", "Nervos e artérias",
      "Mão fechando devagar", "Mão fechando realista", "Tendinite no punho", "Dedo em gatilho",
      "Punho operado com placa", "Pessoa com dor no punho"
    ]
  }
];

/* Temas que ainda vão entrar. Aparecem como "em breve" na página. */
var EM_BREVE = ["Ombro", "Coluna", "Quadril", "Tornozelo e pé"];

/*
 * Oferta extra no checkout: o outro pacote da mesma área com desconto.
 * oferta → preço do pacote quando ele entra como oferta junto com outro.
 */
PACOTES[0].oferta = 67.00; // Joelho como oferta
PACOTES[1].oferta = 37.00; // Punho e mão como oferta
function precoAdicional(p) { return p.oferta || p.preco; }
