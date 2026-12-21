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
  reserveLiters: number;
  reserveKnown: boolean;
  rangeBeforeReserveKm: number;
  safetyMarginPercent: number;
  safeRangeKm: number;
  minimumRoutePurchaseLiters: number;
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

/** Conservative display; do not round the recommended limit upward. */
export function floorSafeDistanceKm(value: number): number {
  return Math.floor(value * 10) / 10;
}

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
  safetyMarginPercent = 20,
}: {
  distanceKm: number;
  vehicle: VehicleProfile;
  lodgingCostsBRL?: number;
  tolls?: TollEstimate | null;
  safetyMarginPercent?: number;
}): RouteCostEstimate {
  requirePositive(distanceKm, "distance");
  requirePositive(vehicle.consumptionKmPerL, "consumption");
  requirePositive(vehicle.tankLiters, "tank capacity");
  requirePositive(vehicle.fuelPricePerL, "fuel price");
  if (!Number.isFinite(safetyMarginPercent) || safetyMarginPercent < 0 || safetyMarginPercent > 50) {
    throw new RangeError("safety margin must be between 0 and 50 percent");
  }
  // Preserve the optional-volume contract, but distinguish unknown reserve from a confirmed zero.
  const reserveKnown = Number.isFinite(vehicle.usableLiters) && vehicle.usableLiters > 0 && vehicle.usableLiters <= vehicle.tankLiters;
  const usableLiters = reserveKnown ? vehicle.usableLiters : vehicle.tankLiters;
  if (lodgingCostsBRL !== undefined && (!Number.isFinite(lodgingCostsBRL) || lodgingCostsBRL < 0)) {
    throw new RangeError("lodging cost must be a non-negative finite number");
  }

  const fuelLiters = distanceKm / vehicle.consumptionKmPerL;
  const rawFuelCost = fuelLiters * vehicle.fuelPricePerL;
  const fuelCostBRL = roundTo(rawFuelCost, 2);
  const rangeKm = roundTo(vehicle.tankLiters * vehicle.consumptionKmPerL, 1);
  const usableRangeKm = usableLiters * vehicle.consumptionKmPerL;
  const safeRangeKm = usableRangeKm * (1 - safetyMarginPercent / 100);
  const reserveLiters = vehicle.tankLiters - usableLiters;
  const refuelStops = Math.max(0, Math.ceil(distanceKm / safeRangeKm) - 1);
  const minimumRoutePurchaseLiters = Math.max(0, fuelLiters - usableLiters);
  const knownLodgingCost = roundTo(lodgingCostsBRL ?? 0, 2);

  return {
    distanceKm,
    fuelLiters: roundTo(fuelLiters, 4),
    fuelCostBRL,
    rangeKm,
    refuelStops,
    reserveLiters: roundTo(reserveLiters, 6),
    reserveKnown,
    rangeBeforeReserveKm: roundTo(usableRangeKm, 1),
    safetyMarginPercent,
    safeRangeKm,
    minimumRoutePurchaseLiters: roundTo(minimumRoutePurchaseLiters, 4),
    tollPlazaCount: tolls?.plazaCount ?? null,
    chargedTollCount: tolls?.chargedPlazaCount ?? null,
    tollCostBRL: tolls?.totalBRL ?? null,
    lodgingCostsBRL: knownLodgingCost,
    lodgingCostProvided: lodgingCostsBRL !== undefined,
    totalKnownCostBRL: roundTo(
      rawFuelCost + (tolls?.totalBRL ?? 0) + (lodgingCostsBRL ?? 0),
      2,
    ),
  };
}
