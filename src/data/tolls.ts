export type TollVehicleClass = "car" | "motorcycle";

export type TollPlaza = {
  id: string;
  concession: string;
  name: string;
  carCategory: "1";
  carPriceBRL: number;
  motorcycleExempt: true;
  tariffReference: string;
  tariffSourceUrl: string;
  tariffUpdatedAt: string;
  note?: string;
};

const eloviasTariffUrl =
  "https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/elovias/revisoes-e-reajustes/2025/sei_36692633_nota_tecnica___antt_10679.pdf/%40%40download/file";
const eprTariffUrl =
  "https://www.gov.br/antt/pt-br/assuntos/ultimas-noticias/antt-aprova-revisao-tarifaria-da-epr-via-mineira-e-reforca-compromisso-com-equilibrio-transparencia-e-servico-ao-usuario";
const viaCristaisTariffUrl =
  "https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/via-cristais/revisoes-e-reajustes/tarifas-de-pedagio";

/**
 * Official tariff data for the Rio de Janeiro → Brasília direction.
 * Car prices are category 1 (two axles, single wheels). Motorcycle tolls are
 * exempt on the listed concessions. Elovias P3A is the free-flow replacement
 * for the former Simão Pereira plaza, so it is counted once.
 */
export const TOLL_PLAZAS: TollPlaza[] = [
  {
    id: "elovias-xerem",
    concession: "Elovias",
    name: "Xerém (P1)",
    carCategory: "1",
    carPriceBRL: 21,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Elovias",
    tariffSourceUrl: eloviasTariffUrl,
    tariffUpdatedAt: "2025-11-04",
  },
  {
    id: "elovias-areal",
    concession: "Elovias",
    name: "Areal (P2)",
    carCategory: "1",
    carPriceBRL: 21,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Elovias",
    tariffSourceUrl: eloviasTariffUrl,
    tariffUpdatedAt: "2025-11-04",
  },
  {
    id: "elovias-simao-pereira",
    concession: "Elovias",
    name: "Simão Pereira (P3A, free-flow)",
    carCategory: "1",
    carPriceBRL: 21,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Elovias e início do P3A",
    tariffSourceUrl:
      "https://www.gov.br/antt/pt-br/assuntos/ultimas-noticias-antt/antt-autoriza-cobranca-de-pedagio-eletronico-free-flow-na-br-040-em-simao-pereira-mg/",
    tariffUpdatedAt: "2026-11-16",
    note: "O P3A free-flow substitui a praça P3; não some os dois pontos.",
  },
  {
    id: "epr-barbacena",
    concession: "EPR Via Mineira",
    name: "Barbacena",
    carCategory: "1",
    carPriceBRL: 13.6,
    motorcycleExempt: true,
    tariffReference: "ANTT — reajuste EPR Via Mineira",
    tariffSourceUrl: eprTariffUrl,
    tariffUpdatedAt: "2026-02-06",
  },
  {
    id: "epr-conselheiro-lafaiete",
    concession: "EPR Via Mineira",
    name: "Conselheiro Lafaiete",
    carCategory: "1",
    carPriceBRL: 13.6,
    motorcycleExempt: true,
    tariffReference: "ANTT — reajuste EPR Via Mineira",
    tariffSourceUrl: eprTariffUrl,
    tariffUpdatedAt: "2026-02-06",
  },
  {
    id: "epr-itabirito",
    concession: "EPR Via Mineira",
    name: "Itabirito",
    carCategory: "1",
    carPriceBRL: 13.6,
    motorcycleExempt: true,
    tariffReference: "ANTT — reajuste EPR Via Mineira",
    tariffSourceUrl: eprTariffUrl,
    tariffUpdatedAt: "2026-02-06",
  },
  {
    id: "via-cristais-capim-branco",
    concession: "Via Cristais",
    name: "Capim Branco (P7)",
    carCategory: "1",
    carPriceBRL: 16.6,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-curvelo",
    concession: "Via Cristais",
    name: "Curvelo (P6)",
    carCategory: "1",
    carPriceBRL: 12.5,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-felixlandia",
    concession: "Via Cristais",
    name: "Felixlândia (P5)",
    carCategory: "1",
    carPriceBRL: 12.3,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-sao-goncalo",
    concession: "Via Cristais",
    name: "São Gonçalo do Abaeté (P4)",
    carCategory: "1",
    carPriceBRL: 12.2,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-joao-pinheiro",
    concession: "Via Cristais",
    name: "João Pinheiro (P3)",
    carCategory: "1",
    carPriceBRL: 12.4,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-lagoa-grande",
    concession: "Via Cristais",
    name: "Lagoa Grande (P2)",
    carCategory: "1",
    carPriceBRL: 12.2,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
  {
    id: "via-cristais-paracatu",
    concession: "Via Cristais",
    name: "Paracatu (P1)",
    carCategory: "1",
    carPriceBRL: 12.1,
    motorcycleExempt: true,
    tariffReference: "ANTT — tarifa Via Cristais",
    tariffSourceUrl: viaCristaisTariffUrl,
    tariffUpdatedAt: "2026-09-10",
  },
];
