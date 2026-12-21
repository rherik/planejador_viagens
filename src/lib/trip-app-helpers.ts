import { STOP_CATEGORIES } from "./stop-categories.ts";
import type { Kind, Stop } from "../data/route.ts";
import type { GeoPlace, RouteMetric } from "./trip-planning.ts";

export const START_ID = "trip-origin";
export const DESTINATION_ID = "trip-destination";

export const filters: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "Tudo" },
  ...STOP_CATEGORIES.map(({ id, label }) => ({ id, label })),
];

export type RouteResult = {
  distanceMeters: number;
  durationSeconds: number;
  legs: RouteMetric[];
  geometry: Array<{ lat: number; lon: number }>;
  signature: string;
};

export type ManualWaypoint = { id: string; place: GeoPlace };

export function money(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatArrival(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}min` : ""}` : `${remainder} min`;
}

export function directKey(start: GeoPlace, finish: GeoPlace) {
  return JSON.stringify([start.lat, start.lon, finish.lat, finish.lon]);
}

export function distanceBetween(a: GeoPlace, b: GeoPlace) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const lat1 = radians(a.lat);
  const lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function placeId(place: GeoPlace) {
  return `via-${place.lat.toFixed(4)}-${place.lon.toFixed(4)}`.replace(/[^\w-]/g, "_");
}

export function endpointStop(place: GeoPlace, id: string, kind: "start" | "arrive"): Stop {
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

export function manualStop(waypoint: ManualWaypoint): Stop {
  return {
    id: waypoint.id,
    name: waypoint.place.label,
    km: 0,
    lat: waypoint.place.lat,
    lng: waypoint.place.lon,
    kinds: [],
    headline: "Parada adicionada por você",
    detail: "A IA pode mantê-la na sequência; combustível, tempo e custos são recalculados pelo aplicativo.",
    plans: ["seguro"],
  };
}

