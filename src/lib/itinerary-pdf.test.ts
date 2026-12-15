import assert from "node:assert/strict";
import test from "node:test";
import { formatItineraryPdfLines, itineraryPdfFilename } from "./itinerary-pdf.ts";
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
  assert.match(text, /Confirme tarifas/);
  assert.equal(TOLL_PLAZAS.length, 13);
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
