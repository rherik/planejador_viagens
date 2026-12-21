import {
  isSecondaryVehicleSource,
  parseVehicleSpecs,
  type VehicleLookupInput,
  type VehicleSpecsLookup,
} from "../lib/vehicle-fuel-ai.ts";

// Do not seed with unverified specifications. Add only reviewed, version-specific
// entries with sources for each individual value; simulations live in vehicles.ts.
export const OFFICIAL_VEHICLE_SPECS: readonly VehicleSpecsLookup[] = [];

const normalize = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

export function lookupDocumentedVehicleSpec(
  input: VehicleLookupInput,
  entries: readonly unknown[] = OFFICIAL_VEHICLE_SPECS,
): VehicleSpecsLookup | null {
  const matches: VehicleSpecsLookup[] = [];
  for (const entry of entries) {
    try {
      const spec = parseVehicleSpecs(entry);
      if (normalize(spec.vehicleName) !== normalize(input.vehicleName) ||
          spec.year !== input.year || spec.vehicleClass !== input.vehicleClass ||
          spec.fuelType !== input.fuelType) continue;
      const sources = [spec.sourceUrl, spec.tankSourceUrl, spec.consumptionSourceUrl, spec.reserveSourceUrl];
      if (sources.some((source) => source !== null && isSecondaryVehicleSource(source))) continue;
      matches.push(spec);
    } catch {
      // Invalid catalog rows must never bypass the server's validation.
    }
  }
  // Duplicate identities are ambiguous; fall back to normal research.
  return matches.length === 1 ? matches[0] : null;
}
