import type { DestinationCandidate, GeoPlace, RouteMetric } from "./trip-planning.ts";

type RouteServiceEnv = {
  GEOCODER_BASE_URL?: string;
  ROUTING_API_BASE_URL?: string;
};
type RouteServiceOptions = {
  env?: RouteServiceEnv;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
};
type RouteResult = RouteMetric & {
  legs: RouteMetric[];
  geometry: Array<{ lat: number; lon: number }>;
};

const DEFAULT_GEOCODER_BASE_URL = "https://nominatim.openstreetmap.org";
const DEFAULT_ROUTING_API_BASE_URL = "https://router.project-osrm.org";
const APP_USER_AGENT = "RotaLivre/1.0 (+https://github.com/rherik/planejador_viagens)";
const MIN_GEOCODE_INTERVAL_MS = 1_100;
const CACHE_LIMIT = 100;
const sleepDefault = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function validPlace(place: GeoPlace): boolean {
  return (
    typeof place.label === "string" &&
    place.label.trim().length > 0 &&
    Number.isFinite(place.lat) &&
    place.lat >= -90 &&
    place.lat <= 90 &&
    Number.isFinite(place.lon) &&
    place.lon >= -180 &&
    place.lon <= 180
  );
}

function coordinateText(point: GeoPlace): string {
  return `${point.lon.toFixed(5)},${point.lat.toFixed(5)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function routeServiceError(): Error {
  return new Error("O serviço de rotas está indisponível no momento. Tente novamente.");
}

export function createRouteService({
  env = {},
  fetchImpl = fetch,
  now = Date.now,
  sleep = sleepDefault,
}: RouteServiceOptions = {}) {
  const geocoderBaseUrl = (env.GEOCODER_BASE_URL || DEFAULT_GEOCODER_BASE_URL).replace(/\/+$/, "");
  const routingBaseUrl = (env.ROUTING_API_BASE_URL || DEFAULT_ROUTING_API_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const geocodeCache = new Map<string, GeoPlace[]>();
  let nextGeocodeRequestAt = 0;
  let geocodeQueue: Promise<void> = Promise.resolve();
  let queuedGeocodes = 0;

  async function fetchGeocoderJson(url: URL): Promise<unknown> {
    if (queuedGeocodes >= 8) throw routeServiceError();
    queuedGeocodes++;
    const enqueuedAt = now();
    const previous = geocodeQueue;
    let release = () => {};
    geocodeQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      if (now() - enqueuedAt > 15_000) throw routeServiceError();
      const waitMs = nextGeocodeRequestAt - now();
      if (waitMs > 0) await sleep(waitMs);
      nextGeocodeRequestAt = now() + MIN_GEOCODE_INTERVAL_MS;
      return await fetchJson(url, {
        accept: "application/json",
        "accept-language": "pt-BR,pt;q=0.9,en;q=0.7",
        "user-agent": APP_USER_AGENT,
      });
    } finally {
      queuedGeocodes--;
      release();
    }
  }

  async function fetchJson(url: URL, headers?: HeadersInit): Promise<unknown> {
    try {
      const response = await fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw routeServiceError();
      return await response.json();
    } catch {
      throw routeServiceError();
    }
  }

  async function searchPlaces(query: string): Promise<GeoPlace[]> {
    const normalized = query.trim().replace(/\s+/g, " ");
    if (!normalized || normalized.length > 200) {
      throw new Error("Informe uma localidade com até 200 caracteres.");
    }
    const cacheKey = normalized.toLocaleLowerCase("pt-BR");
    const cached = geocodeCache.get(cacheKey);
    if (cached) return cached;

    const url = new URL(`${geocoderBaseUrl}/search`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("q", normalized);
    const response = await fetchGeocoderJson(url);
    if (!Array.isArray(response)) throw routeServiceError();

    const places = response.flatMap((item) => {
      const row = asRecord(item);
      const lat = Number(row?.lat);
      const lon = Number(row?.lon);
      const label = typeof row?.display_name === "string" ? row.display_name.trim() : "";
      if (!label || !Number.isFinite(lat) || !Number.isFinite(lon)) return [];
      const place = { label, lat, lon };
      return validPlace(place) ? [place] : [];
    });

    geocodeCache.set(cacheKey, places);
    if (geocodeCache.size > CACHE_LIMIT) {
      const oldest = geocodeCache.keys().next().value;
      if (oldest) geocodeCache.delete(oldest);
    }
    return places;
  }

  const reverseCache = new Map<string, { label: string; expiresAt: number }>();
  const reverseInFlight = new Map<string, Promise<GeoPlace>>();
  async function reverseGeocode(lat: number, lon: number): Promise<GeoPlace> {
    if (!validPlace({ label: "GPS", lat, lon })) throw new Error("Coordenadas de localização inválidas.");
    // Do not assign a neighbour's locality to a point across a city boundary.
    const cacheKey = `${lat},${lon}`;
    const cached = reverseCache.get(cacheKey);
    if (cached && cached.expiresAt > now()) return { label: cached.label, lat, lon };
    const pending = reverseInFlight.get(cacheKey);
    if (pending) return pending;
    const task = loadReverseLocation(lat, lon, cacheKey).finally(() => reverseInFlight.delete(cacheKey));
    reverseInFlight.set(cacheKey, task);
    return task;
  }
  async function loadReverseLocation(lat: number, lon: number, cacheKey: string): Promise<GeoPlace> {
    const url = new URL(`${geocoderBaseUrl}/reverse`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("zoom", "14");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    const response = asRecord(await fetchGeocoderJson(url));
    const address = asRecord(response?.address);
    const locality = address?.city ?? address?.town ?? address?.village ?? address?.municipality ?? address?.hamlet;
    const parts = [address?.suburb, locality, address?.state, address?.country]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .map((part) => part.trim());
    const label = [...new Set(parts)].join(", ").slice(0, 200);
    if (!label || typeof locality !== "string") throw new Error("Não foi possível identificar a localidade dessas coordenadas.");
    reverseCache.set(cacheKey, { label, expiresAt: now() + 5 * 60_000 });
    if (reverseCache.size > CACHE_LIMIT) reverseCache.delete(reverseCache.keys().next().value!);
    return { label, lat, lon };
  }

  async function getRoute(
    origin: GeoPlace,
    destination: GeoPlace,
    viaPoints: GeoPlace[] = [],
  ): Promise<RouteResult> {
    if (
      !validPlace(origin) ||
      !validPlace(destination) ||
      viaPoints.length > 10 ||
      viaPoints.some((place) => !validPlace(place))
    ) {
      throw new Error("Confira a origem, o destino e as paradas selecionadas.");
    }
    const routeRequestCoordinates = [origin, ...viaPoints, destination]
      .map(coordinateText)
      .join(";");
    const url = new URL(`${routingBaseUrl}/route/v1/driving/${routeRequestCoordinates}`);
    url.searchParams.set("overview", "full");
    url.searchParams.set("geometries", "geojson");
    url.searchParams.set("steps", "false");
    const response = asRecord(await fetchJson(url, { accept: "application/json", "user-agent": APP_USER_AGENT }));
    const routes = Array.isArray(response?.routes) ? response.routes : [];
    const route = asRecord(routes[0]);
    const distanceMeters = Number(route?.distance);
    const durationSeconds = Number(route?.duration);
    const rawLegs = Array.isArray(route?.legs) ? route.legs : [];
    const parsedLegs = rawLegs.flatMap((item) => {
      const leg = asRecord(item);
      const distance = Number(leg?.distance);
      const duration = Number(leg?.duration);
      return Number.isFinite(distance) && Number.isFinite(duration) && distance >= 0 && duration >= 0
        ? [{ distanceMeters: distance, durationSeconds: duration }]
        : [];
    });
    const legs =
      rawLegs.length === 0 && viaPoints.length === 0
        ? [{ distanceMeters, durationSeconds }]
        : parsedLegs;
    const geometry = asRecord(route?.geometry);
    const coordinates = Array.isArray(geometry?.coordinates) ? geometry.coordinates : [];
    if (
      response?.code !== "Ok" ||
      !Number.isFinite(distanceMeters) ||
      distanceMeters < 0 ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds < 0 ||
      legs.length !== viaPoints.length + 1 ||
      legs.some((leg) => !Number.isFinite(leg.distanceMeters) || !Number.isFinite(leg.durationSeconds)) ||
      coordinates.length < 2 ||
      coordinates.length > 50_000
    ) {
      throw routeServiceError();
    }
    const points = coordinates.flatMap((pair) => {
      if (!Array.isArray(pair) || pair.length < 2) return [];
      const lon = Number(pair[0]);
      const lat = Number(pair[1]);
      return Number.isFinite(lat) && Number.isFinite(lon) ? [{ lat, lon }] : [];
    });
    if (
      points.length < 2 ||
      points.some(
        (point) => point.lat < -90 || point.lat > 90 || point.lon < -180 || point.lon > 180,
      )
    ) {
      throw routeServiceError();
    }
    return { distanceMeters, durationSeconds, legs, geometry: points };
  }

  async function getDestinationMetrics(
    origin: GeoPlace,
    destinations: DestinationCandidate[],
  ): Promise<Record<string, RouteMetric | null>> {
    if (
      !validPlace(origin) ||
      destinations.length > 20 ||
      destinations.some(
        (place) =>
          !place.id ||
          !validPlace({ label: place.name, lat: place.lat, lon: place.lon }) ||
          !place.category ||
          typeof place.description !== "string",
      )
    ) {
      throw new Error("Não foi possível calcular as sugestões de rota.");
    }
    if (destinations.length === 0) return {};
    const coordinates = [
      coordinateText(origin),
      ...destinations.map((place) => coordinateText({ label: place.name, lat: place.lat, lon: place.lon })),
    ].join(";");
    const destinationIndexes = destinations.map((_, index) => index + 1).join(";");
    const url = new URL(`${routingBaseUrl}/table/v1/driving/${coordinates}`);
    url.searchParams.set("sources", "0");
    url.searchParams.set("destinations", destinationIndexes);
    url.searchParams.set("annotations", "distance,duration");
    const response = asRecord(await fetchJson(url, { accept: "application/json", "user-agent": APP_USER_AGENT }));
    const distancesRows = Array.isArray(response?.distances) ? response.distances : [];
    const durationsRows = Array.isArray(response?.durations) ? response.durations : [];
    const distances = Array.isArray(distancesRows[0]) ? distancesRows[0] : [];
    const durations = Array.isArray(durationsRows[0]) ? durationsRows[0] : [];
    if (response?.code !== "Ok" || distances.length !== destinations.length || durations.length !== destinations.length) {
      throw routeServiceError();
    }

    return Object.fromEntries(
      destinations.map((destination, index) => {
        const distanceValue = distances[index];
        const durationValue = durations[index];
        if (distanceValue === null || distanceValue === undefined || durationValue === null || durationValue === undefined) {
          return [destination.id, null];
        }
        const distanceMeters = Number(distanceValue);
        const durationSeconds = Number(durationValue);
        if (!Number.isFinite(distanceMeters) || !Number.isFinite(durationSeconds)) {
          return [destination.id, null];
        }
        return [destination.id, { distanceMeters, durationSeconds }];
      }),
    );
  }

  return { searchPlaces, reverseGeocode, getRoute, getDestinationMetrics };
}

const routeService = createRouteService({
  env: {
    GEOCODER_BASE_URL: process.env.GEOCODER_BASE_URL,
    ROUTING_API_BASE_URL: process.env.ROUTING_API_BASE_URL,
  },
});

export const searchPlaces = routeService.searchPlaces;
export const reverseGeocode = routeService.reverseGeocode;
export const getRoute = routeService.getRoute;
export const getDestinationMetrics = routeService.getDestinationMetrics;
