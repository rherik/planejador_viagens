import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calculateTripRoute } from "@/lib/route-service";
import { directKey, distanceBetween, type RouteResult } from "@/lib/trip-app-helpers";
import type { Stop } from "@/data/route";
import type { GeoPlace, TripPreferences } from "@/lib/trip-planning";

export function useTripRoute({ origin, destination, activeStops, tripPreferences, hasLoadedPreferences }: { origin: GeoPlace | null; destination: GeoPlace | null; activeStops: Stop[]; tripPreferences: TripPreferences | null; hasLoadedPreferences: boolean }) {
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [directRoute, setDirectRoute] = useState<{ key: string; durationSeconds: number } | null>(null);
  const [directError, setDirectError] = useState<{ key: string; message: string } | null>(null);
  const directRequest = useRef<{ key: string; token: number } | null>(null);
  const directToken = useRef(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const lastRouteRequest = useRef<{
    origin: GeoPlace;
    destination: GeoPlace;
    viaKey: string;
    signature: string;
  } | null>(null);
  const routeRequestId = useRef(0);
  const routeViaPoints = useMemo(
    () => activeStops.slice(1, -1).map((stop) => ({ label: stop.name, lat: stop.lat, lon: stop.lng })),
    [activeStops],
  );
  const routeSignature = useMemo(() => {
    if (!origin || !destination) return "";
    return JSON.stringify({
      origin: [origin.lat, origin.lon],
      destination: [destination.lat, destination.lon],
      via: routeViaPoints.map((point) => [point.lat, point.lon]),
    });
  }, [origin, destination, routeViaPoints]);
  const viaSignature = useMemo(
    () => JSON.stringify(routeViaPoints.map((point) => [point.lat, point.lon])),
    [routeViaPoints],
  );

  const previousRequest = lastRouteRequest.current;
  const stableOrigin = origin && destination && previousRequest && tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation && previousRequest.destination.lat === destination.lat && previousRequest.destination.lon === destination.lon && previousRequest.viaKey === viaSignature && distanceBetween(previousRequest.origin, origin) < 5 ? previousRequest.origin : origin;
  const baseKey = stableOrigin && destination ? directKey(stableOrigin, destination) : "";
  const refreshDirectRoute = useCallback(async (start: GeoPlace, finish: GeoPlace) => {
    const key = directKey(start, finish);
    const token = ++directToken.current;
    directRequest.current = { key, token };
    setDirectError(null);
    try {
      const result = await calculateTripRoute({ data: { origin: start, destination: finish, viaPoints: [] } });
      if (directRequest.current?.token !== token) return;
      if (result.ok) setDirectRoute({ key, durationSeconds: result.route.durationSeconds });
      else setDirectError({ key, message: "Rota direta indisponível. Recalcule para tentar novamente." });
    } catch {
      if (directRequest.current?.token === token) setDirectError({ key, message: "Rota direta indisponível. Recalcule para tentar novamente." });
    } finally {
      if (directRequest.current?.token === token) directRequest.current = null;
    }
  }, []);

  useEffect(() => {
    if (!stableOrigin || !destination || !baseKey || routeViaPoints.length === 0) return;
    if (directRoute?.key === baseKey || directRequest.current?.key === baseKey || directError?.key === baseKey) return;
    void refreshDirectRoute(stableOrigin, destination);
  }, [stableOrigin, destination, baseKey, routeViaPoints.length, directRoute, directError, refreshDirectRoute]);

  const refreshRoute = useCallback(
    async (start: GeoPlace, finish: GeoPlace, viaPoints: GeoPlace[], signature: string) => {
      const requestId = ++routeRequestId.current;
      setRouteLoading(true);
      setRouteError(null);
      try {
        const result = await calculateTripRoute({
          data: { origin: start, destination: finish, viaPoints },
        });
        if (requestId !== routeRequestId.current) return;
        if (result.ok) {
          setRoute({ ...result.route, signature });
          if (viaPoints.length === 0) {
            directRequest.current = null;
            setDirectRoute({ key: directKey(start, finish), durationSeconds: result.route.durationSeconds });
            setDirectError(null);
          }
          setRouteError(null);
        } else {
          setRoute(null);
          setRouteError(result.message);
        }
      } catch {
        if (requestId === routeRequestId.current) {
          setRoute(null);
          setRouteError("Não foi possível calcular a rota agora. Você ainda pode editar origem e destino.");
        }
      } finally {
        if (requestId === routeRequestId.current) setRouteLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!hasLoadedPreferences || !tripPreferences || !origin || !destination || !routeSignature) {
      ++routeRequestId.current;
      directRequest.current = null;
      lastRouteRequest.current = null;
      setRoute(null);
      setRouteLoading(false);
      return;
    }
    const previous = lastRouteRequest.current;
    const followingDevice = tripPreferences.originMode === "device" && tripPreferences.autoUpdateLocation;
    if (
      followingDevice &&
      previous &&
      previous.destination.lat === destination.lat &&
      previous.destination.lon === destination.lon &&
      previous.viaKey === viaSignature &&
      distanceBetween(previous.origin, origin) < 5
    ) {
      return;
    }
    if (previous?.signature === routeSignature) return;
    lastRouteRequest.current = { origin, destination, viaKey: viaSignature, signature: routeSignature };
    void refreshRoute(origin, destination, routeViaPoints, routeSignature);
  }, [
    hasLoadedPreferences,
    tripPreferences,
    origin,
    destination,
    routeSignature,
    viaSignature,
    routeViaPoints,
    refreshRoute,
  ]);

  const routeMatchesNearbyDeviceLocation = Boolean(route && origin && destination && tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation && lastRouteRequest.current?.signature === route.signature && lastRouteRequest.current?.viaKey === viaSignature && lastRouteRequest.current?.destination.lat === destination.lat && lastRouteRequest.current?.destination.lon === destination.lon && distanceBetween(lastRouteRequest.current.origin, origin) < 5);
  const currentRoute = route && !routeLoading && (route.signature === routeSignature || routeMatchesNearbyDeviceLocation) ? route : null;
  const distanceKm = currentRoute ? currentRoute.distanceMeters / 1000 : null;
  const refreshRouteManually = () => {
    if (!origin || !destination || !routeSignature) return;
    lastRouteRequest.current = { origin, destination, viaKey: viaSignature, signature: routeSignature };
    void refreshRoute(origin, destination, routeViaPoints, routeSignature);
    if (routeViaPoints.length > 0 && directRoute?.key !== directKey(origin, destination) && directRequest.current?.key !== directKey(origin, destination)) void refreshDirectRoute(origin, destination);
  };

  const directDurationSeconds = currentRoute && routeViaPoints.length === 0 ? currentRoute.durationSeconds : directRoute?.key === baseKey ? directRoute.durationSeconds : null;
  const resetRoute = useCallback(() => { ++routeRequestId.current; lastRouteRequest.current = null; directRequest.current = null; setDirectError(null); setRoute(null); setRouteLoading(false); }, []);
  return { route, routeLoading, routeError, routeViaPoints, routeSignature, currentRoute, distanceKm, directDurationSeconds, directError, baseKey, routeMatchesNearbyDeviceLocation, lastRouteRequest, refreshRouteManually, resetRoute };
}
