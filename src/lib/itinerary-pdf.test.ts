import { calculateBudget, emptyBudget } from "./trip-budget.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { createItineraryPdf, formatItineraryPdfLines, itineraryPdfFilename, type ItineraryPdfData } from "./itinerary-pdf.ts";
import { TOLL_PLAZAS } from "../data/tolls.ts";
import { estimateRouteCosts, estimateTolls } from "./route-costs.ts";

test("uses a safe, route-specific name for arbitrary destinations", () => {
  assert.equal(
    itineraryPdfFilename("São Paulo, SP", "Brasília / DF"),
    "roteiro-sao-paulo-sp-a-brasilia-df.pdf",
  );
});

test("PDF lines contain vehicle, route, all toll plazas and estimated total", () => {
  const vehicle = {
    name: "Honda Civic (simulação)",
    vehicleClass: "car" as const,
    fuelType: "gasoline" as const,
    consumptionKmPerL: 10,
    tankLiters: 50,
    usableLiters: 45,
    fuelPricePerL: 6.4,
  };
  const costs = estimateRouteCosts({
    distanceKm: 1160,
    vehicle,
    lodgingCostsBRL: 500,
    tolls: estimateTolls("car"),
  });
  const lines = formatItineraryPdfLines({
    generatedAt: "14/12/2026",
    planLabel: "Viagem em dois dias",
    route: {
      origin: "Rio de Janeiro",
      destination: "Brasília",
      departureAt: "2027-01-03T06:00",
      minimumArrivalAt: "2027-01-04T07:00",
      plannedArrivalAt: "2027-01-04T09:00",
      daylightOnly: true,
    },
    vehicle,
    costs,
    tolls: estimateTolls("car"),
    stops: ["Rio de Janeiro", "Curvelo", "Brasília"],
    packingItems: ["capa de chuva", "kit de ferramentas"],
    summary: "Pernoite em Curvelo e viagem apenas com luz do dia.",
    warnings: ["Confirme tarifas e hospedagem antes de sair."],
  });
  const text = lines.join("\n");
  assert.match(text, /Honda Civic/);
  assert.match(text, /Rio de Janeiro.*Brasília/);
  assert.match(text, /Chegada mínima/);
  assert.match(text, /somente durante o dia/i);
  assert.match(text, /Curvelo/);
  assert.match(text, /13 praças/);
  assert.match(text, /Xerém/);
  assert.match(text, /Paracatu/);
  assert.match(text, /R\$\s*194,10/);
  assert.match(text, /R\$\s*1\.436,50/);
  assert.match(text, /Autonomia teórica.*500 km/i);
  assert.match(text, /Até a reserva.*450 km/i);
  assert.match(text, /Reserva.*5 L/i);
  assert.match(text, /Margem de segurança.*20%/i);
  assert.match(text, /Marco recomendado.*360 km/i);
  assert.match(text, /116 L.*consumidos.*trajeto/i);
  assert.match(text, /Mínimo a comprar.*71 L/i);
  assert.match(text, /compra real.*depende/i);
  assert.match(text, /preço.*não.*tempo real/i);
  assert.match(text, /posto.*aberto.*acessível.*combustível compatível/i);
  assert.match(text, /Confirme tarifas/);
  assert.equal(TOLL_PLAZAS.length, 13);
});

function pdfFixture(): ItineraryPdfData {
  const vehicle = {
    name: "Veículo de ensaio",
    vehicleClass: "car" as const,
    fuelType: "gasoline" as const,
    consumptionKmPerL: 12,
    tankLiters: 45,
    usableLiters: 40,
    fuelPricePerL: 6,
  };
  return {
    generatedAt: "16/12/2026",
    route: {
      origin: "Origem",
      destination: "Destino",
      departureAt: "2026-12-16T06:00:00",
      minimumArrivalAt: "2026-12-16T11:00:00",
      plannedArrivalAt: "2026-12-16T14:00:00",
      daylightOnly: false,
    },
    vehicle,
    costs: estimateRouteCosts({ distanceKm: 200, vehicle }),
    tolls: null,
    stops: [],
    packingItems: [],
    warnings: [],
  };
}

// PDF coordinates are in points, with the origin at the bottom left.
function pageCommands(doc: ReturnType<typeof createItineraryPdf>): string[][] {
  // jsPDF's declaration says number[], but runtime stores one string[] of operators per page.
  return (doc.internal.pages as unknown as string[][]).slice(1);
}

function textPlacements(doc: ReturnType<typeof createItineraryPdf>) {
  return pageCommands(doc).map((page) =>
    page.flatMap((command) =>
      [...command.matchAll(/([\d.]+) ([\d.]+) Td\n\(([^\n]*)\) Tj/g)].map((match) => ({
        x: Number(match[1]),
        y: Number(match[2]),
        text: match[3],
      })),
    ),
  );
}

test("PDF paginates every visual line, preserves long titles and all route entries", () => {
  const data = pdfFixture();
  data.route.origin = "Origem muito extensa ".repeat(18);
  data.route.destination = "Destino muito extenso ".repeat(18);
  data.summary = `${"Narrativa detalhada ".repeat(700)}FIM_DA_NARRATIVA`;
  data.stops = Array.from({ length: 600 }, (_, index) => `MARCADOR_${index + 1} ponto de parada`);
  const doc = createItineraryPdf(data);
  const pages = textPlacements(doc);
  assert.ok(pages.length > 4);
  const text = pages.flat().map(({ text }) => text).join(" ");
  for (let n = 1; n <= 600; n++) assert.match(text, new RegExp(`MARCADOR_${n}(?!\\d)`));
  assert.match(text, /FIM_DA_NARRATIVA/);
  assert.ok(pages[0].some(({ text }) => text.includes("Origem muito extensa")));
  const header = pages[0].find(({ text }) => text === "Rota Livre");
  const title = pages[0].find(({ text }) => text.startsWith("ROTA -"));
  assert.ok(header && title && header.y - title.y > 60, "route title must begin below the header");
  for (const page of pages) {
    for (const { x, y } of page) {
      assert.ok(x >= 40 && x <= 560, `text x=${x} outside horizontal margins`);
      assert.ok(y >= 30 && y <= 815, `text y=${y} outside vertical margins`);
    }
    assert.ok(page.some(({ text }) => text.includes("Gerado por Rota Livre")), "footer missing on page");
    assert.ok(page.some(({ text }) => text.includes("Pix do projeto")), "Pix footer missing on page");
  }
  assert.doesNotMatch(pageCommands(doc)[0].join("\n"), /\bre\b/);
});

test("PDF uses destination coordinates for Waze and full origin/destination for Google", () => {
  const data = pdfFixture();
  data.route.originCoords = { lat: -22.9068, lon: -43.1729 };
  data.route.destinationCoords = { lat: -15.7939, lon: -47.8828 };
  const doc = createItineraryPdf(data);
  const output = doc.output();
  assert.match(output, /google\.com\/maps\/dir\/\?api=1/);
  assert.match(output, /origin=-22\.9068%2C-43\.1729/);
  assert.match(output, /destination=-15\.7939%2C-47\.8828/);
  assert.match(output, /waze\.com\/ul\?ll=-15\.7939%2C-47\.8828&amp;navigate=yes|waze\.com\/ul\?ll=-15\.7939%2C-47\.8828&navigate=yes/);
  assert.match(output, /\/Subtype \/Link[\s\S]*?\/URI \(https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
  assert.match(output, /\/Subtype \/Link[\s\S]*?\/URI \(https:\/\/www\.waze\.com\/ul\?ll=-15\.7939%2C-47\.8828/);
  assert.doesNotMatch(output, /ll=-22\.9068/);
  const missing = createItineraryPdf(pdfFixture()).output();
  assert.doesNotMatch(missing, /waze\.com\/ul\?ll=/);
  assert.doesNotMatch(missing, /google\.com\/maps\/dir\/\s/);
});

test("PDF distinguishes direct base ETA from the selected route with rest and margin", () => {
  const data = pdfFixture();
  data.timing = {
    baseArrivalAt: "2026-12-16T10:00:00",
    baseDrivingMinutes: 240,
    selectedRouteDrivingMinutes: 300,
    restMinutes: 30,
    marginMinutes: 90,
    daylightWaitMinutes: 0,
  };
  const text = formatItineraryPdfLines(data).join("\n");
  assert.match(text, /Chegada sem paradas.*10:00/);
  assert.match(text, /estimativa do roteador.*limite.*indisponível/i);
  assert.match(text, /Com sua margem.*14:00/);
  assert.match(text, /Tempo total decorrido.*8h/);
  assert.match(text, /Rota escolhida.*5h/);
  assert.match(text, /Pausas.*30 min/);
  assert.match(text, /Margem.*1h 30 min/);
});

test("PDF does not print unsupported arrow and bullet glyphs", () => {
  const data = pdfFixture();
  data.route.origin = "São Paulo";
  data.route.destination = "Brasília";
  data.packingItems = ["água"];
  const content = pageCommands(createItineraryPdf(data)).flat().join("\n");
  assert.doesNotMatch(content, /[→•·–—]/);
});

test("PDF transliterates unsupported Unicode but preserves Portuguese accents", () => {
  const data = pdfFixture();
  data.summary = "São Paulo → Brasília • atenção — água ✓ 🚗";
  const content = pageCommands(createItineraryPdf(data)).flat().join("\n");
  assert.match(content, /RESUMO DA IA/);
  assert.equal(content.includes(String.fromCharCode(0)), false);
  assert.doesNotMatch(content, /[\ud800-\udfff✓🚗]/u);
});

test("PDF reports unknown tolls as unavailable instead of R$ 0", () => {
  const vehicle = {
    name: "Carro",
    vehicleClass: "car" as const,
    fuelType: "gasoline" as const,
    consumptionKmPerL: 10,
    tankLiters: 50,
    usableLiters: 45,
    fuelPricePerL: 6.4,
  };
  const costs = estimateRouteCosts({ distanceKm: 240, vehicle });
  const lines = formatItineraryPdfLines({
    generatedAt: "14/12/2026",
    planLabel: "Rota personalizada",
    route: {
      origin: "Origem",
      destination: "Destino",
      departureAt: "2026-12-14T08:00",
      minimumArrivalAt: "2026-12-14T12:00",
      plannedArrivalAt: "2026-12-14T12:00",
      daylightOnly: false,
    },
    vehicle,
    costs,
    tolls: null,
    stops: ["Origem", "Destino"],
    packingItems: [],
    warnings: [],
  });
  const text = lines.join("\n");

  assert.match(text, /pedágios.*não informados/i);
  assert.match(text, /fora do total/i);
  assert.doesNotMatch(text, /Pedágios: R\$\s*0,00/);
});


test("PDF includes budget with categories, manual override and partial-total warning", () => {
  const data = pdfFixture();
  const draft = emptyBudget();
  draft.amounts.fuel = "100"; draft.amounts.lodging = "60"; draft.amounts.food = "20"; draft.travelers = 2;
  data.budget = calculateBudget(draft, data.costs);
  data.stops = ["Parada teste — Pernoite, Comida"];
  const text = formatItineraryPdfLines(data).join("\n");
  assert.match(text, /ORÇAMENTO INTELIGENTE/);
  assert.match(text, /Combustível: R\$\s*100,00 \(informado\)/);
  assert.match(text, /Total conhecido do orçamento: R\$\s*180,00/);
  assert.match(text, /Por viajante \(2\): R\$\s*90,00/);
  assert.match(text, /Total parcial. Não inclui: Pedágios/);
  assert.match(text, /Pernoite, Comida/);
  const doc = createItineraryPdf(data);
  assert.ok(doc.internal.getNumberOfPages() >= 1);
});
