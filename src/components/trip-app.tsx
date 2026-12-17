import { TripStopsPanel } from "@/components/trip-stops-panel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, TriangleAlert } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { DonationModal } from "@/components/donation-modal";
import { ResearchFeedback } from "@/components/research-feedback";
import { RouteNavigationMenu } from "@/components/route-navigation-menu";
import { CAR_PREP } from "@/data/vehicles";
import { prep, stops, type Kind } from "@/data/route";
import { DestinationRecommendations } from "@/components/destination-recommendations";
import { ProjectOverview } from "@/components/project-overview";
import { WeatherPanel } from "@/components/route-weather";
import { ItineraryCustomizer } from "@/components/itinerary-customizer";
import { AnttTollPanel } from "@/components/antt-toll-panel";
import { useAnttTolls } from "@/components/use-antt-tolls";
import { TripNavbar } from "@/components/trip-navbar";
import { TripRouteMap } from "@/components/trip-route-map";
import { TripSetupDialog } from "@/components/trip-setup-dialog";
import { searchTripPlaces } from "@/lib/route-service";
import { recalculateItinerary } from "@/lib/itinerary";
import { floorSafeDistanceKm, type VehicleProfile } from "@/lib/route-costs";
import { useRouteFuelPrice } from "@/components/use-route-fuel-price";
import { buildNavigationLinks, type FuelKind } from "@/lib/vehicle-fuel-ai";
import { tollEstimateForRoute } from "@/lib/route-tolls";
import {
  type DestinationCandidate,
  type DestinationRecommendation,
  type GeoPlace,
  type TripPreferences,
} from "@/lib/trip-planning";
import type { AIProvider, ItineraryAIOutput } from "@/lib/itinerary-ai-core";
import { START_ID, DESTINATION_ID, money, formatArrival, durationLabel, placeId, endpointStop, manualStop } from "@/lib/trip-app-helpers";
import { useTripRoute } from "@/components/use-trip-route";
import { useTripPreferences, persistTripPreferences } from "@/components/use-trip-preferences";
import { useTripCosts } from "@/components/use-trip-costs";
import { useTripRecommendations } from "@/components/use-trip-recommendations";

import { useTripExtras } from "@/components/use-trip-extras";
import { TripBudgetPanel } from "@/components/trip-budget-panel";
import { calculateBudget } from "@/lib/trip-budget";
import { applyStopCategories, stopCategoryLabels, validCategories, type StopCategory } from "@/lib/stop-categories";

export function TripApp() {
  const { hasLoadedPreferences, tripPreferences, setTripPreferences, setupOpen, setSetupOpen, currentLocation, locationMessage, requestDeviceLocation, safetyMarginPercent, setSafetyMarginPercent, manualWaypoints, setManualWaypoints, origin, destination, vehicle, savePreferences } = useTripPreferences();
  const [donationOpen, setDonationOpen] = useState(false);
  const [waypointQuery, setWaypointQuery] = useState("");
  const [waypointResults, setWaypointResults] = useState<GeoPlace[]>([]);
  const [waypointError, setWaypointError] = useState<string | null>(null);
  const [waypointSearching, setWaypointSearching] = useState(false);
  const [mandatoryStopIds, setMandatoryStopIds] = useState<string[]>([START_ID, DESTINATION_ID]);
  const [excludedStopIds, setExcludedStopIds] = useState<string[]>([]);
  const [preferredOvernightStopId, setPreferredOvernightStopId] = useState<string | null>(null);
  const [activeStopId, setActiveStopId] = useState<string>(START_ID);
  const [filter, setFilter] = useState<Kind | "all">("all");
  const { budgetDraft, setBudgetDraft, stopCategories, setStopCategories } = useTripExtras();
  const lodgingCostsText = budgetDraft.amounts.lodging;
  const setLodgingCostsText = (value: string) => setBudgetDraft(current => ({ ...current, amounts: { ...current.amounts, lodging: value } }));
  const [packingText, setPackingText] = useState("");
  const [preferencesText, setPreferencesText] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [aiResult, setAiResult] = useState<ItineraryAIOutput | null>(null);
  const [aiProvider, setAiProvider] = useState<AIProvider | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const manualPriceRevision = useRef(0);
  const generationRequestId = useRef(0);
  const busyOverlayRef = useRef<HTMLDivElement>(null);
  const { destinationMetrics, destinationMetricsLoading, destinationMetricsError, setRecommendationsOpen, refreshSuggestions, resetRecommendations } = useTripRecommendations(origin, destination, hasLoadedPreferences);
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
    return [start, ...vias.map(stop => applyStopCategories(stop, stopCategories)), end];
  }, [origin, destination, usesBr040Catalog, staticIntermediateStops, manualWaypoints, stopCategories]);

  const activeStopIds = useMemo(() => {
    if (aiResult) return aiResult.stopIds;
    return routeStopCandidates
      .filter((stop) => !excludedStopIds.includes(stop.id))
      .map((stop) => stop.id);
  }, [aiResult, routeStopCandidates, excludedStopIds]);
  const activeStops = useMemo(
    () => activeStopIds.flatMap(id => { const stop = routeStopCandidates.find(candidate => candidate.id === id); return stop ? [stop] : []; }),
    [routeStopCandidates, activeStopIds],
  );
  const { route, routeLoading, routeError, routeViaPoints, routeSignature, currentRoute, distanceKm, directDurationSeconds, directError, baseKey, routeMatchesNearbyDeviceLocation, lastRouteRequest, refreshRouteManually, resetRoute } = useTripRoute({ origin, destination, activeStops, tripPreferences, hasLoadedPreferences });

  const handleSearchPlaces = useCallback(async (query: string) => {
    const result = await searchTripPlaces({ data: { query } });
    if (!result.ok) throw new Error(result.message);
    return result.places;
  }, []);

  const saveTripPreferences = useCallback((next: TripPreferences, closeSetup = true) => {
    ++generationRequestId.current;
    setIsGenerating(false);
    savePreferences(next, closeSetup);
    setAiResult(null);
    setAiProvider(null);
    setAiError(null);
  }, [savePreferences]);

  const applyFuelPrice = useCallback((price: number, fuel: FuelKind, revision: number) => {
    if (manualPriceRevision.current !== revision) return;
    setTripPreferences((current) => {
      if (!current || current.vehicle.fuelType !== fuel || manualPriceRevision.current !== revision) return current;
      const next = { ...current, vehicle: { ...current.vehicle, fuelPricePerL: price } };
      persistTripPreferences(next);
      return next;
    });
  }, [setTripPreferences]);
  const { lookup: fuelPriceLookup, message: fuelPriceMessage, loading: fuelPriceLoading, canRetry: canRetryFuelPrice, retry: retryFuelPrice } = useRouteFuelPrice({
    origin, destination, fuelType: vehicle?.fuelType, route, routeSignature, routeLoading,
    routeSummary: origin && destination ? [origin.label, ...routeViaPoints.map(point => point.label), destination.label].join(" → ") : "",
    manualPriceRevision, onApply: applyFuelPrice,
  });

  const handleSaveSetup = (next: TripPreferences, selectedWaypoints: GeoPlace[]) => {
    ++manualPriceRevision.current;
    setManualWaypoints(selectedWaypoints.map((place) => ({ id: placeId(place), place })));
    const keptIds = new Set(selectedWaypoints.map(placeId));
    setStopCategories(current => Object.fromEntries(Object.entries(current).filter(([id]) => !id.startsWith("via-") || keptIds.has(id))));
    setExcludedStopIds([]);
    setMandatoryStopIds([START_ID, DESTINATION_ID]);
    setPreferredOvernightStopId(null);
    resetRoute();
    resetRecommendations();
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
    resetRoute();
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

  const toggleStopCategory = (id: string, category: StopCategory) => {
    const stop = routeStopCandidates.find(item => item.id === id);
    if (!stop || id === START_ID || id === DESTINATION_ID) return;
    const current = validCategories(stop.kinds);
    const next = current.includes(category) ? current.filter(item => item !== category) : [...current, category];
    setStopCategories(previous => ({ ...previous, [id]: next }));
    if (category === "sleep" && !next.includes("sleep") && preferredOvernightStopId === id) setPreferredOvernightStopId(null);
    invalidateGeneration();
  };

  const addWaypoint = (place: GeoPlace) => {
    invalidateGeneration();
    const id = placeId(place);
    setManualWaypoints((current) => {
      if (current.some((waypoint) => waypoint.id === id) || current.length >= 8) return current;
      return [...current, { id, place }];
    });
    setFilter("all");
    setActiveStopId(id);
    setWaypointQuery("");
    setWaypointResults([]);
    setMandatoryStopIds((current) => [...new Set([...current, id])]);
  };

  const removeWaypoint = (id: string) => {
    invalidateGeneration();
    setManualWaypoints((current) => current.filter((waypoint) => waypoint.id !== id));
    setStopCategories(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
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

  const antt = useAnttTolls(currentRoute, vehicle?.vehicleClass ?? "car");
  const { costEstimate, timing, tollEstimate } = useTripCosts({ lodgingCostsText, routeTollEstimate: antt.result?.known ?? null, vehicle, distanceKm, safetyMarginPercent, tripPreferences, currentRoute, directDurationSeconds });
  const budget = useMemo(() => calculateBudget(budgetDraft, costEstimate), [budgetDraft, costEstimate]);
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
          vehicle: { ...vehicle!, usableLiters: Number.isFinite(vehicle!.usableLiters) && vehicle!.usableLiters > 0 ? vehicle!.usableLiters : undefined },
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
    const pdfStops = activeStopsWithKm.map((stop) => {
      const labels = stopCategoryLabels(stop.kinds);
      return `${stop.name}${stop.km > 0 ? ` · km ${stop.km.toLocaleString("pt-BR")}` : ""}${labels.length ? ` — ${labels.join(", ")}` : ""}`;
    });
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
      budget,
      tolls: tollEstimate,
      tollsPartial: true,
      stops: pdfStops,
      packingItems: [...checklistItems.map((item) => item.title), ...packingItems, ...(aiResult?.packingSuggestions ?? [])],
      summary: aiResult?.summary,
      warnings: [
        ...(aiResult?.warnings ?? []),
        "ANTT: cobertura federal parcial; proximidade geométrica não comprova passagem. Tarifas desconhecidas ou estaduais ficam fora do total.",
        ...(antt.result?.fallback ? ["Fonte nacional ANTT indisponível; somente referência local Via Cristais consultada."] : []),
        ...(antt.result ? antt.result.matches.map(m => `${m.name} (${m.road}/${m.state}) — possível passagem; ${m.amountBRL === null ? "tarifa/sentido a confirmar" : money(m.amountBRL)}.`) : ["Consulta ANTT indisponível ou ainda não concluída."]),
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
              <Stat label="Pedágios" value={costEstimate?.tollCostBRL === null ? "Não informado" : costEstimate ? money(costEstimate.tollCostBRL!) : "—"} hint={tollEstimate ? `${tollEstimate.chargedPlazaCount}/${tollEstimate.plazaCount} tarifas conhecidas · parcial ANTT` : "Sem tarifa verificada para esta rota"} />
              <Stat label="Custos básicos conhecidos" value={costEstimate ? money(costEstimate.totalKnownCostBRL) : "—"} hint={costEstimate?.tollCostBRL === null ? "Não inclui pedágios sem tarifa verificada" : costEstimate?.lodgingCostProvided ? "Combustível + pedágio + estadia informada" : "Hospedagem não informada; fora do total"} />
            </div>
            <div className="mt-6">
              <WeatherPanel origin={routeMatchesNearbyDeviceLocation && lastRouteRequest.current ? lastRouteRequest.current.origin : origin} destination={destination} viaPoints={routeViaPoints} geometry={currentRoute?.geometry ?? null} departureAt={tripPreferences?.departureAt ?? null} durationMinutes={timing && tripPreferences ? Math.max(1, Math.round((timing.plannedArrivalAt.getTime() - Date.parse(tripPreferences.departureAt)) / 60_000)) : null} distanceKm={distanceKm} enabled={Boolean(currentRoute)} />
            </div>

            <TripStopsPanel filter={filter} setFilter={setFilter} waypointQuery={waypointQuery} setWaypointQuery={setWaypointQuery} waypointSearching={waypointSearching} waypointError={waypointError} waypointResults={waypointResults} manualWaypointIds={manualWaypoints.map(item => item.id)} routeSearch={routeSearch} addWaypoint={addWaypoint} removeWaypoint={removeWaypoint} visibleStops={visibleStops} activeStop={activeStop} setActiveStopId={setActiveStopId} toggleStopCategory={toggleStopCategory} />
          </section>
        ) : null}

        {origin && destination ? <TripBudgetPanel draft={budgetDraft} budget={budget} onChange={setBudgetDraft} /> : null}

        {origin && destination ? <AnttTollPanel {...antt} /> : null}
        <section className="border-t border-line px-4 py-5 sm:px-8"><div className="mx-auto max-w-6xl"><a href="/consultar-locais" className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm text-primary">Consultar avaliações e preços de postos (Google Places)</a><p className="mt-2 text-xs text-muted">Consulta opcional em tela separada, sem compartilhar a geometria da rota.</p></div></section>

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
                <button type="button" onClick={retryFuelPrice} disabled={!canRetryFuelPrice || fuelPriceLoading} className="mt-3 min-h-11 rounded-full border border-line px-4 text-xs hover:border-primary disabled:opacity-50">{fuelPriceMessage ? "Tentar novamente — preços" : "Pesquisar preços de combustível"}</button>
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
                    <li>Custos básicos conhecidos: {money(costEstimate.totalKnownCostBRL)}{costEstimate.lodgingCostProvided ? " com hospedagem informada" : "; hospedagem não informada e excluída"}.</li>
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
