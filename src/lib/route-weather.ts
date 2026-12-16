import type { GeoPlace } from "./trip-planning.ts";

export type WeatherCoordinate = { lat: number; lon: number };
export type WeatherRoutePoint = WeatherCoordinate & { label: string; eta: string };
export type WeatherAtPoint = WeatherRoutePoint & {
  forecastAt: string;
  temperatureC: number;
  precipitationProbability: number;
  weatherCode: number;
};

export type WeatherHourly = {
  time: number[];
  temperature_2m: number[];
  precipitation_probability: number[];
  weather_code: number[];
};

export function selectHourlyForecast(
  hourly: WeatherHourly,
  eta: string,
): Pick<
  WeatherAtPoint,
  "forecastAt" | "temperatureC" | "precipitationProbability" | "weatherCode"
> | null {
  const target = Date.parse(eta);
  if (
    !Number.isFinite(target) ||
    !Array.isArray(hourly.time) ||
    hourly.time.length === 0 ||
    ![hourly.temperature_2m, hourly.precipitation_probability, hourly.weather_code].every(
      (values) => Array.isArray(values) && values.length === hourly.time.length,
    )
  )
    return null;
  let selected = -1;
  let closest = Infinity;
  for (let i = 0; i < hourly.time.length; i++) {
    const delta = Math.abs(hourly.time[i] * 1000 - target);
    if (Number.isFinite(delta) && delta < closest) {
      closest = delta;
      selected = i;
    }
  }
  if (selected < 0 || closest > 30 * 60_000) return null;
  const temperatureC = hourly.temperature_2m[selected];
  const precipitationProbability = hourly.precipitation_probability[selected];
  const weatherCode = hourly.weather_code[selected];
  if (
    !Number.isFinite(temperatureC) ||
    !Number.isFinite(precipitationProbability) ||
    precipitationProbability < 0 ||
    precipitationProbability > 100 ||
    !Number.isInteger(weatherCode) ||
    weatherCode < 0 ||
    weatherCode > 99
  )
    return null;
  return {
    forecastAt: new Date(hourly.time[selected] * 1000).toISOString(),
    temperatureC,
    precipitationProbability,
    weatherCode,
  };
}

const MAX_POINTS = 5;

export function forecastWindowStatus(
  departureAt: string,
  durationMinutes: number,
  now = Date.now(),
): "available" | "outside" | "invalid" {
  const departure = Date.parse(departureAt);
  if (!Number.isFinite(departure) || !Number.isFinite(durationMinutes) || durationMinutes <= 0)
    return "invalid";
  // forecast_days=16 covers today plus fifteen further calendar days, not sixteen days from this instant.
  const end = Math.floor(now / 86_400_000) * 86_400_000 + 16 * 86_400_000;
  return departure < now - 60 * 60_000 || departure + durationMinutes * 60_000 >= end
    ? "outside"
    : "available";
}

const EARTH_RADIUS_KM = 6371;

function distanceKm(a: WeatherCoordinate, b: WeatherCoordinate): number {
  const radians = Math.PI / 180;
  const dLat = (b.lat - a.lat) * radians;
  const dLon = (b.lon - a.lon) * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function sampleRouteWeatherPoints({
  origin,
  destination,
  viaPoints,
  geometry,
  departureAt,
  durationMinutes,
}: {
  origin: GeoPlace;
  destination: GeoPlace;
  viaPoints: GeoPlace[];
  geometry: WeatherCoordinate[];
  departureAt: string;
  durationMinutes: number;
}): WeatherRoutePoint[] {
  if (
    geometry.length < 2 ||
    geometry.length > 50_000 ||
    viaPoints.length > 10 ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0 ||
    !Number.isFinite(Date.parse(departureAt))
  )
    return [];
  if (
    geometry.some(
      (p) =>
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lon) > 180,
    )
  )
    return [];
  const cumulative = [0];
  for (let i = 1; i < geometry.length; i++)
    cumulative.push(cumulative[i - 1] + distanceKm(geometry[i - 1], geometry[i]));
  const total = cumulative.at(-1)!;
  if (total <= 0) return [];
  const mandatory = [
    { fraction: 0, label: origin.label },
    ...viaPoints.map((via) => {
      let closest = 0;
      for (let i = 1; i < geometry.length; i++)
        if (distanceKm(via, geometry[i]) < distanceKm(via, geometry[closest])) closest = i;
      return { fraction: cumulative[closest] / total, label: via.label };
    }),
    { fraction: 1, label: destination.label },
  ].sort((a, b) => a.fraction - b.fraction);
  // Preserve origin, destination and as many of the named stops as the five-point cap allows.
  const selected =
    mandatory.length <= MAX_POINTS
      ? mandatory
      : [
          mandatory[0],
          ...mandatory
            .slice(1, -1)
            .filter((_, index) => index % Math.ceil(viaPoints.length / (MAX_POINTS - 2)) === 0)
            .slice(0, MAX_POINTS - 2),
          mandatory.at(-1)!,
        ];
  while (selected.length < MAX_POINTS) {
    let widest = 0;
    for (let i = 1; i < selected.length - 1; i++)
      if (
        selected[i + 1].fraction - selected[i].fraction >
        selected[widest + 1].fraction - selected[widest].fraction
      )
        widest = i;
    const fraction = (selected[widest].fraction + selected[widest + 1].fraction) / 2;
    selected.splice(widest + 1, 0, { fraction, label: "No percurso" });
  }
  return selected.map(({ fraction, label }) => {
    const target = total * fraction;
    let index = 1;
    while (index < cumulative.length - 1 && cumulative[index] < target) index++;
    const span = cumulative[index] - cumulative[index - 1];
    const blend = span ? Math.max(0, Math.min(1, (target - cumulative[index - 1]) / span)) : 0;
    const a = geometry[index - 1],
      b = geometry[index];
    return {
      label,
      lat: a.lat + (b.lat - a.lat) * blend,
      lon: a.lon + (b.lon - a.lon) * blend,
      eta: new Date(Date.parse(departureAt) + fraction * durationMinutes * 60_000).toISOString(),
    };
  });
}
