import { ArrowLeft, ArrowRight, ArrowUpRight, Clock3, MapPinned, RefreshCw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { DESTINATIONS } from "@/data/destinations";
import type { TollVehicleClass } from "@/data/tolls";
import {
  averageSpeedForVehicleClass,
  dailyDriveLimitFor,
  rankDestinations,
  type DestinationCandidate,
  type GeoPlace,
  type RouteMetric,
} from "@/lib/trip-planning";

export function DestinationRecommendations({
  origin,
  vehicleClass,
  daylightOnly,
  metrics,
  loading,
  error,
  onRefresh,
  onSelect,
}: {
  origin: GeoPlace | null;
  vehicleClass: TollVehicleClass;
  daylightOnly: boolean;
  metrics: Record<string, RouteMetric | null> | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelect: (destination: DestinationCandidate) => void;
}) {
  const reducedMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(0);
  const ranked = origin && metrics
    ? rankDestinations({
        destinations: DESTINATIONS,
        routeMetrics: metrics,
        averageSpeedKmH: averageSpeedForVehicleClass(vehicleClass),
        daylightOnly,
        dailyDriveLimitMinutes: dailyDriveLimitFor(vehicleClass),
      })
    : [];
  const orderedIds = new Set(ranked.map((destination) => destination.id));
  const cards: Array<
    DestinationCandidate & {
      distanceKm: number | null;
      estimatedTravelMinutes: number | null;
      requiresOvernight: boolean;
    }
  > = ranked.length
    ? ranked
    : DESTINATIONS.map((destination) => ({
        ...destination,
        distanceKm: null,
        estimatedTravelMinutes: null,
        requiresOvernight: false,
      }));
  const activeIndex = Math.min(currentIndex, cards.length - 1);
  const showPrevious = () => setCurrentIndex((index) => Math.max(0, index - 1));
  const showNext = () => setCurrentIndex((index) => Math.min(cards.length - 1, index + 1));

  return (
    <section className="border-y border-line bg-surface px-4 py-10 sm:px-8" aria-labelledby="destinations-title">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Destinos para pegar a estrada
            </p>
            <h2 id="destinations-title" className="mt-2 font-display text-3xl sm:text-4xl">
              Ideias perto de você
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Sugestões ordenadas pelo tempo rodoviário estimado, veículo e preferência por viajar de dia.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={!origin || loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm text-fg transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden />
            {loading ? "Buscando rotas…" : "Atualizar sugestões"}
          </button>
        </div>

        {!origin ? (
          <p className="mt-5 rounded-xl border border-line px-4 py-3 text-sm text-muted" role="status">
            Defina sua origem para ordenar as sugestões. Você também pode pesquisar qualquer cidade no formulário da viagem.
          </p>
        ) : null}
        {error ? (
          <p className="mt-5 rounded-xl border border-caution/50 bg-bg px-4 py-3 text-sm text-muted" role="status">
            {error} Os destinos continuam disponíveis para seleção manual.
          </p>
        ) : null}
        {origin && metrics && ranked.length === 0 && !loading ? (
          <p className="mt-5 rounded-xl border border-line px-4 py-3 text-sm text-muted" role="status">
            Não encontramos rotas rodoviárias para esta origem no catálogo atual. Tente outra origem ou pesquise um destino manualmente.
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-fg" aria-live="polite" aria-atomic="true">
            Destino {activeIndex + 1} de {cards.length}
          </p>
          <div className="flex items-center gap-2" aria-label="Navegação dos destinos">
            <button type="button" onClick={showPrevious} disabled={activeIndex === 0}
              aria-label="Destino anterior"
              className="inline-flex size-11 items-center justify-center rounded-full border-2 border-line bg-bg text-fg disabled:opacity-40">
              <ArrowLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={showNext} disabled={activeIndex === cards.length - 1}
              aria-label="Próximo destino"
              className="inline-flex size-11 items-center justify-center rounded-full border-2 border-line bg-bg text-fg disabled:opacity-40">
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </div>
        </div>
        <div className="mx-auto mt-4 max-w-xl overflow-hidden rounded-2xl" aria-roledescription="carrossel">
          <motion.div className="flex" initial={false} animate={{ x: `-${activeIndex * 100}%` }}
            transition={{ duration: reducedMotion ? 0 : 0.36, ease: "easeInOut" }}
            style={{ touchAction: "pan-y" }}
            onPanEnd={(_, info) => {
              if (reducedMotion) return;
              if (info.offset.x < -60) showNext();
              if (info.offset.x > 60) showPrevious();
            }}>
          {cards.map((destination, index) => {
            const available = orderedIds.has(destination.id);
            return (
              <motion.article key={destination.id} data-destination-card="" inert={index !== activeIndex}
                aria-hidden={index !== activeIndex}
                className="group w-full min-w-0 shrink-0 overflow-hidden rounded-2xl border border-line bg-bg">
                <div className="relative h-44 overflow-hidden">
                  <DestinationArt category={destination.category} id={destination.id} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg/95 via-bg/55 to-transparent px-4 pb-3 pt-10">
                    <span className="text-xs font-semibold uppercase tracking-wider text-fg/80">
                      {destination.category}
                    </span>
                    <h3 className="mt-1 font-display text-2xl text-fg">{destination.name}</h3>
                  </div>
                  {typeof destination.distanceKm === "number" ? (
                    <span className="absolute right-3 top-3 rounded-full bg-bg px-3 py-1 text-xs font-medium text-fg">
                      {destination.distanceKm.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} km
                    </span>
                  ) : null}
                </div>
                <div className="p-4">
                  <p className="min-h-12 text-sm leading-relaxed text-muted">{destination.description}</p>
                  <div className="mt-3 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {typeof destination.estimatedTravelMinutes === "number" ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="size-3.5" aria-hidden />
                        ~{formatDuration(destination.estimatedTravelMinutes)} de direção
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPinned className="size-3.5" aria-hidden />
                        Brasil
                      </span>
                    )}
                    {destination.requiresOvernight ? <span>· Pernoite recomendado</span> : null}
                  </div>
                  <motion.button tabIndex={0} whileHover={reducedMotion ? undefined : { y: -2 }} whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                    type="button"
                    onClick={() => onSelect(destination)}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-between rounded-xl bg-surface px-3 text-sm font-medium transition group-hover:bg-primary group-hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    aria-label={`Planejar viagem para ${destination.name}`}
                  >
                    Planejar viagem
                    <ArrowUpRight className="size-4" aria-hidden />
                  </motion.button>
                  {!available && origin ? (
                    <p className="mt-2 text-xs text-muted">ETA será calculada ao selecionar e validar a rota.</p>
                  ) : null}
                </div>
              </motion.article>
            );
          })}
          </motion.div>
        </div>
        <p className="mt-4 text-xs text-muted">
          Rotas e tempos são estimativas de planejamento; confirme condições, paradas e horários antes de sair. Mapas © OpenStreetMap contributors.
        </p>
      </div>
    </section>
  );
}

function formatDuration(minutes: number | null) {
  if (minutes === null) return "";
  const hours = Math.floor(minutes / 60);
  const remaining = Math.round(minutes % 60);
  return hours > 0 ? `${hours} h${remaining > 0 ? ` ${remaining} min` : ""}` : `${remaining} min`;
}

function DestinationArt({ category, id }: { category: string; id: string }) {
  const palette: Record<string, [string, string, string]> = {
    "Litoral e história": ["#39565a", "#c58c65", "#e6c9a7"],
    Cultura: ["#4c5547", "#b46d45", "#e8d7bc"],
    Natureza: ["#314c3c", "#68805b", "#c29a58"],
    Ecoturismo: ["#344e3a", "#78936a", "#d1aa69"],
    Praias: ["#37616a", "#83a69a", "#e2c48a"],
    Serra: ["#454c44", "#849078", "#d0a567"],
  };
  const [sky, land, accent] = palette[category] ?? ["#414e4a", "#6c806c", "#c4622d"];
  const isHistoric = id === "ouro-preto" || id === "paraty";
  const isCoast = id === "paraty" || id === "florianopolis" || id === "barreirinhas";
  return (
    <svg className="h-full w-full transition duration-500 group-hover:scale-[1.04]" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Ilustração abstrata de ${category}`}>
      <rect width="640" height="360" fill={sky} />
      <circle cx="500" cy="75" r="34" fill={accent} opacity="0.88" />
      {isCoast ? (
        <>
          <path d="M0 195 C110 168 170 232 275 204 C380 176 470 228 640 180 L640 360 L0 360Z" fill="#557d7b" />
          <path d="M0 255 C155 225 235 279 355 245 C490 205 550 253 640 222 L640 360 L0 360Z" fill={land} />
          <path d="M0 302 C145 276 225 318 350 288 C470 258 565 300 640 275" fill="none" stroke={accent} strokeWidth="5" opacity="0.75" />
        </>
      ) : isHistoric ? (
        <>
          <path d="M0 260 L120 220 L250 252 L400 205 L540 234 L640 188 L640 360 L0 360Z" fill={land} />
          <path d="M210 252 V155 H286 V252 M303 252 V125 H375 V252 M394 252 V175 H450 V252" fill={accent} />
          <path d="M198 155 L248 120 L298 155 M292 125 L339 88 L386 125 M386 175 L422 145 L458 175" fill="none" stroke="#f0dec2" strokeWidth="7" />
          <path d="M0 291 C125 267 190 300 310 278 C430 255 510 280 640 246" fill="none" stroke="#d7b88f" strokeWidth="4" opacity="0.8" />
        </>
      ) : (
        <>
          <path d="M0 286 L115 171 L208 257 L335 117 L465 247 L545 165 L640 254 L640 360 L0 360Z" fill={land} />
          <path d="M335 117 L291 165 L329 153 L349 181 L376 155 L404 175Z" fill="#e7dfc8" opacity="0.9" />
          <path d="M0 310 C125 285 240 320 356 290 C470 260 555 294 640 265 L640 360 L0 360Z" fill="#2d4035" opacity="0.75" />
          <path d="M96 312 L133 215 L171 312 M475 315 L520 221 L565 315" fill="none" stroke={accent} strokeWidth="6" opacity="0.85" />
        </>
      )}
      <path d="M0 335 C140 316 245 344 363 323 C475 304 562 329 640 309" fill="none" stroke="#f0dec2" strokeWidth="2" opacity="0.46" />
    </svg>
  );
}
