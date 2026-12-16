import { TOLL_PLAZAS, type TollVehicleClass } from "../data/tolls.ts";

export type FuelType = "gasoline" | "ethanol" | "diesel";

export type VehicleProfile = {
  name: string;
  vehicleYear?: number;
  manufactureYear?: number;
  vehicleClass: TollVehicleClass;
  fuelType: FuelType;
  consumptionKmPerL: number;
  tankLiters: number;
  usableLiters: number;
  fuelPricePerL: number;
};

export type TollLineEstimate = {
  id: string;
  concession: string;
  name: string;
  amountBRL: number;
  exempt: boolean;
  tariffReference: string;
  tariffSourceUrl: string;
  tariffUpdatedAt: string;
  note?: string;
};

export type TollEstimate = {
  plazaCount: number;
  chargedPlazaCount: number;
  totalBRL: number;
  items: TollLineEstimate[];
};

export type RouteCostEstimate = {
  distanceKm: number;
  fuelLiters: number;
  fuelCostBRL: number;
  rangeKm: number;
  refuelStops: number;
  tollPlazaCount: number | null;
  chargedTollCount: number | null;
  tollCostBRL: number | null;
  lodgingCostsBRL: number;
  lodgingCostProvided: boolean;
  totalKnownCostBRL: number;
};

const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

function requirePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number`);
  }
}

export function estimateTolls(vehicleClass: TollVehicleClass): TollEstimate {
  const items = TOLL_PLAZAS.map((plaza) => {
    const exempt = vehicleClass === "motorcycle" && plaza.motorcycleExempt;
    return {
      id: plaza.id,
      concession: plaza.concession,
      name: plaza.name,
      amountBRL: exempt ? 0 : plaza.carPriceBRL,
      exempt,
      tariffReference: plaza.tariffReference,
      tariffSourceUrl: plaza.tariffSourceUrl,
      tariffUpdatedAt: plaza.tariffUpdatedAt,
      note: plaza.note,
    };
  });
  return {
    plazaCount: items.length,
    chargedPlazaCount: items.filter((item) => !item.exempt && item.amountBRL > 0).length,
    totalBRL: roundTo(
      items.reduce((total, item) => total + item.amountBRL, 0),
      2,
    ),
    items,
  };
}

export function estimateRouteCosts({
  distanceKm,
  vehicle,
  lodgingCostsBRL,
  tolls = null,
}: {
  distanceKm: number;
  vehicle: VehicleProfile;
  lodgingCostsBRL?: number;
  tolls?: TollEstimate | null;
}): RouteCostEstimate {
  requirePositive(distanceKm, "distance");
  requirePositive(vehicle.consumptionKmPerL, "consumption");
  requirePositive(vehicle.tankLiters, "tank capacity");
  requirePositive(vehicle.usableLiters, "usable fuel");
  requirePositive(vehicle.fuelPricePerL, "fuel price");
  if (vehicle.usableLiters > vehicle.tankLiters) {
    throw new RangeError("usable fuel cannot exceed tank capacity");
  }
  if (lodgingCostsBRL !== undefined && (!Number.isFinite(lodgingCostsBRL) || lodgingCostsBRL < 0)) {
    throw new RangeError("lodging cost must be a non-negative finite number");
  }

  const fuelLiters = distanceKm / vehicle.consumptionKmPerL;
  const fuelCostBRL = roundTo(fuelLiters * vehicle.fuelPricePerL, 2);
  const rangeKm = roundTo(vehicle.tankLiters * vehicle.consumptionKmPerL, 1);
  const usableRangeKm = vehicle.usableLiters * vehicle.consumptionKmPerL;
  const refuelStops = Math.max(0, Math.ceil((distanceKm - rangeKm) / usableRangeKm));
  const knownLodgingCost = roundTo(lodgingCostsBRL ?? 0, 2);

  return {
    distanceKm,
    fuelLiters: roundTo(fuelLiters, 4),
    fuelCostBRL,
    rangeKm,
    refuelStops,
    tollPlazaCount: tolls?.plazaCount ?? null,
    chargedTollCount: tolls?.chargedPlazaCount ?? null,
    tollCostBRL: tolls?.totalBRL ?? null,
    lodgingCostsBRL: knownLodgingCost,
    lodgingCostProvided: lodgingCostsBRL !== undefined,
    totalKnownCostBRL: roundTo(
      fuelCostBRL + (tolls?.totalBRL ?? 0) + knownLodgingCost,
      2,
    ),
  };
}
