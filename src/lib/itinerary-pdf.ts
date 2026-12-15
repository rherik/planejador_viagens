import { jsPDF } from "jspdf";
import type { TollEstimate } from "./route-costs.ts";
import type { VehicleProfile, RouteCostEstimate } from "./route-costs.ts";

export type ItineraryPdfData = {
  generatedAt: string;
  planLabel?: string;
  route: {
    origin: string;
    destination: string;
    departureAt: string;
    minimumArrivalAt: string;
    plannedArrivalAt: string;
    daylightOnly: boolean;
  };
  vehicle: VehicleProfile;
  costs: RouteCostEstimate;
  tolls: TollEstimate | null;
  stops: string[];
  packingItems: string[];
  summary?: string;
  warnings: string[];
};

function money(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}

export function formatItineraryPdfLines(data: ItineraryPdfData): string[] {
  const lines = [
    `ROTA — ${data.route.origin} → ${data.route.destination}`,
    `Gerado em ${data.generatedAt}${data.planLabel ? ` · ${data.planLabel}` : ""}`,
    `Saída: ${formatDateTime(data.route.departureAt)}`,
    `Chegada mínima estimada: ${formatDateTime(data.route.minimumArrivalAt)}`,
    `Chegada planejada: ${formatDateTime(data.route.plannedArrivalAt)}`,
    `Preferência: ${data.route.daylightOnly ? "somente durante o dia (janela estimada 06h–18h)" : "dia e noite"}`,
    "",
    "VEÍCULO E PARÂMETROS",
    `${data.vehicle.name} (${data.vehicle.vehicleClass === "car" ? "automóvel categoria 1" : "motocicleta"})`,
    `${data.vehicle.consumptionKmPerL} km/L · tanque ${data.vehicle.tankLiters} L · ${money(data.vehicle.fuelPricePerL)}/L`,
    `${data.costs.distanceKm.toLocaleString("pt-BR")} km · ${data.costs.fuelLiters.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} L estimados · autonomia ${data.costs.rangeKm.toLocaleString("pt-BR")} km · ${data.costs.refuelStops} abastecimentos após sair com tanque cheio`,
    "",
    "ROTEIRO E PARADAS",
    ...data.stops.map((stop, index) => `${index + 1}. ${stop}`),
    ...(data.summary ? ["", "RESUMO DA IA", data.summary] : []),
    "",
    "PEDÁGIOS — TARIFA BÁSICA, SEM DESCONTO DE TAG",
    data.tolls && data.costs.tollCostBRL !== null
      ? `${data.tolls.plazaCount} praças no trajeto · ${data.costs.chargedTollCount ?? 0} cobradas para este veículo · total ${money(data.costs.tollCostBRL)}`
      : "Quantidade e tarifas não disponíveis para esta rota; pedágios fora do total.",
    ...(data.tolls && data.costs.tollCostBRL !== null
      ? data.tolls.items.map(
          (toll) =>
            `${toll.name} — ${toll.concession}: ${toll.exempt ? "isenta para moto" : money(toll.amountBRL)} (${toll.tariffReference}, ${toll.tariffUpdatedAt})`,
        )
      : ["Consulte a concessionária da rota para verificar praças e tarifas."]),
    "",
    "CUSTOS CONHECIDOS",
    `Combustível: ${money(data.costs.fuelCostBRL)}`,
    `Pedágios: ${data.costs.tollCostBRL === null ? "não informados; fora do total" : money(data.costs.tollCostBRL)}`,
    `Hospedagem informada: ${data.costs.lodgingCostProvided ? money(data.costs.lodgingCostsBRL) : "não informada; fora do total"}`,
    `Total estimado conhecido: ${money(data.costs.totalKnownCostBRL)}`,
    "",
    "ITENS A LEVAR",
    ...(data.packingItems.length
      ? data.packingItems.map((item) => `• ${item}`)
      : ["Nenhum item adicional informado."]),
    "",
    "FONTES E RESSALVAS",
    "Tarifas de pedágio conforme links oficiais apresentados na plataforma; podem mudar e descontos de TAG não estão incluídos.",
    "Consumo, combustível e hospedagem são estimativas/valores informados pelo usuário. Confirme os dados, a rota e as condições da via antes da viagem.",
    ...data.warnings.map((warning) => `Atenção: ${warning}`),
  ];
  return lines;
}

function filenamePart(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "local";
}

export function itineraryPdfFilename(origin: string, destination: string): string {
  return `roteiro-${filenamePart(origin)}-a-${filenamePart(destination)}.pdf`;
}

export function createItineraryPdf(data: ItineraryPdfData): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 16;
  const right = 16;
  const width = doc.internal.pageSize.getWidth() - left - right;
  const bottom = doc.internal.pageSize.getHeight() - 16;
  let y = 18;

  for (const line of formatItineraryPdfLines(data)) {
    const isHeading = line === line.toUpperCase() && line.length > 0;
    doc.setFont("helvetica", isHeading ? "bold" : "normal");
    doc.setFontSize(isHeading ? 11 : 9);
    const wrapped = doc.splitTextToSize(line || " ", width) as string[];
    const height = Math.max(4.5, wrapped.length * 4.5);
    if (y + height > bottom) {
      doc.addPage();
      y = 18;
    }
    doc.text(wrapped, left, y);
    y += height + (isHeading ? 2 : 0.8);
  }

  return doc;
}

export function downloadItineraryPdf(data: ItineraryPdfData): void {
  createItineraryPdf(data).save(itineraryPdfFilename(data.route.origin, data.route.destination));
}
