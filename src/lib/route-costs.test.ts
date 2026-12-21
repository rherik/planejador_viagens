import assert from "node:assert/strict";
import test from "node:test";
import { TOLL_PLAZAS } from "../data/tolls.ts";
import { estimateRouteCosts, estimateTolls, floorSafeDistanceKm } from "./route-costs.ts";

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
  assert.equal(estimate.refuelStops, 3);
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
  assert.equal(estimate.refuelStops, 5);
  assert.equal(estimate.tollCostBRL, 0);
  assert.equal(estimate.totalKnownCostBRL, 285.54);
});

test("displayed safe-distance limit rounds downward, never beyond the computed limit", () => {
  assert.equal(floorSafeDistanceKm(155.59), 155.5);
  assert.equal(floorSafeDistanceKm(194.4), 194.4);
  assert.equal(floorSafeDistanceKm(155.5), 155.5);
});

test("safety limit keeps its unrounded value for conservative display at decimal boundaries", () => {
  const estimate = estimateRouteCosts({ distanceKm: 100, vehicle: {
    ...car, tankLiters: 200, usableLiters: 156.99999, consumptionKmPerL: 1,
  }, safetyMarginPercent: 0 });
  assert.ok(estimate.safeRangeKm <= 156.99999);
  assert.equal(floorSafeDistanceKm(estimate.safeRangeKm), 156.9);
});

test("NMAX synthetic profile separates total range, reserve, safe range and minimum purchase", () => {
  const estimate = estimateRouteCosts({
    distanceKm: 453.6,
    vehicle: {
      ...car,
      tankLiters: 7.1,
      usableLiters: 5.4,
      consumptionKmPerL: 36,
    },
  });
  assert.equal(estimate.rangeKm, 255.6);
  assert.equal(estimate.reserveLiters, 1.7);
  assert.equal(estimate.rangeBeforeReserveKm, 194.4);
  assert.equal(estimate.safetyMarginPercent, 20);
  assert.equal(estimate.safeRangeKm, 155.52);
  assert.equal(estimate.refuelStops, 2);
  assert.equal(estimate.fuelLiters, 12.6);
  assert.equal(estimate.fuelCostBRL, 80.64);
  assert.equal(estimate.minimumRoutePurchaseLiters, 7.2);
});

test("zero and fifty percent margins change only the refueling milestones", () => {
  const zero = estimateRouteCosts({ distanceKm: 500, vehicle: car, safetyMarginPercent: 0 });
  const fifty = estimateRouteCosts({ distanceKm: 500, vehicle: car, safetyMarginPercent: 50 });
  assert.equal(zero.safeRangeKm, 450);
  assert.equal(zero.refuelStops, 1);
  assert.equal(fifty.safeRangeKm, 225);
  assert.equal(fifty.refuelStops, 2);
  assert.equal(zero.fuelLiters, 50);
  assert.equal(fifty.fuelLiters, 50);
  assert.equal(zero.fuelCostBRL, fifty.fuelCostBRL);
  assert.equal(zero.minimumRoutePurchaseLiters, 5);
});

test("exact safe-range multiples need no extra stop at the finish line", () => {
  assert.equal(estimateRouteCosts({ distanceKm: 360, vehicle: car }).refuelStops, 0);
  assert.equal(estimateRouteCosts({ distanceKm: 720, vehicle: car }).refuelStops, 1);
  assert.equal(estimateRouteCosts({ distanceKm: 720.01, vehicle: car }).refuelStops, 2);
  assert.equal(estimateRouteCosts({ distanceKm: 100, vehicle: car }).minimumRoutePurchaseLiters, 0);
});

test("profile-specific reserves and margins require valid inputs", () => {
  const noReserve = estimateRouteCosts({ distanceKm: 200, vehicle: { ...car, usableLiters: 50 } });
  assert.equal(noReserve.reserveLiters, 0);
  assert.equal(noReserve.rangeBeforeReserveKm, 500);
  for (const safetyMarginPercent of [-1, 51, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => estimateRouteCosts({ distanceKm: 200, vehicle: car, safetyMarginPercent }), /margin/i);
  }
  // usableLiters is now optional; if omitted or NaN, defaults to tankLiters (no reserve)
  const defaultToTank = estimateRouteCosts({ distanceKm: 200, vehicle: { ...car, usableLiters: Number.NaN } });
  assert.equal(defaultToTank.reserveLiters, 0);
  assert.equal(defaultToTank.rangeBeforeReserveKm, 500);
  // If usableLiters > tankLiters, it's capped to tankLiters (no reserve)
  const capped = estimateRouteCosts({ distanceKm: 200, vehicle: { ...car, usableLiters: 51 } });
  assert.equal(capped.reserveLiters, 0);
  assert.equal(capped.rangeBeforeReserveKm, 500);
  // usableLiters = 0 is treated as "not provided" -> defaults to tank
  const zeroAsDefault = estimateRouteCosts({ distanceKm: 200, vehicle: { ...car, usableLiters: 0 } });
  assert.equal(zeroAsDefault.reserveLiters, 0);
  assert.equal(zeroAsDefault.rangeBeforeReserveKm, 500);
});

test("rounds only the displayed amounts, not the inputs to the total", () => {
  const estimate = estimateRouteCosts({
    distanceKm: 1,
    vehicle: { ...car, consumptionKmPerL: 1, fuelPricePerL: 1.004 },
    lodgingCostsBRL: 0.004,
  });
  assert.equal(estimate.fuelCostBRL, 1);
  assert.equal(estimate.lodgingCostsBRL, 0);
  assert.equal(estimate.totalKnownCostBRL, 1.01);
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
