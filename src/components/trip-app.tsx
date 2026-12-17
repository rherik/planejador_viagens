import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { DonationModal } from "@/components/donation-modal";
import { ResearchFeedback } from "@/components/research-feedback";
import { RouteNavigationMenu } from "@/components/route-navigation-menu";
import { CAR_PREP } from "@/data/vehicles";
import { prep, stops, type Kind, type Stop } from "@/data/route";
import { DESTINATIONS } from "@/data/destinations";
import { DestinationRecommendations } from "@/components/destination-recommendations";
import { ProjectOverview } from "@/components/project-overview";
import { WeatherPanel } from "@/components/route-weather";
import { ItineraryCustomizer } from "@/components/itinerary-customizer";
import { TollCostBreakdown } from "@/components/toll-cost-breakdown";
import { TripNavbar } from "@/components/trip-navbar";
import { TripRouteMap } from "@/components/trip-route-map";
import { TripSetupDialog } from "@/components/trip-setup-dialog";
import { calculateTripRoute, findDestinationMetrics, searchTripPlaces } from "@/lib/route-service";
import { recalculateItinerary } from "@/lib/itinerary";
import { estimateRouteCosts, floorSafeDistanceKm, type RouteCostEstimate, type VehicleProfile } from "@/lib/route-costs";
import { useRouteFuelPrice } from "@/components/use-route-fuel-price";
import { useDeviceLocation } from "@/components/use-device-location";
import { buildNavigationLinks, type FuelKind } from "@/lib/vehicle-fuel-ai";
import { tollEstimateForRoute } from "@/lib/route-tolls";
import {
  estimateTripTiming,
  restoreTripPreferences,
  serializeTripPreferences,
  type DestinationCandidate,
  type DestinationRecommendation,
  type GeoPlace,
  type RouteMetric,
  type TripPreferences,
  type TripTimingEstimate,
} from "@/lib/trip-planning";
import type { AIProvider, ItineraryAIOutput } from "@/lib/itinerary-ai-core";
import { vehicleIdentityError } from "@/lib/vehicle-identity";
import { restoreManualWaypoints, serializeManualWaypoints } from "@/lib/manual-waypoints";

const WAYPOINTS_STORAGE_KEY = "rota-livre.manual-waypoints.v1";

const SAFETY_MARGIN_KEY = "rota-livre.safety-margin-percent.v1";
const STORAGE_KEY = "rota-livre.trip-preferences.v1";
const START_ID = "trip-origin";
const DESTINATION_ID = "trip-destination";

const filters: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "sleep", label: "Pernoite" },
  { id: "fuel", label: "Abastecimento" },
  { id: "food", label: "Comida" },
  { id: "caution", label: "Atenção" },
];

type RouteResult = {
  distanceMeters: number;
  durationSeconds: number;
  legs: RouteMetric[];
  geometry: Array<{ lat: number; lon: number }>;
  signature: string;
};

type ManualWaypoint = { id: string; place: GeoPlace };

function money(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatArrival(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}min` : ""}` : `${remainder} min`;
}

function directKey(start: GeoPlace, finish: GeoPlace) {
  return JSON.stringify([start.lat, start.lon, finish.lat, finish.lon]);
}

function distanceBetween(a: GeoPlace, b: GeoPlace) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const lat1 = radians(a.lat);
  const lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function placeId(place: GeoPlace) {
  return `via-${place.lat.toFixed(4)}-${place.lon.toFixed(4)}`.replace(/[^\w-]/g, "_");
}

function endpointStop(place: GeoPlace, id: string, kind: "start" | "arrive"): Stop {
  const isStart = kind === "start";
  return {
    id,
    name: place.label,
    km: isStart ? 0 : 0,
    lat: place.lat,
    lng: place.lon,
    kinds: [kind],
    headline: isStart ? "Origem escolhida para esta viagem" : "Destino escolhido para esta viagem",
    detail: isStart ? "A estimativa parte da localidade informada." : "A chegada é estimada com base na rota rodoviária disponível.",
    plans: ["seguro"],
  };
}

function manualStop(waypoint: ManualWaypoint): Stop {
  return {
    id: waypoint.id,
    name: waypoint.place.label,
    km: 0,
    lat: waypoint.place.lat,
    lng: waypoint.place.lon,
    kinds: ["fuel", "food", "sleep"],
    headline: "Parada adicionada por você",
    detail: "A IA pode mantê-la na sequência; combustível, tempo e custos são recalculados pelo aplicativo.",
    plans: ["seguro"],
  };
}

export function TripApp() {
  const reducedMotion = useReducedMotion();
  const [hasLoadedPreferences, setHasLoadedPreferences] = useState(false);
  const [tripPreferences, setTripPreferences] = useState<TripPreferences | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const { currentLocation, locationMessage, requestDeviceLocation, clearDeviceLocation } = useDeviceLocation(hasLoadedPreferences && tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [directRoute, setDirectRoute] = useState<{ key: string; durationSeconds: number } | null>(null);
  const [directError, setDirectError] = useState<{ key: string; message: string } | null>(null);
  const directRequest = useRef<{ key: string; token: number } | null>(null);
  const directToken = useRef(0);
  const [safetyMarginPercent, setSafetyMarginPercent] = useState(20);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [destinationMetrics, setDestinationMetrics] = useState<Record<string, RouteMetric | null> | null>(null);
  const [destinationMetricsLoading, setDestinationMetricsLoading] = useState(false);
  const [destinationMetricsError, setDestinationMetricsError] = useState<string | null>(null);
  const [recommendationsOpen, setRecommendationsOpen] = useState(false);
  const [manualWaypoints, setManualWaypoints] = useState<ManualWaypoint[]>([]);
  const [waypointQuery, setWaypointQuery] = useState("");
  const [waypointResults, setWaypointResults] = useState<GeoPlace[]>([]);
  const [waypointError, setWaypointError] = useState<string | null>(null);
  const [waypointSearching, setWaypointSearching] = useState(false);
  const [mandatoryStopIds, setMandatoryStopIds] = useState<string[]>([START_ID, DESTINATION_ID]);
  const [excludedStopIds, setExcludedStopIds] = useState<string[]>([]);
  const [preferredOvernightStopId, setPreferredOvernightStopId] = useState<string | null>(null);
  const [activeStopId, setActiveStopId] = useState<string>(START_ID);
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [lodgingCostsText, setLodgingCostsText] = useState("");
  const [packingText, setPackingText] = useState("");
  const [preferencesText, setPreferencesText] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [aiResult, setAiResult] = useState<ItineraryAIOutput | null>(null);
  const [aiProvider, setAiProvider] = useState<AIProvider | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const routeRequestId = useRef(0);
  const recommendationRequestId = useRef(0);
  const manualPriceRevision = useRef(0);
  const generationRequestId = useRef(0);
  const busyOverlayRef = useRef<HTMLDivElement>(null);
  const lastRouteRequest = useRef<{
    origin: GeoPlace;
    destination: GeoPlace;
    viaKey: string;
    signature: string;
  } | null>(null);
  const lastRecommendationOrigin = useRef<GeoPlace | null>(null);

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
  const br040CatalogEstimate = useMemo(
    () =>
      origin && destination && manualWaypoints.length === 0
        ? tollEstimateForRoute(origin, destination, vehicle?.vehicleClass ?? "car")
        : null,
    [origin, destination, manualWaypoints.length, vehicle?.vehicleClass],
  );
  const usesBr040Catalog = Boolean(br040CatalogEstimate);
  const staticIntermediateStops = useMemo(
    () =>
      usesBr040Catalog
        ? stops.filter((stop) => stop.plans.includes("seguro") && stop.id !== "rio" && stop.id !== "bsb")
        : [],
    [usesBr040Catalog],
  );

  const routeStopCandidates = useMemo(() => {
    if (!origin || !destination) return [];
    const start = endpointStop(origin, START_ID, "start");
    const end = endpointStop(destination, DESTINATION_ID, "arrive");
    const vias = usesBr040Catalog
      ? [...staticIntermediateStops, ...manualWaypoints.map(manualStop)]
      : manualWaypoints.map(manualStop);
    return [start, ...vias, end];
  }, [origin, destination, usesBr040Catalog, staticIntermediateStops, manualWaypoints]);

  const activeStopIds = useMemo(() => {
    if (aiResult) return aiResult.stopIds;
    return routeStopCandidates
      .filter((stop) => !excludedStopIds.includes(stop.id))
      .map((stop) => stop.id);
  }, [aiResult, routeStopCandidates, excludedStopIds]);
  const activeStops = useMemo(
    () => routeStopCandidates.filter((stop) => activeStopIds.includes(stop.id)),
    [routeStopCandidates, activeStopIds],
  );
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

  const refreshRecommendations = useCallback(async (place: GeoPlace) => {
    const requestId = ++recommendationRequestId.current;
    setDestinationMetricsLoading(true);
    setDestinationMetricsError(null);
    try {
      const result = await findDestinationMetrics({
        data: { origin: place, destinations: DESTINATIONS },
      });
      if (requestId !== recommendationRequestId.current) return;
      if (result.ok) {
        setDestinationMetrics(result.metrics);
        setDestinationMetricsError(null);
      } else {
        setDestinationMetrics(null);
        setDestinationMetricsError(result.message);
      }
    } catch {
      if (requestId === recommendationRequestId.current) {
        setDestinationMetrics(null);
        setDestinationMetricsError("O serviço de recomendações está indisponível agora.");
      }
    } finally {
      if (requestId === recommendationRequestId.current) setDestinationMetricsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedPreferences || !origin || (destination && !recommendationsOpen)) return;
    const previous = lastRecommendationOrigin.current;
    if (previous && distanceBetween(previous, origin) < 5) return;
    lastRecommendationOrigin.current = origin;
    void refreshRecommendations(origin);
  }, [hasLoadedPreferences, origin, destination, recommendationsOpen, refreshRecommendations]);

  const handleSearchPlaces = useCallback(async (query: string) => {
    const result = await searchTripPlaces({ data: { query } });
    if (!result.ok) throw new Error(result.message);
    return result.places;
  }, []);

  const saveTripPreferences = useCallback((next: TripPreferences, closeSetup = true) => {
    ++generationRequestId.current;
    setIsGenerating(false);
    setTripPreferences(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeTripPreferences(next));
    } catch {
      // Private browsing/storage limits do not block the active trip in memory.
    }
    if (next.originMode === "manual") clearDeviceLocation();
    setAiResult(null);
    setAiProvider(null);
    setAiError(null);
    if (closeSetup) setSetupOpen(false);
  }, [clearDeviceLocation]);

  const applyFuelPrice = useCallback((price: number, fuel: FuelKind, revision: number) => {
    if (manualPriceRevision.current !== revision) return;
    setTripPreferences((current) => {
      if (!current || current.vehicle.fuelType !== fuel || manualPriceRevision.current !== revision) return current;
      const next = { ...current, vehicle: { ...current.vehicle, fuelPricePerL: price } };
      try { window.localStorage.setItem(STORAGE_KEY, serializeTripPreferences(next)); } catch { /* In-memory planning still works. */ }
      return next;
    });
  }, []);
  const { lookup: fuelPriceLookup, message: fuelPriceMessage, loading: fuelPriceLoading, canRetry: canRetryFuelPrice, retry: retryFuelPrice } = useRouteFuelPrice({
    origin, destination, fuelType: vehicle?.fuelType, route, routeSignature, routeLoading,
    routeSummary: origin && destination ? [origin.label, ...routeViaPoints.map(point => point.label), destination.label].join(" → ") : "",
    manualPriceRevision, onApply: applyFuelPrice,
  });

  const handleSaveSetup = (next: TripPreferences, selectedWaypoints: GeoPlace[]) => {
    ++manualPriceRevision.current;
    setManualWaypoints(selectedWaypoints.map((place) => ({ id: placeId(place), place })));
    setExcludedStopIds([]);
    setMandatoryStopIds([START_ID, DESTINATION_ID]);
    setPreferredOvernightStopId(null);
    lastRouteRequest.current = null;
    lastRecommendationOrigin.current = null;
    saveTripPreferences(next);
  };

  const handleSelectDestination = (candidate: DestinationCandidate | DestinationRecommendation) => {
    if (!tripPreferences) {
      setSetupOpen(true);
      return;
    }
    const next = {
      ...tripPreferences,
      destination: { label: candidate.name, lat: candidate.lat, lon: candidate.lon },
    };
    lastRouteRequest.current = null;
    saveTripPreferences(next, false);
  };

  const handleEditVehicle = (nextVehicle: VehicleProfile) => {
    if (!tripPreferences) return;
    const current = tripPreferences.vehicle;
    const identityChanged = nextVehicle.name !== current.name || !Object.is(nextVehicle.vehicleYear, current.vehicleYear) || nextVehicle.vehicleClass !== current.vehicleClass;
    const fuelChanged = nextVehicle.fuelType !== current.fuelType;
    let resolved = nextVehicle;
    if (identityChanged) resolved = { ...resolved, consumptionKmPerL: Number.NaN, tankLiters: Number.NaN, usableLiters: Number.NaN };
    if (fuelChanged) resolved = { ...resolved, consumptionKmPerL: Number.NaN, fuelPricePerL: Number.NaN, tankLiters: Number.NaN, usableLiters: Number.NaN };
    if (identityChanged || fuelChanged || !Object.is(resolved.fuelPricePerL, current.fuelPricePerL)) ++manualPriceRevision.current;
    saveTripPreferences({ ...tripPreferences, vehicle: resolved }, false);
  };

  const handleVehicleClassChange = (vehicleClass: VehicleProfile["vehicleClass"]) => {
    if (!vehicle || vehicle.vehicleClass === vehicleClass) return;
    handleEditVehicle({ ...vehicle, vehicleClass, name: "", vehicleYear: undefined, manufactureYear: undefined });
  };

  const invalidateGeneration = () => {
    ++generationRequestId.current;
    setIsGenerating(false);
    setAiResult(null);
    setAiProvider(null);
    setAiError(null);
  };

  const addWaypoint = (place: GeoPlace) => {
    invalidateGeneration();
    const id = placeId(place);
    setManualWaypoints((current) => {
      if (current.some((waypoint) => waypoint.id === id) || current.length >= 8) return current;
      return [...current, { id, place }];
    });
    setWaypointQuery("");
    setWaypointResults([]);
    setMandatoryStopIds((current) => [...new Set([...current, id])]);
  };

  const removeWaypoint = (id: string) => {
    invalidateGeneration();
    setManualWaypoints((current) => current.filter((waypoint) => waypoint.id !== id));
    setMandatoryStopIds((current) => current.filter((stopId) => stopId !== id));
    setExcludedStopIds((current) => current.filter((stopId) => stopId !== id));
    if (preferredOvernightStopId === id) setPreferredOvernightStopId(null);
  };

  const activeStopsWithKm = useMemo(() => {
    if (
      !route ||
      route.signature !== routeSignature ||
      route.legs.length !== Math.max(0, activeStops.length - 1)
    ) {
      return activeStops;
    }
    let totalKm = 0;
    return activeStops.map((stop, index) => {
      if (index > 0) totalKm += (route.legs[index - 1]?.distanceMeters ?? 0) / 1000;
      return { ...stop, km: Math.round(totalKm) };
    });
  }, [activeStops, route, routeSignature]);

  const selectedActiveStopId =
    activeStopsWithKm.find((stop) => stop.id === activeStopId)?.id ?? activeStopsWithKm[0]?.id;
  const activeStop = activeStopsWithKm.find((stop) => stop.id === selectedActiveStopId) ?? null;
  const visibleStops = activeStopsWithKm.filter(
    (stop) => filter === "all" || stop.kinds.includes(filter),
  );
  const waypointPlaces = routeViaPoints;

  const lodgingInput = lodgingCostsText.trim() ? Number(lodgingCostsText.replace(",", ".")) : undefined;
  const tollEstimate = br040CatalogEstimate;
  const routeMatchesNearbyDeviceLocation = Boolean(route && origin && destination && tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation && lastRouteRequest.current?.signature === route.signature && lastRouteRequest.current?.viaKey === viaSignature && lastRouteRequest.current?.destination.lat === destination.lat && lastRouteRequest.current?.destination.lon === destination.lon && distanceBetween(lastRouteRequest.current.origin, origin) < 5);
  const currentRoute = route && !routeLoading && (route.signature === routeSignature || routeMatchesNearbyDeviceLocation) ? route : null;
  const distanceKm = currentRoute ? currentRoute.distanceMeters / 1000 : null;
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
  const directDurationSeconds = currentRoute && routeViaPoints.length === 0 ? currentRoute.durationSeconds : directRoute?.key === baseKey ? directRoute.durationSeconds : null;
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
  const checklistItems = vehicle?.vehicleClass === "car" ? CAR_PREP : prep;
  const packingItems = useMemo(
    () =>
      packingText
        .split(String.fromCharCode(10))
        .flatMap((line) => line.split(/[,;]/))
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20),
    [packingText],
  );

  const selectRouteStop = (id: string, checked: boolean) => {
    invalidateGeneration();
    setMandatoryStopIds((current) =>
      checked ? [...new Set([...current, id])] : current.filter((stopId) => stopId !== id),
    );
    if (checked) setExcludedStopIds((current) => current.filter((stopId) => stopId !== id));
  };

  const excludeRouteStop = (id: string, checked: boolean) => {
    invalidateGeneration();
    setExcludedStopIds((current) =>
      checked ? [...new Set([...current, id])] : current.filter((stopId) => stopId !== id),
    );
    if (checked) {
      setMandatoryStopIds((current) => current.filter((stopId) => stopId !== id));
      if (preferredOvernightStopId === id) setPreferredOvernightStopId(null);
    }
  };

  const refreshRouteManually = () => {
    if (!origin || !destination || !routeSignature) return;
    lastRouteRequest.current = { origin, destination, viaKey: viaSignature, signature: routeSignature };
    void refreshRoute(origin, destination, routeViaPoints, routeSignature);
    if (routeViaPoints.length > 0 && directRoute?.key !== directKey(origin, destination) && directRequest.current?.key !== directKey(origin, destination)) void refreshDirectRoute(origin, destination);
  };

  const refreshSuggestions = () => {
    if (!origin) return;
    lastRecommendationOrigin.current = origin;
    void refreshRecommendations(origin);
  };

  const handleRecalculate = async () => {
    if (!origin || !destination || !currentRoute || !costEstimate || !timing || directDurationSeconds === null) {
      setAiError("Calcule uma rota válida antes de pedir à IA para organizá-la.");
      return;
    }
    const startId = activeStops[0]?.id ?? START_ID;
    const destinationId = activeStops[activeStops.length - 1]?.id ?? DESTINATION_ID;
    const required = [...new Set([startId, destinationId, ...mandatoryStopIds])].filter(
      (id) => routeStopCandidates.some((stop) => stop.id === id) && !excludedStopIds.includes(id),
    );
    const availableStops = routeStopCandidates.map(({ id, name, kinds, headline }) => ({
      id,
      name,
      kinds,
      headline,
    }));
    const generationId = ++generationRequestId.current;
    setIsGenerating(true);
    setAiError(null);
    try {
      const result = await recalculateItinerary({
        data: {
          route: {
            origin: origin.label,
            destination: destination.label,
            distanceKm,
            departureAt: tripPreferences?.departureAt ?? "",
            minimumArrivalAt: timing.minimumArrivalAt.toISOString(),
            plannedArrivalAt: timing.plannedArrivalAt.toISOString(),
            daylightOnly: tripPreferences?.daylightOnly ?? false,
          },
          availableStops,
          mandatoryStopIds: required,
          excludedStopIds,
          preferredOvernightStopId,
          packingItems: [...checklistItems.map((item) => item.title), ...packingItems].slice(0, 30),
          preferences: preferencesText,
          vehicle: vehicle!,
        },
      });
      if (generationId !== generationRequestId.current) return;
      if (result.ok) {
        setAiResult(result.itinerary);
        setAiProvider(result.provider);
        setActiveStopId(result.itinerary.overnightStopId ?? result.itinerary.stopIds[0] ?? startId);
      } else {
        setAiError(result.message);
      }
    } catch {
      if (generationId === generationRequestId.current) setAiError("Não foi possível recalcular. A rota e os custos atuais foram mantidos; tente novamente.");
    } finally {
      if (generationId === generationRequestId.current) setIsGenerating(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!vehicle || !costEstimate || !currentRoute || !origin || !destination || !tripPreferences || !timing || directDurationSeconds === null) return;
    const pdfStops = activeStopsWithKm.map((stop) =>
      stop.km > 0 ? `${stop.name} · km ${stop.km.toLocaleString("pt-BR")}` : stop.name,
    );
    void import("@/lib/itinerary-pdf").then(({ downloadItineraryPdf }) => downloadItineraryPdf({
      generatedAt: new Date().toLocaleDateString("pt-BR"),
      planLabel: tripPreferences.daylightOnly ? "Somente durante o dia" : "Horário flexível",
      route: {
        origin: origin.label,
        destination: destination.label,
        originCoords: { lat: origin.lat, lon: origin.lon },
        destinationCoords: { lat: destination.lat, lon: destination.lon },
        waypoints: routeViaPoints,
        departureAt: tripPreferences.departureAt,
        minimumArrivalAt: timing.minimumArrivalAt.toISOString(),
        plannedArrivalAt: timing.plannedArrivalAt.toISOString(),
        daylightOnly: tripPreferences.daylightOnly,
      },
      timing: {
        baseArrivalAt: timing.minimumArrivalAt.toISOString(),
        baseDrivingMinutes: timing.minimumTravelMinutes,
        selectedRouteDrivingMinutes: timing.drivingMinutes,
        restMinutes: timing.restMinutes,
        marginMinutes: timing.marginMinutes,
        daylightWaitMinutes: timing.daylightWaitingMinutes,
      },
      vehicle,
      costs: costEstimate,
      tolls: tollEstimate,
      stops: pdfStops,
      packingItems: [...checklistItems.map((item) => item.title), ...packingItems, ...(aiResult?.packingSuggestions ?? [])],
      summary: aiResult?.summary,
      warnings: [
        ...(aiResult?.warnings ?? []),
        ...(tollEstimate ? [] : ["Pedágios não verificados para esta rota e excluídos do total."]),
      ],
    })).catch(() => setAiError("Não foi possível gerar o PDF. Tente novamente."));
  };

  const routeLabel = origin && destination ? `${origin.label} → ${destination.label}` : "Nova viagem";
  const navigationLinks = useMemo(
    () => origin && destination ? buildNavigationLinks(origin, destination, routeViaPoints) : null,
    [origin, destination, routeViaPoints],
  );
  const canRecalculate = Boolean(currentRoute && costEstimate && timing && vehicle && directDurationSeconds !== null);

  const routeSearch = async (query: string) => {
    setWaypointSearching(true);
    setWaypointError(null);
    try {
      const places = await handleSearchPlaces(query);
      setWaypointResults(places);
      if (!places.length) setWaypointError("Não encontramos essa parada. Tente cidade e estado.");
    } catch (error) {
      setWaypointError(error instanceof Error ? error.message : "A busca de paradas está indisponível.");
    } finally {
      setWaypointSearching(false);
    }
  };

  const recommendations = (
    <DestinationRecommendations
      origin={origin}
      vehicleClass={vehicle?.vehicleClass ?? "motorcycle"}
      daylightOnly={tripPreferences?.daylightOnly ?? true}
      metrics={destinationMetrics}
      loading={destinationMetricsLoading}
      error={destinationMetricsError}
      onRefresh={refreshSuggestions}
      onSelect={handleSelectDestination}
    />
  );

  const busyMessage = setupBusy ? "Buscando dados da viagem…" : routeLoading ? "Calculando o percurso…" : waypointSearching ? "Buscando paradas…" : isGenerating ? "Organizando o roteiro…" : null;
  useEffect(() => {
    if (busyMessage) busyOverlayRef.current?.focus();
  }, [busyMessage]);
  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-bg text-fg">
      <div inert={Boolean(busyMessage)} aria-busy={Boolean(busyMessage)}>
      <TripNavbar
        origin={origin}
        destination={destination}
        vehicle={vehicle}
        timing={directDurationSeconds === null ? null : timing}
        departureAt={tripPreferences?.departureAt ?? null}
        daylightOnly={tripPreferences?.daylightOnly ?? true}
        autoLocation={tripPreferences?.originMode === "device" && tripPreferences.autoUpdateLocation}
        onEdit={() => setSetupOpen(true)}
        onDonate={() => setDonationOpen(true)}
        routeAlternatives={[]}
      />

      <main>
        <section className={`mx-auto grid max-w-7xl gap-6 px-4 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] ${origin && destination ? "py-5 lg:py-6" : "py-7 lg:py-10"}`}>
          <div className="flex flex-col justify-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              {origin && destination ? "Seu planejamento de viagem" : "Rota Livre · planejador pessoal de viagens rodoviárias"}
            </p>
            <h1 className={`mt-3 max-w-xl font-display font-semibold leading-tight ${origin && destination ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl"}`}>
              {origin && destination ? "Seu percurso, custos e previsão de chegada" : "Planeje a estrada no seu ritmo — sem pacote de agência."}
            </h1>
            {!origin || !destination ? <p className="mt-4 max-w-xl text-muted">
              Escolha origem pelo navegador ou manualmente, destino, veículo e horário. O Rota Livre reúne recomendações, percurso, chegada estimada e custos conhecidos; você personaliza as paradas com IA e exporta o plano em PDF.
            </p> : null}
            {origin && destination ? (
              <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-surface px-3 py-2">{origin.label}</span>
                <ArrowUpRight className="size-4 text-primary" aria-hidden />
                <span className="rounded-full bg-surface px-3 py-2">{destination.label}</span>
              </div>
            ) : (
              <button type="button" onClick={() => setSetupOpen(true)} className="mt-6 inline-flex min-h-12 w-fit items-center rounded-full bg-primary px-5 font-semibold text-primary-ink">
                Configurar minha viagem
              </button>
            )}
            {routeError ? (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-caution/50 bg-surface p-3 text-sm text-muted" role="alert">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-caution" aria-hidden />{routeError}
              </p>
            ) : null}
            {locationMessage ? <p className="mt-3 text-xs text-muted" role="status">{locationMessage}</p> : null}
          </div>

          <div className="relative isolate z-0 min-h-[320px] overflow-hidden rounded-2xl border border-line bg-surface-2 lg:min-h-[430px]">
            <TripRouteMap origin={origin} destination={destination} waypoints={waypointPlaces} geometry={currentRoute?.geometry ?? null} />
            <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-10rem)] rounded-xl border border-line bg-bg px-3 py-2 text-sm">
              {routeLoading ? "Calculando rota…" : currentRoute ? `${(currentRoute.distanceMeters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} km rodoviários` : "O mapa mostrará a rota calculada"}
            </div>
            {navigationLinks && currentRoute ? (
              <div className="absolute right-3 top-3 z-10">
                <RouteNavigationMenu links={navigationLinks} />
              </div>
            ) : null}
            {currentRoute && timing ? (
              <div className="absolute bottom-3 left-3 right-3 grid grid-cols-2 gap-2 sm:left-auto sm:w-[22rem]">
                <div className="rounded-xl border border-line bg-bg p-3">
                  <p className="text-xs text-muted">Chegada sem paradas</p>
                  <p className="mt-1 font-display text-lg">{directDurationSeconds === null ? (directError?.key === baseKey ? "Rota direta indisponível" : "Calculando…") : formatArrival(timing.minimumArrivalAt)}</p>
                  {directDurationSeconds !== null ? <p className="text-xs text-muted">Rota direta · {durationLabel(timing.minimumTravelMinutes)} sem pausas</p> : null}
                </div>
                <div className="rounded-xl border border-line bg-bg p-3">
                  <p className="text-xs text-muted">Com sua margem</p>
                  <p className="mt-1 font-display text-lg">{formatArrival(timing.plannedArrivalAt)}</p>
                  <p className="text-xs text-muted">{durationLabel(timing.drivingMinutes)} de rota · pausas, margem e janela diurna</p>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {!origin || !destination ? recommendations : null}

        {origin && destination ? (
          <section className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Rota e paradas</p>
                <h2 className="mt-1 font-display text-3xl">Faça o caminho caber no seu dia</h2>
                <p className="mt-2 max-w-2xl text-sm text-muted">
                  A chegada sem paradas usa a estimativa da rota direta do OSRM. A rota escolhida acrescenta desvios, pausas e margem. O OSRM não informa o limite legal de velocidade de cada trecho; a janela diurna é aproximada (06h a 18h).
                </p>
              </div>
              <button type="button" onClick={refreshRouteManually} disabled={routeLoading} className="min-h-11 rounded-full border border-line px-4 text-sm hover:border-primary disabled:opacity-50">
                {routeLoading ? "Atualizando…" : "Recalcular rota"}
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Distância rodoviária" value={currentRoute ? `${Math.round(currentRoute.distanceMeters / 1000).toLocaleString("pt-BR")} km` : "—"} hint={currentRoute ? "Rota por ruas e rodovias" : "Aguardando cálculo"} />
              <Stat label="Combustível" value={costEstimate ? money(costEstimate.fuelCostBRL) : "—"} hint={costEstimate ? `${costEstimate.fuelLiters.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} L${costEstimate.reserveKnown ? ` · ${costEstimate.refuelStops} abastecimentos estimados` : " · reserva a informar"}` : "Complete os dados do veículo"} />
              <Stat label="Pedágios" value={costEstimate?.tollCostBRL === null ? "Não informado" : costEstimate ? money(costEstimate.tollCostBRL!) : "—"} hint={tollEstimate ? `${tollEstimate.chargedPlazaCount}/${tollEstimate.plazaCount} cobranças · tarifa base BR-040` : "Sem tarifa verificada para esta rota"} />
              <Stat label="Total conhecido" value={costEstimate ? money(costEstimate.totalKnownCostBRL) : "—"} hint={costEstimate?.tollCostBRL === null ? "Não inclui pedágios sem tarifa verificada" : costEstimate?.lodgingCostProvided ? "Combustível + pedágio + estadia informada" : "Hospedagem não informada; fora do total"} />
            </div>
            <div className="mt-6">
              <WeatherPanel origin={routeMatchesNearbyDeviceLocation && lastRouteRequest.current ? lastRouteRequest.current.origin : origin} destination={destination} viaPoints={routeViaPoints} geometry={currentRoute?.geometry ?? null} departureAt={tripPreferences?.departureAt ?? null} durationMinutes={timing && tripPreferences ? Math.max(1, Math.round((timing.plannedArrivalAt.getTime() - Date.parse(tripPreferences.departureAt)) / 60_000)) : null} distanceKm={distanceKm} enabled={Boolean(currentRoute)} />
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.85fr)]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl">Paradas no percurso</h3>
                    <p className="mt-1 text-sm text-muted">Adicione uma parada manual ou deixe a IA reorganizar as cadastradas.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {filters.map((item) => (
                      <button key={item.id} type="button" onClick={() => setFilter(item.id)} className={`min-h-10 rounded-full px-3 text-xs ${filter === item.id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void routeSearch(waypointQuery); }}>
                  <input className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-primary" value={waypointQuery} onChange={(event) => setWaypointQuery(event.currentTarget.value)} maxLength={200} placeholder="Adicionar parada (cidade, posto, atração)…" />
                  <button type="submit" disabled={waypointSearching || waypointQuery.trim().length < 2 || manualWaypoints.length >= 8} className="min-h-11 rounded-lg bg-surface px-4 text-sm disabled:opacity-50">
                    {waypointSearching ? "Buscando…" : "Buscar"}
                  </button>
                </form>
                {waypointError ? <p className="mt-2 text-sm text-caution" role="alert">{waypointError}</p> : null}
                {waypointResults.length ? (
                  <ul className="mt-2 space-y-1 rounded-xl border border-line bg-bg p-2">
                    {waypointResults.map((place, index) => (
                      <li key={`${place.lat}-${place.lon}-${index}`}>
                        <button type="button" onClick={() => addWaypoint(place)} className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-surface">{place.label}</button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <motion.ul layout={reducedMotion ? false : "position"} className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                  <AnimatePresence initial={false}>
                  {visibleStops.map((stop) => (
                    <motion.li layout={reducedMotion ? false : "position"} initial={{ opacity: 1, y: reducedMotion ? 0 : 6 }} animate={{ y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} key={stop.id}>
                      <div className={`flex items-start gap-3 px-3 py-3 ${stop.id === activeStop?.id ? "bg-bg/60" : ""}`}>
                        <button type="button" onClick={() => setActiveStopId(stop.id)} className="min-h-11 min-w-0 flex-1 text-left">
                          <span className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-medium">{stop.name}</span>
                            {stop.km > 0 ? <span className="text-xs text-muted">~ km {stop.km.toLocaleString("pt-BR")}</span> : null}
                          </span>
                          <span className="mt-1 block text-sm text-muted">{stop.headline}</span>
                        </button>
                        {manualWaypoints.some((waypoint) => waypoint.id === stop.id) ? (
                          <button type="button" onClick={() => removeWaypoint(stop.id)} className="min-h-11 px-2 text-xs text-muted hover:text-caution">Remover</button>
                        ) : null}
                      </div>
                    </motion.li>
                  ))}
                  </AnimatePresence>
                  {!visibleStops.length ? <li className="px-3 py-5 text-sm text-muted">Nenhuma parada corresponde a esse filtro.</li> : null}
                </motion.ul>
              </div>

              <article className="rounded-2xl border border-line bg-surface p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Parada selecionada</p>
                {activeStop ? (
                  <>
                    <p className="mt-1 text-sm text-muted">{activeStop.km > 0 ? `aprox. km ${activeStop.km.toLocaleString("pt-BR")}` : "início/fim do percurso"}</p>
                    <h3 className="mt-1 font-display text-2xl">{activeStop.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{activeStop.detail}</p>
                    {activeStop.link ? <a className="mt-3 inline-flex min-h-11 items-center text-sm text-primary underline" href={activeStop.link.href} target="_blank" rel="noreferrer">{activeStop.link.label}</a> : null}
                  </>
                ) : <p className="mt-3 text-sm text-muted">Escolha uma parada para ver os detalhes.</p>}
              </article>
            </div>
          </section>
        ) : null}

        {tollEstimate ? (
          <TollCostBreakdown selectedVehicleClass={vehicle?.vehicleClass ?? "car"} />
        ) : origin && destination ? (
          <section className="border-t border-line px-4 py-7 sm:px-8">
            <div className="mx-auto max-w-6xl rounded-xl border border-line bg-surface p-4">
              <h2 className="font-display text-2xl">Pedágios</h2>
              <p className="mt-2 text-sm text-muted">
                Ainda não temos tarifas verificadas para este percurso. A quantidade e o valor foram deixados como não informados e não entram no total conhecido.
              </p>
            </div>
          </section>
        ) : null}

        {origin && destination ? (
          <ItineraryCustomizer
            routeLabel={routeLabel}
            availableStops={routeStopCandidates}
            requiredStopIds={[START_ID, DESTINATION_ID]}
            mandatoryStopIds={mandatoryStopIds}
            excludedStopIds={excludedStopIds}
            onToggleMandatoryStop={selectRouteStop}
            onToggleExcludedStop={excludeRouteStop}
            preferredOvernightStopId={preferredOvernightStopId}
            onOvernightChange={(id) => { invalidateGeneration(); setPreferredOvernightStopId(id); }}
            vehicle={vehicle!}
            onVehicleClassChange={handleVehicleClassChange}
            onVehicleChange={handleEditVehicle}
            safetyMarginPercent={safetyMarginPercent}
            onSafetyMarginChange={(value) => { if (Number.isFinite(value) && value >= 0 && value <= 50) setSafetyMarginPercent(value); }}
            lodgingCostsText={lodgingCostsText}
            onLodgingCostsChange={(value) => setLodgingCostsText(value)}
            packingText={packingText}
            onPackingTextChange={(value) => { setPackingText(value); invalidateGeneration(); }}
            preferences={preferencesText}
            onPreferencesChange={(value) => { setPreferencesText(value); invalidateGeneration(); }}
            isGenerating={isGenerating}
            aiResult={aiResult}
            aiProvider={aiProvider}
            aiError={aiError}
            canDownloadPdf={canRecalculate}
            canRecalculate={Boolean(canRecalculate)}
            onRecalculate={handleRecalculate}
            onDownloadPdf={handleDownloadPdf}
          />
        ) : null}

        {origin && destination ? (
          <section className="border-t border-line px-4 py-8 sm:px-8">
            <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-display text-2xl">Estimativa do veículo</h2>
                {vehicle ? <p className="mt-2 text-sm text-muted">{vehicle.name}{vehicle.vehicleYear ? ` · ${vehicle.vehicleYear}` : ""} · {Number.isFinite(vehicle.consumptionKmPerL) ? `${vehicle.consumptionKmPerL} km/L` : "consumo a informar"} · {Number.isFinite(vehicle.tankLiters) ? `tanque ${vehicle.tankLiters} L` : "tanque a informar"} · {Number.isFinite(vehicle.fuelPricePerL) ? `${money(vehicle.fuelPricePerL)}/L` : "preço a informar"}.</p> : null}
                <p className="mt-2 text-xs text-muted">Preço de planejamento editável. {fuelPriceLookup ? "A pesquisa é uma referência, não é preço ao vivo; confirme no posto." : "Sem preço verificado para a rota atual; o cálculo usa o valor manual/de referência anterior."}</p>
                <ResearchFeedback state={fuelPriceLoading ? "loading" : fuelPriceMessage ? "error" : fuelPriceLookup ? "success" : null}>
                  {fuelPriceLoading ? <p>Pesquisando preços recentes de postos no corredor da rota… Você pode continuar editando.</p> : null}
                  {fuelPriceMessage ? <p>{fuelPriceMessage}</p> : null}
                  {fuelPriceLookup ? <>
                    <p>Média pesquisada: {money(fuelPriceLookup.averagePriceBRL)}/L · {fuelPriceLookup.stations.length} posto(s) · referência {fuelPriceLookup.sampledAt}. {fuelPriceLookup.note}</p>
                    <ul className="space-y-2">
                      {fuelPriceLookup.stations.map((station, index) => <li key={`${station.sourceUrl}-${index}`}><a className="underline underline-offset-2" href={station.sourceUrl} target="_blank" rel="noreferrer">{station.name} · {station.location} · {money(station.priceBRL)}/L · coleta {station.sampledAt}</a></li>)}
                    </ul>
                  </> : null}
                </ResearchFeedback>
                <button type="button" onClick={retryFuelPrice} disabled={!canRetryFuelPrice || fuelPriceLoading} className="mt-3 min-h-11 rounded-full border border-line px-4 text-xs hover:border-primary disabled:opacity-50">{fuelPriceMessage ? "Tentar novamente — preços" : "Pesquisar preços novamente"}</button>
                {costEstimate ? (
                  <ul className="mt-4 space-y-2 text-sm">
                    <li>Combustível: {costEstimate.fuelLiters.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} L · {money(costEstimate.fuelCostBRL)}.</li>
                    <li>Autonomia teórica com tanque cheio: {costEstimate.rangeKm.toLocaleString("pt-BR")} km.</li>
                    {costEstimate.reserveKnown ? <>
                      <li>Até a reserva: {costEstimate.rangeBeforeReserveKm.toLocaleString("pt-BR")} km · reserva de {costEstimate.reserveLiters.toLocaleString("pt-BR")} L.</li>
                      <li>Planeje abastecer antes de {floorSafeDistanceKm(costEstimate.safeRangeKm).toLocaleString("pt-BR")} km · margem de {costEstimate.safetyMarginPercent}% · {costEstimate.refuelStops} paradas estimadas.</li>
                      <li>Mínimo a comprar no percurso, saindo com tanque cheio: {costEstimate.minimumRoutePurchaseLiters.toLocaleString("pt-BR", {maximumFractionDigits: 2})} L.</li>
                    </> : <li className="text-caution">Reserva não informada. Confirme o volume utilizável para calcular um marco de abastecimento confiável.</li>}
                    <li className="text-xs text-muted">Os marcos são limites estimados, não postos verificados. Confirme postos abertos, acessíveis e com combustível compatível.</li>
                    <li>Pedágios: {costEstimate.tollCostBRL === null ? "sem tarifa verificada; fora do total" : `${costEstimate.tollPlazaCount} praças · ${costEstimate.chargedTollCount} cobranças · ${money(costEstimate.tollCostBRL)}`}.</li>
                    <li>Total conhecido: {money(costEstimate.totalKnownCostBRL)}{costEstimate.lodgingCostProvided ? " com hospedagem informada" : "; hospedagem não informada e excluída"}.</li>
                  </ul>
                ) : <p className="mt-3 text-sm text-caution">Informe consumo, tanque, combustível utilizável e preço por litro válidos.</p>}
                {vehicle?.name.includes("Civic") ? <p className="mt-3 text-xs text-muted">Valores iniciais são referências editáveis; confira as fontes retornadas para o ano, motor e combustível do seu veículo.</p> : null}
                {route && timing ? <p className="mt-3 text-xs text-muted">Rota escolhida: {durationLabel(timing.drivingMinutes)} de direção estimada pelo OSRM; pausas de 15 minutos a cada 2 horas. Estimativa, não garantia de chegada.</p> : null}
              </div>
              <div>
                <h2 className="font-display text-2xl">Antes de sair</h2>
                <ul className="mt-4 space-y-3">
                  {checklistItems.map((item) => (
                    <li key={item.id}>
                      <label className="flex gap-3">
                        <input type="checkbox" className="mt-1 size-5 accent-primary" checked={!!done[item.id]} onChange={() => setDone((current) => ({ ...current, [item.id]: !current[item.id] }))} />
                        <span><span className="block font-medium">{item.title}</span><span className="block text-sm text-muted">{item.text}</span></span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ) : null}
        {origin && destination ? (
          <details className="border-t border-line bg-surface" aria-label="Ideias de destino" onToggle={(event) => setRecommendationsOpen(event.currentTarget.open)}>
            <summary className="mx-auto flex min-h-14 max-w-7xl cursor-pointer items-center px-4 text-sm font-semibold sm:px-8">Explorar recomendações de destinos</summary>
            {recommendations}
          </details>
        ) : null}
        <ProjectOverview collapsed={Boolean(origin && destination)} />
      </main>
      </div>

      <TripSetupDialog
        open={setupOpen}
        initial={tripPreferences}
        initialWaypoints={manualWaypoints.map(({ place }) => place)}
        deviceLocation={currentLocation}
        locationMessage={locationMessage}
        onRequestDeviceLocation={requestDeviceLocation}
        onSearchPlaces={handleSearchPlaces}
        onSubmit={handleSaveSetup}
        onBusyChange={setSetupBusy}
        onOpenChange={setSetupOpen}
      />
      <DonationModal isOpen={donationOpen} onClose={() => setDonationOpen(false)} />
      {busyMessage ? <div ref={busyOverlayRef} role="status" aria-label="Processando viagem" aria-live="polite" tabIndex={-1} onKeyDown={(event) => { if (event.key === "Tab") event.preventDefault(); }} className="fixed inset-0 z-[1200] flex items-center justify-center bg-bg p-6 text-center text-fg outline-none">
        <div className="rounded-2xl border-2 border-line bg-surface p-6 shadow-2xl sm:p-8">
          <div className="mx-auto mb-4 size-10 animate-spin rounded-full border-4 border-line border-t-primary motion-reduce:animate-none" aria-hidden="true" />
          <p className="font-display text-xl font-semibold">{busyMessage}</p>
          <p className="mt-2 max-w-sm text-sm text-muted">Aguarde o processo terminar. Se o serviço falhar, você poderá tentar novamente.</p>
        </div>
      </div> : null}
    </div>
    </MotionConfig>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-4">
      <p className="text-xs text-muted">{label}</p>
      <motion.p key={value} initial={{ opacity: 1 }} animate={{ opacity: [0.75, 1] }} transition={{ duration: 0.2 }} className="mt-1 font-display text-xl">{value}</motion.p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}
