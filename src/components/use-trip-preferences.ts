import { useCallback, useEffect, useMemo, useState } from "react";
import { useDeviceLocation } from "@/components/use-device-location";
import { restoreTripPreferences, serializeTripPreferences, type TripPreferences } from "@/lib/trip-planning";
import { restoreManualWaypoints, serializeManualWaypoints } from "@/lib/manual-waypoints";
import { placeId, type ManualWaypoint } from "@/lib/trip-app-helpers";
const WAYPOINTS_STORAGE_KEY = "rota-livre.manual-waypoints.v1";
const SAFETY_MARGIN_KEY = "rota-livre.safety-margin-percent.v1";
const STORAGE_KEY = "rota-livre.trip-preferences.v1";
export function persistTripPreferences(next: TripPreferences) {
  try { window.localStorage.setItem(STORAGE_KEY, serializeTripPreferences(next)); } catch { /* storage optional */ }
}
export function useTripPreferences() {
  const [hasLoadedPreferences, setHasLoadedPreferences] = useState(false);
  const [tripPreferences, setTripPreferences] = useState<TripPreferences | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const { currentLocation, locationMessage, requestDeviceLocation, clearDeviceLocation } = useDeviceLocation(hasLoadedPreferences && tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation);
  const [safetyMarginPercent, setSafetyMarginPercent] = useState(20);
  const [manualWaypoints, setManualWaypoints] = useState<ManualWaypoint[]>([]);
  useEffect(() => {
    let restored: TripPreferences | null = null;
    try {
      restored = restoreTripPreferences(window.localStorage.getItem(STORAGE_KEY));
      setManualWaypoints(restored ? restoreManualWaypoints(window.localStorage.getItem(WAYPOINTS_STORAGE_KEY)).map((place) => ({ id: placeId(place), place })) : []);
      const savedMargin = window.localStorage.getItem(SAFETY_MARGIN_KEY);
      if (savedMargin !== null) {
        const value = Number(savedMargin);
        if (Number.isFinite(value) && value >= 0 && value <= 50) setSafetyMarginPercent(value);
      }
    } catch { /* Storage may be blocked by browser privacy settings. */ }
    setTripPreferences(restored);
    setSetupOpen(
      !restored ||
        !restored.destination ||
        (restored.originMode === "manual" && !restored.origin) ||
        (restored.originMode === "device" && !restored.autoUpdateLocation),
    );
    setHasLoadedPreferences(true);
  }, []);

  useEffect(() => {
    if (!hasLoadedPreferences) return;
    try { window.localStorage.setItem(WAYPOINTS_STORAGE_KEY, serializeManualWaypoints(manualWaypoints.map(({ place }) => place))); } catch { /* Keep selected stops in memory if storage is unavailable. */ }
  }, [manualWaypoints, hasLoadedPreferences]);

  const origin = useMemo(() => {
    if (!tripPreferences) return null;
    return tripPreferences.originMode === "device" ? currentLocation : tripPreferences.origin;
  }, [tripPreferences, currentLocation]);
  useEffect(() => {
    if (!hasLoadedPreferences) return;
    try { window.localStorage.setItem(SAFETY_MARGIN_KEY, String(safetyMarginPercent)); } catch { /* In-memory margin remains usable. */ }
  }, [hasLoadedPreferences, safetyMarginPercent]);
  const destination = tripPreferences?.destination ?? null;
  const vehicle = tripPreferences?.vehicle ?? null;
  const savePreferences = useCallback((next: TripPreferences, closeSetup = true) => {
    setTripPreferences(next); persistTripPreferences(next);
    if (next.originMode === "manual") clearDeviceLocation();
    if (closeSetup) setSetupOpen(false);
  }, [clearDeviceLocation]);
  return { hasLoadedPreferences, tripPreferences, setTripPreferences, setupOpen, setSetupOpen, currentLocation, locationMessage, requestDeviceLocation, safetyMarginPercent, setSafetyMarginPercent, manualWaypoints, setManualWaypoints, origin, destination, vehicle, savePreferences };
}
