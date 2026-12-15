import assert from "node:assert/strict";
import test from "node:test";
import { TOLL_PLAZAS } from "../data/tolls.ts";
import { estimateRouteCosts, estimateTolls } from "./route-costs.ts";

const car = {
  name: "Honda Civic (simulação)",
  vehicleClass: "car" as const,
  fuelType: "gasoline" as const,
  consumptionKmPerL: 10,
  tankLiters: 50,
  usableLiters: 45,
  fuelPricePerL: 6.4,
};

test("BR-040 route lists all 13 toll plazas and the category-1 car sum", () => {
  const estimate = estimateTolls("car");
  assert.equal(TOLL_PLAZAS.length, 13);
  assert.equal(estimate.plazaCount, 13);
  assert.equal(estimate.chargedPlazaCount, 13);
  assert.equal(estimate.totalBRL, 194.1);
});

test("assigns the current Via Cristais category-1 fares to the correct plazas", () => {
  const carTolls = estimateTolls("car");
  const pricesById = new Map(carTolls.items.map((item) => [item.id, item.amountBRL]));

  assert.deepEqual(
    Object.fromEntries(
      [...pricesById].filter(([id]) => id.startsWith("via-cristais-")),
    ),
    {
      "via-cristais-capim-branco": 16.6,
      "via-cristais-curvelo": 12.5,
      "via-cristais-felixlandia": 12.3,
      "via-cristais-sao-goncalo": 12.2,
      "via-cristais-joao-pinheiro": 12.4,
      "via-cristais-lagoa-grande": 12.2,
      "via-cristais-paracatu": 12.1,
    },
  );
});

test("motorcycles pass 13 plazas but are exempt from charges", () => {
  const estimate = estimateTolls("motorcycle");
  assert.equal(estimate.plazaCount, 13);
  assert.equal(estimate.chargedPlazaCount, 0);
  assert.equal(estimate.totalBRL, 0);
  assert.ok(estimate.items.every((item) => item.exempt));
});

test("vehicle profile recalculates fuel, range, refuels, tolls and known total", () => {
  const estimate = estimateRouteCosts({
    distanceKm: 1160,
    vehicle: car,
    lodgingCostsBRL: 500,
    tolls: estimateTolls("car"),
  });
  assert.equal(estimate.fuelLiters, 116);
  assert.equal(estimate.fuelCostBRL, 742.4);
  assert.equal(estimate.rangeKm, 500);
  assert.equal(estimate.refuelStops, 2);
  assert.equal(estimate.tollCostBRL, 194.1);
  assert.equal(estimate.lodgingCostsBRL, 500);
  assert.equal(estimate.totalKnownCostBRL, 1436.5);
});

test("Himalayan profile estimates fuel stops and excludes toll cost", () => {
  const estimate = estimateRouteCosts({
    distanceKm: 1160,
    vehicle: {
      name: "Himalayan 411",
      vehicleClass: "motorcycle",
      fuelType: "gasoline",
      consumptionKmPerL: 26,
      tankLiters: 15,
      usableLiters: 11,
      fuelPricePerL: 6.4,
    },
    lodgingCostsBRL: 0,
    tolls: estimateTolls("motorcycle"),
  });
  assert.equal(estimate.fuelLiters, 44.6154);
  assert.equal(estimate.fuelCostBRL, 285.54);
  assert.equal(estimate.rangeKm, 390);
  assert.equal(estimate.refuelStops, 3);
  assert.equal(estimate.tollCostBRL, 0);
  assert.equal(estimate.totalKnownCostBRL, 285.54);
});

test("rejects non-positive distance and consumption rather than producing misleading totals", () => {
  assert.throws(
    () => estimateRouteCosts({ distanceKm: 0, vehicle: car, lodgingCostsBRL: 0 }),
    /distance/i,
  );
  assert.throws(
    () =>
      estimateRouteCosts({
        distanceKm: 1160,
        vehicle: { ...car, consumptionKmPerL: 0 },
        lodgingCostsBRL: 0,
      }),
    /consumption/i,
  );
});

test("distinguishes unreported lodging from a confirmed zero cost", () => {
  const noLodging = estimateRouteCosts({ distanceKm: 1160, vehicle: car });
  const freeLodging = estimateRouteCosts({ distanceKm: 1160, vehicle: car, lodgingCostsBRL: 0 });
  assert.equal(noLodging.lodgingCostProvided, false);
  assert.equal(freeLodging.lodgingCostProvided, true);
  assert.equal(noLodging.totalKnownCostBRL, freeLodging.totalKnownCostBRL);
});
