import {
  forecastWindowStatus,
  selectHourlyForecast,
  type WeatherAtPoint,
  type WeatherRoutePoint,
  type WeatherHourly,
} from "./route-weather.ts";

const URL_BASE = "https://api.open-meteo.com/v1/forecast";
const ERROR_MESSAGE =
  "Não foi possível obter uma previsão confiável agora. Tente novamente mais tarde.";

export function createWeatherService({
  fetchImpl = fetch,
  now = Date.now,
}: { fetchImpl?: typeof fetch; now?: () => number } = {}) {
  return async function lookupRouteWeather(points: WeatherRoutePoint[]): Promise<WeatherAtPoint[]> {
    if (
      points.length < 2 ||
      points.length > 5 ||
      points.some(
        (point) =>
          typeof point.label !== "string" ||
          !point.label.trim() ||
          point.label.length > 240 ||
          !Number.isFinite(point.lat) ||
          Math.abs(point.lat) > 90 ||
          !Number.isFinite(point.lon) ||
          Math.abs(point.lon) > 180 ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(point.eta) ||
          forecastWindowStatus(point.eta, 1, now()) !== "available",
      )
    )
      throw new Error(
        "A previsão está disponível apenas para viagens dentro dos próximos 16 dias.",
      );
    const url = new URL(URL_BASE);
    url.searchParams.set("latitude", points.map((point) => String(point.lat)).join(","));
    url.searchParams.set("longitude", points.map((point) => String(point.lon)).join(","));
    url.searchParams.set("hourly", "temperature_2m,precipitation_probability,weather_code");
    url.searchParams.set("timezone", "auto");
    url.searchParams.set("timeformat", "unixtime");
    url.searchParams.set("forecast_days", "16");
    try {
      const response = await fetchImpl(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(ERROR_MESSAGE);
      const data: unknown = await response.json();
      const locations: unknown[] = Array.isArray(data) ? data : [data];
      if (locations.length !== points.length) throw new Error(ERROR_MESSAGE);
      return points.map((point, index) => {
        const entry = locations[index];
        if (!entry || typeof entry !== "object" || !("hourly" in entry))
          throw new Error(ERROR_MESSAGE);
        const selected = selectHourlyForecast(entry.hourly as WeatherHourly, point.eta);
        if (!selected) throw new Error(ERROR_MESSAGE);
        return { ...point, ...selected };
      });
    } catch {
      throw new Error(ERROR_MESSAGE);
    }
  };
}

export const lookupRouteWeather = createWeatherService();
