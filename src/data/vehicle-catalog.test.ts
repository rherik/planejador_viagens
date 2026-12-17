import test from "node:test";
import assert from "node:assert/strict";
import { OFFICIAL_VEHICLE_SPECS, lookupDocumentedVehicleSpec } from "./vehicle-catalog.ts";
const input = { vehicleName: "Honda Civic EXL", year: 2022, vehicleClass: "car" as const, fuelType: "gasoline" as const };
const url = "https://www.honda.com.br/automoveis/manual/fixture";
const row = { ...input, tankLiters: 50, consumptionKmPerL: null, reserveLiters: null, sourceName: "Fixture sintética", sourceUrl: url, tankSourceUrl: url, consumptionSourceUrl: null, reserveSourceUrl: null, note: "Não é dado real." };
test("production catalog has no undocumented seed entries", () => {
  assert.equal(OFFICIAL_VEHICLE_SPECS.length, 0);
  assert.equal(lookupDocumentedVehicleSpec(input), null);
});
test("exact identity only; invalid, secondary and ambiguous rows are ignored", () => {
  assert.equal(lookupDocumentedVehicleSpec(input, [row])?.tankLiters, 50);
  for (const patch of [{year:2023}, {vehicleClass:"motorcycle"}, {fuelType:"ethanol"}, {vehicleName:"Honda Civic"}, {tankSourceUrl:null}, {sourceUrl:"https://quatrorodas.abril.com.br/fixture"}]) {
    assert.equal(lookupDocumentedVehicleSpec(input, [{...row,...patch}]), null);
  }
  assert.equal(lookupDocumentedVehicleSpec(input,[row,row]),null);
});
