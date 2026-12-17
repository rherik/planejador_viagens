import type { VehicleProfile } from "./route-costs.ts";
import type { VehicleSpecsLookup } from "./vehicle-fuel-ai.ts";

const normalize = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

/** Apply only matching, sourced fields. Never derive an undocumented reserve. */
export function applyResearchedVehicleSpecs(
  vehicle: VehicleProfile,
  specs: VehicleSpecsLookup,
): VehicleProfile {
  if (normalize(specs.vehicleName) !== normalize(vehicle.name) ||
      specs.year !== vehicle.vehicleYear || specs.fuelType !== vehicle.fuelType ||
      specs.vehicleClass !== vehicle.vehicleClass) {
    throw new Error("A pesquisa não corresponde ao veículo, ano, classe e combustível selecionados.");
  }
  const positive = (value: number | null | undefined): value is number =>
    typeof value === "number" && Number.isFinite(value) && value > 0;
  const tankLiters = positive(specs.tankLiters) && specs.tankSourceUrl ? specs.tankLiters : vehicle.tankLiters;
  const consumptionKmPerL = positive(specs.consumptionKmPerL) && specs.consumptionSourceUrl
    ? specs.consumptionKmPerL : vehicle.consumptionKmPerL;
  let usableLiters = vehicle.usableLiters;
  if (positive(specs.reserveLiters) && specs.reserveSourceUrl && positive(tankLiters) && specs.reserveLiters < tankLiters) {
    usableLiters = Number((tankLiters - specs.reserveLiters).toFixed(6));
  } else if (!Object.is(tankLiters, vehicle.tankLiters) || !positive(usableLiters) || usableLiters > tankLiters) {
    usableLiters = Number.NaN;
  }
  return { ...vehicle, tankLiters, consumptionKmPerL, usableLiters };
}
