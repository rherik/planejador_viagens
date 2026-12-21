import type { TollVehicleClass } from "../data/tolls.ts";
import type { VehicleProfile } from "./route-costs.ts";

export type GeoPlace = {
  label: string;
  lat: number;
  lon: number;
};

export type TripPreferences = {
  version: 1;
  originMode: "device" | "manual";
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  vehicle: VehicleProfile;
  departureAt: string;
  daylightOnly: boolean;
  extraMinutes: number;
  autoUpdateLocation: boolean;
};

export type RouteMetric = {
  distanceMeters: number;
  durationSeconds: number;
};

export type DestinationCandidate = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  category: string;
  description: string;
};

export type DestinationRecommendation = DestinationCandidate & {
  distanceKm: number;
  estimatedTravelMinutes: number;
  requiresOvernight: boolean;
};

export type TripTimingEstimate = {
  /** Direct origin→destination router duration, without stops or daylight restriction. */
  minimumTravelMinutes: number;
  minimumArrivalAt: Date;
  /** Chosen route (including detours) plus planning allowances. */
  drivingMinutes: number;
  restStops: number;
  restMinutes: number;
  marginMinutes: number;
  daylightWaitingMinutes: number;
  plannedTravelMinutes: number;
  plannedArrivalAt: Date;
};

function isPlace(value: unknown): value is GeoPlace {
  if (!value || typeof value !== "object") return false;
  const place = value as Partial<GeoPlace>;
  return (
    typeof place.label === "string" &&
    place.label.trim().length > 0 &&
    typeof place.lat === "number" &&
    Number.isFinite(place.lat) &&
    place.lat >= -90 &&
    place.lat <= 90 &&
    typeof place.lon === "number" &&
    Number.isFinite(place.lon) &&
    place.lon >= -180 &&
    place.lon <= 180
  );
}

export function serializeTripPreferences(preferences: TripPreferences): string {
  const safePreferences = {
    ...preferences,
    // Device coordinates are refreshed from the browser after consent; never persist GPS.
    origin: preferences.originMode === "device" ? null : preferences.origin,
  };
  return JSON.stringify(safePreferences);
}

export function restoreTripPreferences(raw: string | null): TripPreferences | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const candidate = value as Partial<TripPreferences>;
    if (
      candidate.version !== 1 ||
      (candidate.originMode !== "device" && candidate.originMode !== "manual") ||
      (candidate.origin !== null && candidate.origin !== undefined && !isPlace(candidate.origin)) ||
      (candidate.destination !== null && candidate.destination !== undefined && !isPlace(candidate.destination)) ||
      !candidate.vehicle ||
      typeof candidate.departureAt !== "string" ||
      !Number.isFinite(Date.parse(candidate.departureAt)) ||
      typeof candidate.daylightOnly !== "boolean" ||
      typeof candidate.extraMinutes !== "number" ||
      !Number.isFinite(candidate.extraMinutes) ||
      candidate.extraMinutes < 0 ||
      candidate.extraMinutes > 7 * 24 * 60 ||
      typeof candidate.autoUpdateLocation !== "boolean"
    ) {
      return null;
    }
    const vehicle = candidate.vehicle;
    if (typeof vehicle !== "object" || typeof vehicle.name !== "string" || vehicle.name.length > 120 ||
        !["car", "motorcycle"].includes(vehicle.vehicleClass) ||
        !["gasoline", "ethanol", "diesel"].includes(vehicle.fuelType)) return null;
    // JSON serializes NaN as null. Restore deliberately incomplete numeric fields
    // as NaN so an interrupted edit never appears as a valid zero or crashes rendering.
    const numeric = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
    return {
      ...(candidate as TripPreferences),
      origin: candidate.originMode === "device" ? null : (candidate.origin ?? null),
      destination: candidate.destination ?? null,
      vehicle: {
        name: vehicle.name,
        vehicleClass: vehicle.vehicleClass,
        fuelType: vehicle.fuelType,
        vehicleYear: numeric(vehicle.vehicleYear),
        manufactureYear: vehicle.manufactureYear == null ? undefined : numeric(vehicle.manufactureYear),
        consumptionKmPerL: numeric(vehicle.consumptionKmPerL),
        tankLiters: numeric(vehicle.tankLiters),
        usableLiters: numeric(vehicle.usableLiters),
        fuelPricePerL: numeric(vehicle.fuelPricePerL),
      },
    };
  } catch {
    return null;
  }
}

function addTravelTime(
  departure: Date,
  minutes: number,
  daylightOnly: boolean,
  daylightStartHour: number,
  daylightEndHour: number,
): Date {
  const cursor = new Date(departure);
  if (!daylightOnly) return new Date(cursor.getTime() + minutes * 60_000);
  if (daylightStartHour < 0 || daylightEndHour > 24 || daylightStartHour >= daylightEndHour) {
    throw new RangeError("daylight window must be a valid same-day interval");
  }

  const nextDayAtStart = () => {
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(daylightStartHour, 0, 0, 0);
  };

  if (cursor.getHours() < daylightStartHour) {
    cursor.setHours(daylightStartHour, 0, 0, 0);
  } else if (cursor.getHours() >= daylightEndHour) {
    nextDayAtStart();
  }

  let remaining = minutes;
  while (remaining > 0) {
    const windowEnd = new Date(cursor);
    windowEnd.setHours(daylightEndHour, 0, 0, 0);
    const available = Math.max(0, Math.floor((windowEnd.getTime() - cursor.getTime()) / 60_000));
    if (remaining <= available) return new Date(cursor.getTime() + remaining * 60_000);
    remaining -= available;
    nextDayAtStart();
  }
  return cursor;
}

export function estimateTripTiming({
  directDurationSeconds,
  plannedDurationSeconds,
  departureAt,
  daylightOnly,
  extraMinutes = 0,
  daylightStartHour = 6,
  daylightEndHour = 18,
}: {
  directDurationSeconds: number;
  plannedDurationSeconds: number;
  departureAt: Date;
  daylightOnly: boolean;
  extraMinutes?: number;
  daylightStartHour?: number;
  daylightEndHour?: number;
}): TripTimingEstimate {
  if (!Number.isFinite(directDurationSeconds) || directDurationSeconds <= 0 ||
      !Number.isFinite(plannedDurationSeconds) || plannedDurationSeconds <= 0) {
    throw new RangeError("router durations must be positive finite numbers");
  }
  if (!(departureAt instanceof Date) || Number.isNaN(departureAt.getTime())) {
    throw new RangeError("departure time must be a valid date");
  }
  if (!Number.isFinite(extraMinutes) || extraMinutes < 0) {
    throw new RangeError("extra duration must be a non-negative finite number");
  }

  const minimumTravelMinutes = Math.ceil(directDurationSeconds / 60);
  const drivingMinutes = Math.ceil(plannedDurationSeconds / 60);
  const restStops = Math.max(0, Math.ceil(drivingMinutes / 120) - 1);
  const restMinutes = restStops * 15;
  const marginMinutes = Math.ceil(extraMinutes);
  const plannedTravelMinutes = drivingMinutes + restMinutes + marginMinutes;
  const plannedArrivalAt = addTravelTime(
    departureAt, plannedTravelMinutes, daylightOnly, daylightStartHour, daylightEndHour,
  );
  return {
    minimumTravelMinutes,
    minimumArrivalAt: addTravelTime(departureAt, minimumTravelMinutes, false, daylightStartHour, daylightEndHour),
    drivingMinutes,
    restStops,
    restMinutes,
    marginMinutes,
    plannedTravelMinutes,
    daylightWaitingMinutes: Math.round((plannedArrivalAt.getTime() - departureAt.getTime()) / 60_000) - plannedTravelMinutes,
    plannedArrivalAt,
  };
}

export function rankDestinations({
  destinations,
  routeMetrics,
  averageSpeedKmH,
  daylightOnly,
  dailyDriveLimitMinutes,
}: {
  destinations: DestinationCandidate[];
  routeMetrics: Record<string, RouteMetric | null | undefined>;
  averageSpeedKmH: number;
  daylightOnly: boolean;
  dailyDriveLimitMinutes: number;
}): DestinationRecommendation[] {
  if (!Number.isFinite(averageSpeedKmH) || averageSpeedKmH <= 0) {
    throw new RangeError("average speed must be a positive finite number");
  }
  if (!Number.isFinite(dailyDriveLimitMinutes) || dailyDriveLimitMinutes <= 0) {
    throw new RangeError("daily drive limit must be a positive finite number");
  }

  return destinations
    .flatMap((destination) => {
      const metric = routeMetrics[destination.id];
      if (
        !metric ||
        !Number.isFinite(metric.distanceMeters) ||
        metric.distanceMeters <= 0 ||
        !Number.isFinite(metric.durationSeconds) ||
        metric.durationSeconds <= 0
      ) {
        return [];
      }
      const distanceKm = metric.distanceMeters / 1000;
      const routeMinutes = Math.ceil(metric.durationSeconds / 60);
      const vehicleMinutes = Math.ceil((distanceKm / averageSpeedKmH) * 60);
      const drivingMinutes = Math.max(routeMinutes, vehicleMinutes);
      const restStops = Math.max(0, Math.ceil(drivingMinutes / 120) - 1);
      const estimatedTravelMinutes = drivingMinutes + restStops * 15;
      return [
        {
          ...destination,
          distanceKm: Math.round(distanceKm * 10) / 10,
          estimatedTravelMinutes,
          requiresOvernight: daylightOnly && estimatedTravelMinutes > dailyDriveLimitMinutes,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(a.requiresOvernight) - Number(b.requiresOvernight) ||
        a.estimatedTravelMinutes - b.estimatedTravelMinutes ||
        a.name.localeCompare(b.name),
    );
}

export function averageSpeedForVehicleClass(vehicleClass: TollVehicleClass): number {
  // Planning assumptions to make the ETA vehicle-aware; not a speed guarantee.
  return vehicleClass === "motorcycle" ? 62 : 72;
}

export function dailyDriveLimitFor(vehicleClass: TollVehicleClass): number {
  // Conservative planning assumptions, not legal driving-time limits.
  return vehicleClass === "motorcycle" ? 8 * 60 : 10 * 60;
}

export const DEFAULT_TRIP_VEHICLE: VehicleProfile = {
  name: "Carro",
  vehicleClass: "car",
  fuelType: "gasoline",
  consumptionKmPerL: 10,
  tankLiters: 50,
  usableLiters: 45,
  fuelPricePerL: 6.4,
};