import { budgetSlices, sectorPolygon } from "./budget-chart.ts";
import { BUDGET_CATEGORIES, type TripBudget } from "./trip-budget.ts";
import { jsPDF } from "jspdf";
import type { TollEstimate } from "./route-costs.ts";
import { floorSafeDistanceKm, type VehicleProfile, type RouteCostEstimate } from "./route-costs.ts";

const PRIMARY_R = 196;
const PRIMARY_G = 98;
const PRIMARY_B = 45; // #c4622d
const TEXT_R = 28;
const TEXT_G = 25;
const TEXT_B = 21; // #1c1915 (dark mode)
const MUTED_R = 90;
const MUTED_G = 86;
const MUTED_B = 79; // #5e584f

const PIX_KEY = "fe628783-9bf4-4ad9-8028-f238f98f5a5c";

export type ItineraryPdfData = {
  generatedAt: string;
  planLabel?: string;
  route: {
    origin: string;
    destination: string;
    originCoords?: { lat: number; lon: number };
    destinationCoords?: { lat: number; lon: number };
    waypoints?: Array<{ lat: number; lon: number }>;
    departureAt: string;
    minimumArrivalAt: string;
    plannedArrivalAt: string;
    daylightOnly: boolean;
  };
  timing?: {
    baseArrivalAt: string;
    baseDrivingMinutes: number;
    selectedRouteDrivingMinutes: number;
    restMinutes: number;
    marginMinutes: number;
    daylightWaitMinutes: number;
  };
  vehicle: VehicleProfile;
  costs: RouteCostEstimate;
  budget?: TripBudget;
  tolls: TollEstimate | null;
  tollsPartial?: boolean;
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

function formatDateTimeLong(value: string): string {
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

function navigationUrls(data: ItineraryPdfData) {
  const { originCoords, destinationCoords, waypoints = [] } = data.route;
  if (!destinationCoords) return { google: null, waze: null };
  const coords = ({ lat, lon }: { lat: number; lon: number }) => `${lat},${lon}`;
  const google = new URL("https://www.google.com/maps/dir/");
  google.searchParams.set("api", "1");
  if (originCoords) google.searchParams.set("origin", coords(originCoords));
  google.searchParams.set("destination", coords(destinationCoords));
  google.searchParams.set("travelmode", "driving");
  if (waypoints.length) google.searchParams.set("waypoints", waypoints.slice(0, 3).map(coords).join("|"));
  const waze = new URL("https://www.waze.com/ul");
  waze.searchParams.set("ll", coords(destinationCoords));
  waze.searchParams.set("navigate", "yes");
  return { google: google.toString(), waze: waze.toString() };
}

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h${rest ? ` ${rest} min` : ""}` : `${rest} min`;
}

const numberLabel = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function formatItineraryPdfLines(data: ItineraryPdfData): string[] {
  const links = navigationUrls(data);
  const timing = data.timing;
  const costs = data.costs;
  const lines = [
    `ROTA — ${data.route.origin} → ${data.route.destination}`,
    `Gerado em ${data.generatedAt}${data.planLabel ? ` · ${data.planLabel}` : ""}`,
    `Saída: ${formatDateTimeLong(data.route.departureAt)}`,
    `Chegada mínima estimada / Chegada sem paradas: ${formatDateTimeLong(timing?.baseArrivalAt ?? data.route.minimumArrivalAt)}`,
    `Com sua margem: ${formatDateTimeLong(data.route.plannedArrivalAt)}`,
    ...(timing ? [
      `Rota direta: ${durationLabel(timing.baseDrivingMinutes)} (estimativa do roteador; limite legal por trecho indisponível).`,
      `Rota escolhida: ${durationLabel(timing.selectedRouteDrivingMinutes)}`,
      `Pausas: ${durationLabel(timing.restMinutes)} · Margem: ${durationLabel(timing.marginMinutes)} · Espera diurna: ${durationLabel(timing.daylightWaitMinutes)}`,
      `Tempo total decorrido: ${durationLabel(timing.selectedRouteDrivingMinutes + timing.restMinutes + timing.marginMinutes + timing.daylightWaitMinutes)}`,
    ] : []),
    `Preferência: ${data.route.daylightOnly ? "somente durante o dia (janela estimada 06h–18h)" : "dia e noite"}`,
    "",
    "VEÍCULO E PARÂMETROS",
    `${data.vehicle.name} (${data.vehicle.vehicleClass === "car" ? "automóvel categoria 1" : "motocicleta"})`,
    `${data.vehicle.consumptionKmPerL} km/L · tanque ${data.vehicle.tankLiters} L · ${money(data.vehicle.fuelPricePerL)}/L`,
    `Distância: ${numberLabel(costs.distanceKm)} km · ${numberLabel(costs.fuelLiters)} L estimados consumidos no trajeto.`,
    `Autonomia teórica: ${numberLabel(costs.rangeKm)} km (tanque total).`,
    ...(costs.reserveKnown ? [
      `Até a reserva: ${numberLabel(costs.rangeBeforeReserveKm)} km · Reserva: ${numberLabel(costs.reserveLiters)} L.`,
      `Margem de segurança: ${costs.safetyMarginPercent}% · Marco recomendado: ${numberLabel(floorSafeDistanceKm(costs.safeRangeKm))} km · ${costs.refuelStops} abastecimentos estimados.`,
      `Mínimo a comprar: ${numberLabel(costs.minimumRoutePurchaseLiters)} L saindo com tanque cheio; a compra real depende dos volumes e locais abastecidos.`,
    ] : ["Reserva não informada; confirme o combustível utilizável antes de calcular marcos de abastecimento."]),
    "Confirme posto aberto, acessível e com combustível compatível; o marco não indica um posto verificado.",
    "",
    "ROTEIRO E PARADAS",
    ...data.stops.map((stop, index) => `${index + 1}. ${stop}`),
    ...(data.summary ? ["", "RESUMO DA IA", data.summary] : []),
    "",
    "PEDÁGIOS — TARIFA BÁSICA, SEM DESCONTO DE TAG",
    data.tolls && data.costs.tollCostBRL !== null
      ? `${data.tolls.plazaCount} ${data.tollsPartial ? "possíveis passagens com tarifa conhecida (subtotal parcial)" : "praças no trajeto"} · ${data.costs.chargedTollCount ?? 0} cobradas para este veículo · total ${money(data.costs.tollCostBRL)}`
      : "Quantidade e tarifas não disponíveis para esta rota; pedágios fora do total.",
    ...(data.tolls && data.costs.tollCostBRL !== null
      ? data.tolls.items.map(
          (toll) =>
            `${toll.name} — ${toll.concession}: ${toll.exempt ? "isenta para moto" : money(toll.amountBRL)} (${toll.tariffReference}, ${toll.tariffUpdatedAt})`,
        )
      : ["Consulte a concessionária da rota para verificar praças e tarifas."]),
    "",
    "CUSTOS BÁSICOS CONHECIDOS",
    `Combustível: ${money(data.costs.fuelCostBRL)}`,
    `Pedágios: ${data.costs.tollCostBRL === null ? "não informados; fora do total" : money(data.costs.tollCostBRL)}`,
    `Hospedagem informada: ${data.costs.lodgingCostProvided ? money(data.costs.lodgingCostsBRL) : "não informada; fora do total"}`,
    `Total estimado conhecido: ${money(data.costs.totalKnownCostBRL)}`,
    "",
    ...(data.budget ? ["ORÇAMENTO INTELIGENTE", ...data.budget.rows.map(row => `${row.label}: ${row.amount === null ? "não informado" : money(row.amount)}${row.source === "manual" ? " (informado)" : row.source === "calculated" ? " (estimativa automática)" : ""}`), `Total conhecido do orçamento: ${money(data.budget.total)}`, `Por viajante (${data.budget.travelers}): ${money(data.budget.perTraveler)}`, ...(data.budget.missing.length ? [`Total parcial. Não inclui: ${data.budget.missing.join(", ")}.`] : []), "Valores manuais substituem as estimativas; não alteram a autonomia nem as tarifas pesquisadas.", ""] : []),
    "ITENS A LEVAR",
    ...(data.packingItems.length
      ? data.packingItems.map((item) => `• ${item}`)
      : ["Nenhum item adicional informado."]),
    "",
    "NAVEGAR",
    ...(links.google && links.waze ? [`Google Maps: ${links.google}`, `Waze: ${links.waze}`, "Waze recalcula até o destino e não recebe paradas intermediárias.", ...((data.route.waypoints?.length ?? 0) > 3 ? ["Google Maps inclui apenas as três primeiras paradas; confira a rota completa."] : [])] : ["Coordenadas de destino não informadas; links indisponíveis."]),
    "",
    "DOUE AO PROJETO",
    `Pix (chave aleatória): ${PIX_KEY}`,
    `Link de doação: https://github.com/sponsors/rherik`,
    "",
    "FONTES E RESSALVAS",
    "Tarifas de pedágio conforme links oficiais apresentados na plataforma; podem mudar e descontos de TAG não estão incluídos.",
    "Consumo, combustível e hospedagem são estimativas/valores informados pelo usuário. O preço de combustível não é cotação em tempo real. Confirme os dados, a rota e as condições da via antes da viagem.",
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

// jsPDF's built-in Helvetica supports Latin-1 but not arbitrary Unicode.
function printable(value: string): string {
  return value.normalize("NFC")
    .replace(/→/g, "-").replace(/[–—]/g, "-").replace(/[•·]/g, "-")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/gu, "");
}

export function createItineraryPdf(data: ItineraryPdfData): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 18;
  const width = doc.internal.pageSize.getWidth() - 2 * left;
  const bottom = doc.internal.pageSize.getHeight() - 27;
  let y = 0;
  const startPage = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(PRIMARY_R, PRIMARY_G, PRIMARY_B);
    doc.text("Rota Livre", left, 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(MUTED_R, MUTED_G, MUTED_B);
    doc.text("Planejador pessoal de viagens rodoviárias", left, 24);
    y = 40;
  };
  const footer = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(MUTED_R, MUTED_G, MUTED_B);
    doc.text("Gerado por Rota Livre - Planejador de viagens rodoviárias", left, bottom + 9);
    doc.text(`Pix do projeto: ${PIX_KEY}`, left, bottom + 14);
  };
  startPage();
  let inBudget = false;
  for (const raw of formatItineraryPdfLines(data)) {
    if (raw === "ORÇAMENTO INTELIGENTE") {
      inBudget = true;
      if (data.budget) {
        if (y + 80 > bottom) { footer(); doc.addPage(); startPage(); }
        doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(TEXT_R,TEXT_G,TEXT_B);
        doc.text("ORÇAMENTO INTELIGENTE",left,y); y += 9;
        const cx=left+31, cy=y+29, radius=27;
        doc.setFillColor(235,235,235); doc.circle(cx,cy,radius,"F");
        for (const slice of budgetSlices(data.budget)) {
          const points=sectorPolygon(cx,cy,radius,slice.start,slice.end);
          doc.setFillColor(slice.color);
          doc.lines(points.slice(1).map((point,i)=>[point.x-points[i].x,point.y-points[i].y]),cx,cy,[1,1],"F",true);
        }
        doc.setFillColor(255,255,255); doc.circle(cx,cy,17,"F");
        doc.setTextColor(TEXT_R,TEXT_G,TEXT_B); doc.setFontSize(7); doc.text("Total conhecido",cx,cy-2,{align:"center"});
        doc.setFontSize(8); doc.text(printable(money(data.budget.total)),cx,cy+3,{align:"center",maxWidth:30});
        data.budget.rows.forEach((row,i)=>{
          const ly=y+4+i*7; doc.setFillColor(row.color); doc.roundedRect(left+65,ly-3,3,3,0.6,0.6,"F");
          doc.setTextColor(TEXT_R,TEXT_G,TEXT_B); doc.setFont("helvetica","normal"); doc.setFontSize(8);
          doc.text(printable(row.label),left+71,ly); doc.text(printable(row.amount===null?"-":`${money(row.amount)} (${data.budget!.total>0?(row.amount/data.budget!.total*100).toFixed(1):"0"}%)`),left+width,ly,{align:"right"});
        });
        y+=62; continue;
      }
    }
    if (raw === "ITENS A LEVAR") inBudget = false;
    const category = inBudget ? BUDGET_CATEGORIES.find(item => raw.startsWith(`${item.label}:`)) : undefined;
    const line = printable(raw);
    const isHeading = line.length > 0 && (line.startsWith("ROTA -") || line === line.toUpperCase());
    const url = line.match(/https:\/\/\S+$/)?.[0];
    const style = () => {
      doc.setFont("helvetica", isHeading ? "bold" : "normal");
      doc.setFontSize(isHeading ? 11 : 9);
      if (url) doc.setTextColor(40, 85, 160);
      else if (category) doc.setTextColor(category.color);
      else doc.setTextColor(TEXT_R, TEXT_G, TEXT_B);
    };
    style();
    const wrapped = doc.splitTextToSize(line || " ", width) as string[];
    for (const visualLine of wrapped) {
      if (y > bottom) {
        footer();
        doc.addPage();
        startPage();
        style();
      }
      doc.text(visualLine, left, y);
      if (url && visualLine.trim()) doc.link(left, y - 3.5, Math.min(width, doc.getTextWidth(visualLine)), 4.5, { url });
      y += isHeading ? 5.5 : 4.5;
    }
    y += isHeading ? 1.5 : 0.5;
  }
  footer();
  return doc;
}

export function downloadItineraryPdf(data: ItineraryPdfData): void {
  createItineraryPdf(data).save(itineraryPdfFilename(data.route.origin, data.route.destination));
}