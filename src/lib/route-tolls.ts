import type { TollVehicleClass } from "../data/tolls.ts";
import { estimateTolls, type TollEstimate } from "./route-costs.ts";
import type { GeoPlace } from "./trip-planning.ts";

const RIO_GATEWAY = { lat: -22.9068, lon: -43.1729 };
const BRASILIA_CENTER = { lat: -15.7939, lon: -47.8828 };
const RIO_RADIUS_KM = 45;
const BRASILIA_RADIUS_KM = 35;

function distanceKm(a: Pick<GeoPlace, "lat" | "lon">, b: Pick<GeoPlace, "lat" | "lon">) {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * The official catalog only covers the Rio → Brasília BR-040 corridor.
 * Nearby endpoints are a planning match, not proof that a detour uses every plaza.
 */
export function tollEstimateForRoute(
  origin: GeoPlace,
  destination: GeoPlace,
  vehicleClass: TollVehicleClass,
): TollEstimate | null {
  const matchesOrigin = distanceKm(origin, RIO_GATEWAY) <= RIO_RADIUS_KM;
  const matchesDestination = distanceKm(destination, BRASILIA_CENTER) <= BRASILIA_RADIUS_KM;
  return matchesOrigin && matchesDestination ? estimateTolls(vehicleClass) : null;
}
