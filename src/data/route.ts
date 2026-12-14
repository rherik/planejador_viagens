export type PlanId = "pedido" | "seguro" | "dividido";
export type Kind = "start" | "fuel" | "food" | "sleep" | "caution" | "arrive";

export type Stop = {
  id: string;
  name: string;
  km: number;
  lat: number;
  lng: number;
  kinds: Kind[];
  headline: string;
  detail: string;
  plans: PlanId[];
  link?: { href: string; label: string; price: string };
};

export const DISTANCE_KM = 1160;
export const TANK_L = 15;
export const USABLE_L = 11;
export const KM_PER_L_PLAN = 26;
export const KM_PER_L_EASY = 30;
export const GAS_BRL = 6.4;

export const liters = (kmPerL: number) => DISTANCE_KM / kmPerL;
export const fuelCost = (kmPerL: number) => Math.round(liters(kmPerL) * GAS_BRL);
export const fillsAfterStart = (kmPerL: number) =>
  Math.max(1, Math.ceil((DISTANCE_KM - TANK_L * kmPerL) / (USABLE_L * kmPerL)));

const booking = (city: string) =>
  `https://www.booking.com/searchresults.pt-br.html?ss=${encodeURIComponent(city)}&checkin=2027-01-04&checkout=2027-01-05&group_adults=1&no_rooms=1&group_children=0`;

export const stops: Stop[] = [
  {
    id: "rio",
    name: "Rio de Janeiro",
    km: 0,
    lat: -22.811,
    lng: -43.31,
    kinds: ["start", "fuel"],
    headline: "Saída com tanque cheio, antes do sol forte",
    detail:
      "Entre na BR-040 pela Washington Luís (sentido Petrópolis), não pela cidade. Saia por volta das 5h. Segunda depois do Ano Novo: a serra enche de retorno de feriado.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "serra",
    name: "Serra de Petrópolis",
    km: 70,
    lat: -22.505,
    lng: -43.179,
    kinds: ["caution"],
    headline: "Trecho mais perigoso do dia, e é o primeiro",
    detail:
      "Curva fechada, caminhão, piso molhado e neblina. Em janeiro a chuva chega de repente. Ande na sua faixa, sem pressa, e não ultrapasse em faixa contínua. A descida esfria: jaqueta fechada.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "jf",
    name: "Juiz de Fora",
    km: 250,
    lat: -21.764,
    lng: -43.35,
    kinds: ["fuel", "food"],
    headline: "Primeiro café e uma olhada no tanque",
    detail:
      "Uns 4h depois da saída, com a serra para trás. Complete o tanque mesmo se ainda tiver metade: o posto seguinte barato fica longe, e a gasolina aqui costuma ser das mais caras de Minas (média recente perto de R$ 6,63). Coma pouco. Banheiro, água, corrente.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "barbacena",
    name: "Barbacena",
    km: 360,
    lat: -21.226,
    lng: -43.774,
    kinds: ["caution"],
    headline: "Neblina no alto da Mantiqueira",
    detail:
      "De manhã e no fim da tarde o trecho fecha em nevoeiro. Farol baixo, distância do caminhão da frente, e se não enxergar a faixa, pare num posto. Não é lugar de recuperar tempo.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "bh",
    name: "Belo Horizonte",
    km: 450,
    lat: -19.917,
    lng: -43.934,
    kinds: ["food", "sleep", "fuel"],
    headline: "Almoço, ou a noite da primeira viagem",
    detail:
      "Pelo anel, siga as placas Brasília e não entre na cidade se for só passar. Se for dormir aqui, saia com calma no retorno do dia 5: ainda faltam cerca de 710 km, o que dá tarde, não manhã. Diária de janeiro sobe por causa do feriado.",
    plans: ["pedido", "seguro", "dividido"],
    link: {
      href: booking("Belo Horizonte"),
      label: "Buscar diária em BH, 4 a 5/1",
      price:
        "Filtre pelo menor preço. Hostel e pousada simples costumam ficar abaixo de hotel de beira de estrada.",
    },
  },
  {
    id: "sete",
    name: "Sete Lagoas",
    km: 520,
    lat: -19.466,
    lng: -44.247,
    kinds: ["fuel"],
    headline: "Gasolina mais barata do meio do caminho",
    detail:
      "Na semana de 6 a 12/12/2026 a ANP mediu a gasolina comum aqui a R$ 5,96, contra R$ 6,63 em Juiz de Fora. Se o tanque ainda der, espere este posto em vez de encher no anel de BH.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "curvelo",
    name: "Curvelo",
    km: 640,
    lat: -18.756,
    lng: -44.431,
    kinds: ["food", "sleep", "caution"],
    headline: "Última cidade grande antes do cerrado",
    detail:
      "Almoço leve se você saiu cedo e não comeu em BH. Daqui em diante a BR-040 é reta, quente e com pouco posto. Se o sol já estiver baixo, durma aqui em vez de seguir. Chegar de noite em Paracatu, na primeira viagem, não compensa.",
    plans: ["seguro", "dividido"],
    link: {
      href: booking("Curvelo"),
      label: "Buscar diária em Curvelo, 4 a 5/1",
      price: "Opção se BH passar do horário e ainda houver luz.",
    },
  },
  {
    id: "tres",
    name: "Três Marias",
    km: 780,
    lat: -18.205,
    lng: -45.242,
    kinds: ["fuel", "caution", "food"],
    headline: "Abasteça de novo. Não conte com o próximo",
    detail:
      "Reta longa, gado e bicho na pista no fim da tarde. Encha o tanque aqui mesmo com margem. Água e algo salgado, não uma refeição pesada. Se estiver cansado, pare: o sono nessa reta é o acidente típico.",
    plans: ["pedido", "seguro", "dividido"],
  },
  {
    id: "paracatu",
    name: "Paracatu",
    km: 910,
    lat: -17.222,
    lng: -46.875,
    kinds: ["sleep", "food", "fuel"],
    headline: "Pernoite possível, mas a manhã do dia 5 fica justa",
    detail:
      "Ainda faltam cerca de 250 km, umas 3h30 com parada. Saindo às 6h você entra em Brasília no fim da manhã, não às 8h. Referência recente de diária simples: BG Hospedagens por volta de R$ 135 (noite perto de 1º de janeiro, coleta de novembro de 2026). Janeiro pode estar mais caro. Reserve antes.",
    plans: ["pedido", "dividido"],
    link: {
      href: booking("Paracatu, Minas Gerais"),
      label: "Booking Paracatu, 4 a 5/1/2027",
      price: "A partir de cerca de R$ 135 na referência recente. Confirme o valor na data.",
    },
  },
  {
    id: "cristalina",
    name: "Cristalina",
    km: 1040,
    lat: -16.768,
    lng: -47.614,
    kinds: ["sleep", "fuel", "caution"],
    headline: "Única parada que entrega Brasília de manhã",
    detail:
      "Faltam cerca de 120 km, 1h40. O problema é chegar aqui no dia 4: são uns 1.040 km, 14h ou mais de guidão, com as últimas horas no escuro. Para a primeira interestadual, eu não faria. Se fizer, saia do Rio às 5h, não pare longo, e não negocie a serra.",
    plans: ["pedido", "dividido"],
    link: {
      href: booking("Cristalina, Goiás"),
      label: "Booking Cristalina, 4 a 5/1/2027",
      price:
        "Diárias vistas na cidade em geral entre R$ 150 e R$ 250. O valor de 4 de janeiro só aparece na busca.",
    },
  },
  {
    id: "bsb",
    name: "Brasília",
    km: 1160,
    lat: -15.794,
    lng: -47.882,
    kinds: ["arrive"],
    headline: "Plano Piloto pela BR-040 e DF-003",
    detail:
      "No cronograma apertado, saindo de Cristalina ao amanhecer, a chegada cabe na manhã. No plano de primeira viagem, saindo de BH ou Curvelo, a chegada é à tarde ou no começo da noite do dia 5. Entre devagar: o trânsito do Eixão não é reta de Minas.",
    plans: ["pedido", "seguro", "dividido"],
    link: {
      href: booking("Brasília"),
      label: "Buscar hospedagem em Brasília, 4 a 5/1/2027",
      price:
        "A data pode ter alta procura. Não há tarifa confirmada aqui; confira preço, disponibilidade e estacionamento para a moto antes de reservar.",
    },
  },
];

export const prep = [
  {
    id: "docs",
    title: "Documento em dia",
    text: "CNH, CRLV digital no celular e um papel impresso. Seguro, se tiver. Avise alguém do horário em que pretende parar.",
  },
  {
    id: "bike",
    title: "Moto na véspera, não na hora",
    text: "Óleo na janela do lado direito, líquido de arrefecimento no reservatório com o motor frio, folga da embreagem em 2–3 mm, corrente lubrificada, pneus calibrados e com sulco.",
  },
  {
    id: "pneu",
    title: "O spray não substitui câmara",
    text: "A 411 usa câmara. O spray é quebra-galho até um borracheiro. Leve bomba. Em roda raiada, furo grande não fecha com spray.",
  },
  {
    id: "chuva",
    title: "Capa de chuva no alcance da mão",
    text: "Janeiro dá pancada de tarde na serra e em Minas. Capa, luva que não escorregue molhada e uma muda já separada, que você tem.",
  },
  {
    id: "ritmo",
    title: "Cruzeiro de 90 a 100 km/h",
    text: "A 411 fica folgada aí. A 120 o consumo cai, o motor esquenta e o erro custa mais. Primeira viagem longa: pare 10 minutos a cada 2 horas.",
  },
  {
    id: "noite",
    title: "Sem estrada depois do anoitecer",
    text: "Entre Curvelo e Paracatu há reta, sono e animal na pista. O pôr do sol em janeiro é perto das 18h45. Se não chegou na pousada com luz, pare na cidade em que estiver.",
  },
];
