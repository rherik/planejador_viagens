import test from "node:test";
import assert from "node:assert/strict";
import { applyResearchedVehicleSpecs } from "./vehicle-specs-application.ts";
import type { VehicleProfile } from "./route-costs.ts";
import type { VehicleSpecsLookup } from "./vehicle-fuel-ai.ts";
const vehicle: VehicleProfile = {name:"Modelo fixture",vehicleYear:2026,vehicleClass:"motorcycle",fuelType:"gasoline",tankLiters:15,usableLiters:11,consumptionKmPerL:26,fuelPricePerL:6.4};
const url = "https://www.honda.com.br/fixture";
const specs: VehicleSpecsLookup = {vehicleName:vehicle.name,year:2026,vehicleClass:"motorcycle",fuelType:"gasoline",tankLiters:7.1,consumptionKmPerL:36,reserveLiters:1.7,sourceName:"Fixture",sourceUrl:url,tankSourceUrl:url,consumptionSourceUrl:url,reserveSourceUrl:url,note:"Sintético"};
test("documented reserve is subtracted without changing identity or price",()=>{
  assert.deepEqual(applyResearchedVehicleSpecs(vehicle,specs),{...vehicle,tankLiters:7.1,usableLiters:5.4,consumptionKmPerL:36});
});
test("partial research preserves manual consumption; changing tank invalidates old usable volume",()=>{
  const result=applyResearchedVehicleSpecs(vehicle,{...specs,consumptionKmPerL:null,consumptionSourceUrl:null,reserveLiters:null,reserveSourceUrl:null});
  assert.equal(result.consumptionKmPerL,26);
  assert.ok(Number.isNaN(result.usableLiters));
});
test("same tank without sourced reserve preserves valid manual usable volume",()=>{
  assert.equal(applyResearchedVehicleSpecs(vehicle,{...specs,tankLiters:15,reserveLiters:null,reserveSourceUrl:null}).usableLiters,11);
});
test("mismatched identity never mutates vehicle",()=>{
  for (const patch of [{year:2025},{vehicleName:"Outro"},{vehicleClass:"car" as const},{fuelType:"ethanol" as const}]) assert.throws(()=>applyResearchedVehicleSpecs(vehicle,{...specs,...patch}),/não corresponde/);
});
