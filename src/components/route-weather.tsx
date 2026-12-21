import { useEffect, useMemo, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  RefreshCw,
  Sun,
} from "lucide-react";
import type { GeoPlace } from "@/lib/trip-planning";
import { findRouteWeather } from "@/lib/route-weather-lookup";
import {
  forecastWindowStatus,
  sampleRouteWeatherPoints,
  type WeatherAtPoint,
  type WeatherCoordinate,
} from "@/lib/route-weather";

export type WeatherPanelProps = {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  viaPoints: GeoPlace[];
  departureAt: string | null;
  distanceKm: number | null;
  durationMinutes: number | null;
  enabled: boolean;
  onBusyChange?: (busy: boolean) => void;
  onWeatherData?: (points: WeatherAtPoint[]) => void;
  /** Ordered road geometry returned by the route service, not a straight-line approximation. */
  geometry?: WeatherCoordinate[] | null;
};

type LookupState = { key: string; points: WeatherAtPoint[] | null; error: string | null };

function describeWeather(code: number) {
  if (code === 0) return { label: "Céu limpo", Icon: Sun };
  if (code <= 3) return { label: "Parcialmente nublado", Icon: CloudSun };
  if (code === 45 || code === 48) return { label: "Neblina", Icon: CloudFog };
  if (code >= 95) return { label: "Trovoadas", Icon: CloudLightning };
  if (code >= 51 && code <= 57) return { label: "Garoa", Icon: CloudDrizzle };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))
    return { label: "Chuva", Icon: CloudRain };
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86))
    return { label: "Neve", Icon: CloudSnow };
  return { label: "Condições variáveis", Icon: Cloud };
}

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function WeatherPanel({
  origin,
  destination,
  viaPoints,
  departureAt,
  distanceKm,
  durationMinutes,
  enabled,
  geometry,
  onBusyChange,
  onWeatherData,
}: WeatherPanelProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LookupState | null>(null);
  const departureIso =
    departureAt && Number.isFinite(Date.parse(departureAt))
      ? new Date(departureAt).toISOString()
      : null;
  const configured =
    enabled &&
    origin !== null &&
    destination !== null &&
    departureIso !== null &&
    distanceKm !== null &&
    Number.isFinite(distanceKm) &&
    distanceKm > 0 &&
    durationMinutes !== null &&
    Number.isFinite(durationMinutes) &&
    durationMinutes > 0;
  const windowStatus = configured
    ? forecastWindowStatus(departureIso!, durationMinutes!)
    : "invalid";
  const points = useMemo(
    () =>
      configured && windowStatus === "available" && geometry && geometry.length >= 2
        ? sampleRouteWeatherPoints({
            origin: origin!,
            destination: destination!,
            viaPoints,
            geometry,
            departureAt: departureIso!,
            durationMinutes: durationMinutes!,
          })
        : [],
    [
      configured,
      windowStatus,
      origin,
      destination,
      viaPoints,
      geometry,
      departureIso,
      durationMinutes,
    ],
  );
  const eligible = configured && windowStatus === "available" && points.length >= 2;
  const key = JSON.stringify([eligible, distanceKm, points, attempt]);

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    const timer = window.setTimeout(() => {
      const requestedPoints = (
        JSON.parse(key) as [boolean, number | null, typeof points, number]
      )[2];
      void findRouteWeather({ data: { points: requestedPoints } })
        .then((result) => {
          if (!active) return;
          setState(
            result.ok
              ? { key, points: result.points, error: null }
              : { key, points: null, error: result.message },
          );
        })
        .catch(() => {
          if (active)
            setState({
              key,
              points: null,
              error: "A consulta à previsão falhou. Tente novamente.",
            });
        });
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [eligible, key]);

  const current = eligible && state?.key === key ? state : null;
  const loading = eligible && current === null;
  useEffect(() => {
    onBusyChange?.(loading);
    return () => {
      onBusyChange?.(false);
    };
  }, [loading, onBusyChange]);

  useEffect(() => {
    if (current?.points && current.points.length > 0) {
      onWeatherData?.(current.points);
    }
  }, [current, onWeatherData]);
  return (
    <section
      aria-labelledby="route-weather-heading"
      className="rounded-2xl border-2 border-line bg-surface p-4 text-fg shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Planejamento da viagem
          </p>
          <h2 id="route-weather-heading" className="mt-1 font-display text-2xl font-semibold">
            Previsão na rota
          </h2>
        </div>
        <span className="rounded-full border border-line bg-bg px-3 py-1 text-xs font-semibold text-fg">
          Até 16 dias
        </span>
      </div>
      {!configured ? (
        <p className="mt-4 text-sm text-fg">
          Configure a viagem e calcule a rota para consultar a previsão.
        </p>
      ) : windowStatus === "outside" ? (
        <p className="mt-4 rounded-lg border border-line bg-bg p-3 text-sm text-fg" role="status">
          A saída ou chegada está fora da janela de previsão de 16 dias. Nenhuma previsão foi
          estimada para esta data.
        </p>
      ) : !eligible ? (
        <p className="mt-4 rounded-lg border border-line bg-bg p-3 text-sm text-fg" role="status">
          Aguardando a geometria da rota para estimar o clima ao longo do percurso.
        </p>
      ) : loading ? (
        <p
          className="mt-4 rounded-lg border border-line bg-bg p-3 text-sm text-fg"
          role="status"
          aria-live="polite"
        >
          Consultando previsão para saída e percurso…
        </p>
      ) : current?.error ? (
        <div className="mt-4 rounded-lg border border-line bg-bg p-3 text-sm text-fg" role="alert">
          <p>{current.error}</p>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary px-3 font-semibold text-primary hover:bg-bg"
            onClick={() => setAttempt((value) => value + 1)}
          >
            <RefreshCw aria-hidden className="size-4" />
            Tentar novamente
          </button>
        </div>
      ) : current?.points ? (
        <>
          <p className="mt-3 text-sm text-fg">
            {current.points.length} pontos na rota · {Math.round(distanceKm!)} km · horários
            estimados pelo tempo total de viagem.
          </p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {current.points.map((point, index) => {
              const { Icon, label } = describeWeather(point.weatherCode);
              return (
                <li
                  key={`${index}-${point.eta}`}
                  className="rounded-xl border border-line bg-bg p-4 text-fg"
                >
                  <div className="flex items-start gap-3">
                    <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <h3 className="break-words font-semibold">{point.label}</h3>
                      <p className="text-sm">
                        Chegada estimada: {dateTimeFormatter.format(new Date(point.eta))}
                      </p>
                      <p className="mt-2 text-lg font-bold">{Math.round(point.temperatureC)} °C</p>
                      <p className="text-sm">
                        {label} · {Math.round(point.precipitationProbability)}% de chance de
                        precipitação
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs leading-relaxed text-fg">
            Horários no fuso deste dispositivo. Previsão horária mais próxima da chegada estimada a
            cada ponto; o trânsito, as paradas e o clima local podem variar. Consulte novamente
            antes de partir.
          </p>
        </>
      ) : null}
      <p className="mt-4 border-t border-line pt-3 text-xs text-fg">
        Dados meteorológicos:{" "}
        <a
          href="https://open-meteo.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline underline-offset-2 hover:text-primary"
        >
          Open-Meteo
        </a>{" "}
        (CC BY 4.0). Uso gratuito somente não comercial.
      </p>
    </section>
  );
}
