import { parseBudgetAmount } from "@/lib/trip-budget";
import { useMemo } from "react";
import { estimateRouteCosts, type RouteCostEstimate, type VehicleProfile, type TollEstimate } from "@/lib/route-costs";
import { estimateTripTiming, type TripPreferences, type TripTimingEstimate } from "@/lib/trip-planning";
import { vehicleIdentityError } from "@/lib/vehicle-identity";
import type { RouteResult } from "@/lib/trip-app-helpers";
export function useTripCosts({ lodgingCostsText, routeTollEstimate, vehicle, distanceKm, safetyMarginPercent, tripPreferences, currentRoute, directDurationSeconds }: { lodgingCostsText: string; routeTollEstimate: TollEstimate | null; vehicle: VehicleProfile | null; distanceKm: number | null; safetyMarginPercent: number; tripPreferences: TripPreferences | null; currentRoute: RouteResult | null; directDurationSeconds: number | null }) {
  const lodgingInput = parseBudgetAmount(lodgingCostsText) ?? undefined;
  const tollEstimate = routeTollEstimate;
  const costEstimate: RouteCostEstimate | null = useMemo(() => {
    if (!vehicle || distanceKm === null || vehicleIdentityError(vehicle.name, vehicle.vehicleYear ?? Number.NaN, vehicle.manufactureYear)) return null;
    try {
      return estimateRouteCosts({
        distanceKm,
        vehicle,
        lodgingCostsBRL: lodgingInput,
        tolls: tollEstimate,
        safetyMarginPercent,
      });
    } catch {
      return null;
    }
  }, [vehicle, distanceKm, lodgingInput, tollEstimate, safetyMarginPercent]);
  const timing: TripTimingEstimate | null = useMemo(() => {
    if (!tripPreferences || !currentRoute) return null;
    try {
      return estimateTripTiming({
        // Used only for planned timing when the separate direct result is pending.
        directDurationSeconds: directDurationSeconds ?? currentRoute.durationSeconds,
        plannedDurationSeconds: currentRoute.durationSeconds,
        departureAt: new Date(tripPreferences.departureAt),
        daylightOnly: tripPreferences.daylightOnly,
        extraMinutes: tripPreferences.extraMinutes,
      });
    } catch { return null; }
  }, [tripPreferences, currentRoute, directDurationSeconds]);
  return { costEstimate, timing, tollEstimate };
}
