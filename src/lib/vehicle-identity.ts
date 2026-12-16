import type { VehicleProfile } from "./route-costs.ts";

/** Model/trim and model year are separate inputs; never silently use a stale preset. */
export function vehicleIdentityError(
  name: string,
  modelYear: number,
  manufactureYear?: number,
): string | null {
  const normalized = name.trim();
  if (normalized.length < 2) return "Informe marca, modelo e versão do veículo.";
  if (!Number.isInteger(modelYear) || modelYear < 1950 || modelYear > 2035)
    return "Informe o ano do modelo (inteiro entre 1950 e 2035).";
  const embeddedYear = normalized.match(/\b(?:19[5-9]\d|20[0-3]\d)\b/g)?.at(-1);
  if (embeddedYear && Number(embeddedYear) !== modelYear) {
    return `O nome contém ${embeddedYear}, mas o ano do modelo é ${modelYear}. Informe o ano só no campo próprio e confira os dados antes de calcular.`;
  }
  if (
    manufactureYear !== undefined &&
    (!Number.isInteger(manufactureYear) ||
      manufactureYear < modelYear - 1 ||
      manufactureYear > modelYear)
  ) {
    return "O ano de fabricação deve ser igual ao ano do modelo ou um ano anterior.";
  }
  return null;
}

export function withVehicleIdentity(
  vehicle: VehicleProfile,
  identity: Pick<VehicleProfile, "name" | "vehicleYear">,
): VehicleProfile {
  if (vehicle.name === identity.name && vehicle.vehicleYear === identity.vehicleYear)
    return vehicle;
  return {
    ...vehicle,
    ...identity,
    consumptionKmPerL: Number.NaN,
    tankLiters: Number.NaN,
    usableLiters: Number.NaN,
  };
}
