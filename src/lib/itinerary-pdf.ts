import { jsPDF } from "jspdf";
import type { TollEstimate } from "./route-costs.ts";
import type { VehicleProfile, RouteCostEstimate } from "./route-costs.ts";

const PRIMARY_R = 196;
const PRIMARY_G = 98;
const PRIMARY_B = 45; // #c4622d
const TEXT_R = 28;
const TEXT_G = 25;
const TEXT_B = 21; // #1c1915 (dark mode)
const MUTED_R = 90;
const MUTED_G = 86;
const MUTED_B = 79; // #5e584f
const LINE_R = 214;
const LINE_G = 208;
const LINE_B = 198;

const PIX_KEY = "fe628783-9bf4-4ad9-8028-f238f98f5a5c";

export type ItineraryPdfData = {
  generatedAt: string;
  planLabel?: string;
  route: {
    origin: string;
    destination: string;
    originCoords?: { lat: number; lon: number };
    destinationCoords?: { lat: number; lon: number };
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

function buildGoogleMapsUrl(data: ItineraryPdfData): string {
  const points: string[] = [];
  if (data.route.originCoords) {
    points.push(`${data.route.originCoords.lat},${data.route.originCoords.lon}`);
  }
  const dest = data.route.destinationCoords || data.route.originCoords;
  if (dest) {
    points.push(`${dest.lat},${dest.lon}`);
  }
  return `https://www.google.com/maps/dir/${points.join("/")}`;
}

function buildWazeUrl(data: ItineraryPdfData): string {
  const points: string[] = [];
  if (data.route.originCoords) {
    points.push(`${data.route.originCoords.lat},${data.route.originCoords.lon}`);
  }
  const dest = data.route.destinationCoords || data.route.originCoords;
  if (dest) {
    points.push(`${dest.lat},${dest.lon}`);
  }
  return `https://www.waze.com/ul?ll=${points.join(",")}&navigate=yes`;
}

export function formatItineraryPdfLines(data: ItineraryPdfData): string[] {
  const lines = [
    `ROTA — ${data.route.origin} → ${data.route.destination}`,
    `Gerado em ${data.generatedAt}${data.planLabel ? ` · ${data.planLabel}` : ""}`,
    `Saída: ${formatDateTimeLong(data.route.departureAt)}`,
    `Chegada mínima estimada: ${formatDateTimeLong(data.route.minimumArrivalAt)}`,
    `Chegada planejada: ${formatDateTimeLong(data.route.plannedArrivalAt)}`,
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
    "NAVEGAR",
    `Google Maps: ${buildGoogleMapsUrl(data)}`,
    `Waze: ${buildWazeUrl(data)}`,
    "",
    "DOUE AO PROJETO",
    `Pix (chave aleatória): ${PIX_KEY}`,
    `Link de doação: https://github.com/sponsors/rherik`,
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
  const left = 18;
  const right = 18;
  const width = doc.internal.pageSize.getWidth() - left - right;
  const bottom = doc.internal.pageSize.getHeight() - 20;
  let y = 12;

  // Header: Logo/Title with accent color
  doc.setTextColor(PRIMARY_R, PRIMARY_G, PRIMARY_B);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("Rota Livre", left, y);
  y += 10;

  // Subtitle
  doc.setFontSize(12);
  doc.setTextColor(TEXT_R, TEXT_G, TEXT_B);
  doc.setFont("helvetica", "normal");
  doc.text("Planejador pessoal de viagens rodoviárias", left, y);
  y += 8;

  // Accent line
  doc.setDrawColor(PRIMARY_R, PRIMARY_G, PRIMARY_B);
  doc.setLineWidth(0.5);
  doc.line(left, y, left + width, y);
  y += 12;

  // QR Code for Pix Donation (top right)
  const qrSize = 25;
  doc.setFillColor(255, 255, 255);
  doc.rect(width - qrSize - 8, 12, qrSize + 4, qrSize + 8, "F");
  doc.setDrawColor(LINE_R, LINE_G, LINE_B);
  doc.rect(width - qrSize - 8, 12, qrSize + 4, qrSize + 8);
  // Note: QR code will be visible in digital version, but cannot embed in PDF easily
  // We print the URL and key for manual access
  y = Math.max(y, 12);

  // Main content
  const lines = formatItineraryPdfLines(data);
  for (const line of lines) {
    const isHeading = line === line.toUpperCase() && line.length > 0 && !line.startsWith("•") && !line.startsWith("http");
    const isUrl = line.startsWith("http") || line.includes("google.com") || line.includes("waze.com");
    const isDonation = line.includes("Pix") || line.includes("DOUE");

    if (isDonation) {
      doc.setTextColor(PRIMARY_R, PRIMARY_G, PRIMARY_B);
      doc.setFont("helvetica", "bold");
    } else if (isHeading) {
      doc.setTextColor(TEXT_R, TEXT_G, TEXT_B);
      doc.setFont("helvetica", "bold");
    } else if (isUrl) {
      // URLs in blue-ish color
      doc.setTextColor(50, 50, 200);
      doc.setFont("helvetica", "italic");
    } else {
      doc.setTextColor(TEXT_R, TEXT_G, TEXT_B);
      doc.setFont("helvetica", "normal");
    }

    doc.setFontSize(isHeading || isDonation ? 11 : 8.5);
    const wrapped = doc.splitTextToSize(line || " ", width) as string[];
    const lineHeight = Math.max(5, wrapped.length * 4.5);
    if (y + lineHeight > bottom) {
      doc.addPage();
      y = 12;
    }
    doc.text(wrapped, left, y);
    y += lineHeight + (isHeading || isDonation ? 1.5 : 0.5);
  }

  // Footer with attribution
  y += 5;
  doc.setTextColor(MUTED_R, MUTED_G, MUTED_B);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("Gerado por Rota Livre - Planejador de viagens rodoviárias", left, bottom - 5);

  // Footer divider
  doc.setDrawColor(LINE_R, LINE_G, LINE_B);
  doc.setLineWidth(0.2);
  doc.line(left, bottom - 2, left + width, bottom - 2);

  // Page number
  doc.setFontSize(7);
  doc.setTextColor(MUTED_R, MUTED_G, MUTED_B);
  doc.text(`Pix do projeto: ${PIX_KEY}`, left, bottom + 2);

  return doc;
}

export function downloadItineraryPdf(data: ItineraryPdfData): void {
  createItineraryPdf(data).save(itineraryPdfFilename(data.route.origin, data.route.destination));
}