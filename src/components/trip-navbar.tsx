import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CalendarClock, CarFront, LocateFixed, Settings2, ChevronDown, Coffee, Heart } from "lucide-react";
import { useState } from "react";
import type { GeoPlace, TripTimingEstimate } from "@/lib/trip-planning";
import type { VehicleProfile } from "@/lib/route-costs";
import { useTheme } from "@/lib/theme-context";

function formatDeparture(value: string | null) {
  if (!value) return "Defina a saída";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Defina a saída";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatArrival(value: Date | null) {
  if (!value) return "Calcule a chegada";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

type RouteAlternative = {
  label: string;
  via?: { lat: number; lon: number; label: string }[];
  distanceKm: number;
  durationMinutes: number;
};

export function TripNavbar({
  origin,
  destination,
  vehicle,
  timing,
  departureAt,
  daylightOnly,
  autoLocation,
  onEdit,
  onDonate,
  routeAlternatives = [],
}: {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  vehicle: VehicleProfile | null;
  timing: TripTimingEstimate | null;
  departureAt: string | null;
  daylightOnly: boolean;
  autoLocation: boolean;
  onEdit: () => void;
  onDonate: () => void;
  routeAlternatives?: RouteAlternative[];
}) {
  const [showAlternatives, setShowAlternatives] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const hasAlternatives = routeAlternatives.length > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 px-3 py-3 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 1, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex items-center justify-between gap-3"
        >
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="shrink-0 font-display text-lg font-semibold leading-tight sm:text-xl"
          >
            Rota Livre
          </motion.p>

          <div className="flex items-center gap-2 sm:gap-4">
            {hasAlternatives && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                whileHover={{ scale: 1.05 }}
                type="button"
                onClick={() => setShowAlternatives(!showAlternatives)}
                className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-xs font-medium text-muted hover:text-fg transition hover:shadow-md"
              >
                <ChevronDown
                  className={`size-3.5 transition-transform ${showAlternatives ? "rotate-180" : ""}`}
                />
                Alternativas
              </motion.button>
            )}

            <AnimatePresence>
              {showAlternatives && hasAlternatives && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: -10 }}
                  animate={{ opacity: 1, height: "auto", y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="absolute left-0 top-full -z-10 w-max max-w-xs -translate-y-2 rounded-xl border border-line bg-surface p-3 shadow-lg backdrop-blur-sm"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">Rotas alternativas</p>
                  <ul className="space-y-1.5">
                    {routeAlternatives.map((alt, idx) => (
                      <motion.li
                        key={idx}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: idx * 0.05 }}
                        className="rounded-lg border border-line bg-bg/50 p-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-fg">{alt.label}</span>
                          <div className="text-xs text-muted">
                            {alt.distanceKm} km • {Math.round(alt.durationMinutes / 60)}h
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Theme Toggle Slider */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
              className="group relative flex h-10 w-[52px] items-center rounded-full border border-line bg-surface/50 transition-all hover:bg-surface px-1"
              aria-label="Alternar tema"
            >
              <div
                className={`absolute left-1 top-1 flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-300 ${
                  theme === "dark" ? "translate-x-[26px]" : "translate-x-0"
                }`}
              >
                <motion.div
                  initial={false}
                  animate={{ scale: theme === "dark" ? 1 : 1 }}
                  className="flex items-center justify-center"
                >
                  {theme === "dark" ? (
                    <svg className="size-5 text-yellow-300" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2a10 10 0 0 0 0 20 8 8 0 0 1 0-20z" />
                    </svg>
                  ) : (
                    <svg className="size-5 text-yellow-400" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 4v2m0 12v2m8-6h-2v2h2m-10 0H4v2h2m12-4a4 4 0 1 0-8 0 4 4 0 0 0 8 0z" />
                    </svg>
                  )}
                </motion.div>
              </div>
            </button>

            <button
              type="button"
              onClick={onDonate}
              className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-ink transition hover:scale-105 hover:shadow-lg"
            >
              <Coffee className="size-4 transition-transform group-hover:scale-110" />
              <span className="hidden sm:inline">Doar</span>
              <Heart className="size-3.5" />
            </button>

            <a
              href="#sobre-o-projeto"
              className="hidden min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 transition hover:text-fg sm:inline-flex"
            >
              Sobre o projeto
            </a>

            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium transition hover:border-primary hover:text-primary sm:px-4"
            >
              <Settings2 className="size-4" aria-hidden />
              <span className="hidden sm:inline">Editar viagem</span>
              <span className="sm:hidden">Editar</span>
            </button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          className="mt-2 flex flex-wrap gap-2 overflow-x-auto pb-0.5 text-xs text-muted"
          aria-label="Resumo da viagem"
        >
          <span className="inline-flex max-w-[17rem] shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5">
            {autoLocation ? <LocateFixed className="size-3.5 shrink-0 text-moss" aria-hidden /> : null}
            <span className="truncate">{origin?.label ?? "Defina origem"}</span>
            <ArrowRight className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{destination?.label ?? "Escolha destino"}</span>
          </span>

          {vehicle ? (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: 0.2 }}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5"
            >
              <CarFront className="size-3.5" aria-hidden />
              {vehicle.name}
            </motion.span>
          ) : null}

          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.25 }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5"
          >
            <CalendarClock className="size-3.5" aria-hidden />
            Saída {formatDeparture(departureAt)}
          </motion.span>

          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.3 }}
            className="shrink-0 rounded-full bg-surface px-3 py-1.5"
          >
            {daylightOnly ? "Somente de dia" : "Dia e noite"}
          </motion.span>

          {timing ? (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: 0.35 }}
              className="shrink-0 rounded-full bg-surface px-3 py-1.5"
            >
              Mínimo {formatArrival(timing.minimumArrivalAt)}
            </motion.span>
          ) : null}
        </motion.div>
      </div>
    </header>
  );
}