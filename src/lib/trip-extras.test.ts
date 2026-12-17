import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateBudget, emptyBudget, parseBudgetAmount, restoreBudget } from "./trip-budget.ts";
import { applyStopCategories, restoreStopCategories, stopCategoryLabels } from "./stop-categories.ts";
import { suggestVehicleNames, canonicalSearchText } from "./vehicle-name-search.ts";
import { estimateRouteCosts } from "./route-costs.ts";
import { manualStop, endpointStop } from "./trip-app-helpers.ts";
const vehicle = { name: "Honda Civic", vehicleClass: "car" as const, fuelType: "gasoline" as const, consumptionKmPerL: 10, tankLiters: 50, usableLiters: 40, fuelPricePerL: 6 };
const costs = estimateRouteCosts({ distanceKm: 100, vehicle, lodgingCostsBRL: 100 });
test("automatic fuel, unknown toll and no double-counted lodging", () => {
  const draft = emptyBudget(); draft.amounts.lodging = "100"; draft.amounts.food = "20,50"; draft.travelers = 2;
  const budget = calculateBudget(draft, costs);
  assert.equal(budget.total, 180.5); assert.equal(budget.perTraveler, 90.25); assert.ok(budget.missing.includes("Pedágios"));
});
test("manual overrides, explicit zero, unknown invalid values and rounding", () => {
  const draft = emptyBudget(); draft.amounts.fuel = "0"; draft.amounts.tolls = "12,01"; draft.amounts.food = "-1"; draft.travelers = 3;
  const budget = calculateBudget(draft, costs);
  assert.equal(budget.total, 12.01); assert.equal(budget.perTraveler, 4); assert.ok(!budget.missing.includes("Combustível")); assert.ok(budget.missing.includes("Alimentação"));
  for (const invalid of ["", "NaN", "1e4", "1.2.3", "1000001", "-10"]) assert.equal(parseBudgetAmount(invalid), null);
});
test("restore budget validates stored values", () => {
  const draft = emptyBudget(); draft.amounts.food = "12,50"; draft.travelers = 4;
  assert.deepEqual(restoreBudget(JSON.stringify(draft)), draft);
  assert.deepEqual(restoreBudget("bad"), emptyBudget());
  assert.equal(restoreBudget('{"travelers":0,"amounts":{"fuel":"NaN"}}').amounts.fuel, "");
});
test("untagged new manual stop, multitag, removal and endpoint protection", () => {
  const place = { label: "Teste", lat: -20, lon: -40 };
  const stop = manualStop({ id: "via-test", place }); assert.deepEqual(stop.kinds, []);
  const stored = restoreStopCategories('{"via-test":["sleep","fuel","sleep","garbage"],"trip-origin":["food"]}');
  assert.deepEqual(applyStopCategories(stop, stored).kinds, ["sleep", "fuel"]);
  assert.deepEqual(stopCategoryLabels(applyStopCategories(stop, stored).kinds), ["Pernoite", "Abastecimento"]);
  assert.deepEqual(applyStopCategories(stop, { "via-test": [] }).kinds, []);
  assert.deepEqual(applyStopCategories(endpointStop(place, "trip-origin", "start"), stored).kinds, ["start"]);
});
test("vehicle aliases and fuzzy matching require explicit model selection", () => {
  assert.equal(canonicalSearchText("Roial Enfiel"), "royal enfield");
  assert.equal(suggestVehicleNames("Yamaga mmax", "motorcycle")[0], "Yamaha NMAX 160");
  assert.equal(suggestVehicleNames("hombda cg160", "motorcycle")[0], "Honda CG 160");
  assert.ok(suggestVehicleNames("roial enfiel", "motorcycle").every(name => name.startsWith("Royal Enfield")));
  assert.ok(suggestVehicleNames("motu", "motorcycle").includes("Mottu Sport 110"));
  assert.equal(suggestVehicleNames("Yamaha NMAX 155", "motorcycle").length, 0);
  assert.equal(suggestVehicleNames("Honda Civic", "car").length, 0);
  assert.equal(suggestVehicleNames("hombda civic", "car")[0], "Honda Civic");
  assert.equal(suggestVehicleNames("Yamaha NMAX 160 ABS", "motorcycle").length, 0);
  assert.equal(suggestVehicleNames("nmax", "car").length, 0);
  assert.deepEqual(suggestVehicleNames("Yamaga mmax160 ABS", "motorcycle"), ["Yamaha NMAX160 ABS"]);
});
