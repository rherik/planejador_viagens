import { ArrowRight, CalendarClock, CarFront, LocateFixed, Settings2 } from "lucide-react";
import type { GeoPlace, TripTimingEstimate } from "@/lib/trip-planning";
import type { VehicleProfile } from "@/lib/route-costs";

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

export function TripNavbar({
  origin,
  destination,
  vehicle,
  timing,
  departureAt,
  daylightOnly,
  autoLocation,
  onEdit,
}: {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  vehicle: VehicleProfile | null;
  timing: TripTimingEstimate | null;
  departureAt: string | null;
  daylightOnly: boolean;
  autoLocation: boolean;
  onEdit: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 px-3 py-3 backdrop-blur sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-center justify-between gap-3">
          <p className="shrink-0 font-display text-lg font-semibold leading-tight sm:text-xl">Rota Livre</p>
          <div className="flex items-center gap-2 sm:gap-4">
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
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5 text-xs text-muted" aria-label="Resumo da viagem">
          <span className="inline-flex max-w-[17rem] shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5">
            {autoLocation ? <LocateFixed className="size-3.5 shrink-0 text-moss" aria-hidden /> : null}
            <span className="truncate">{origin?.label ?? "Defina origem"}</span>
            <ArrowRight className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{destination?.label ?? "Escolha destino"}</span>
          </span>
          {vehicle ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5">
              <CarFront className="size-3.5" aria-hidden />{vehicle.name}
            </span>
          ) : null}
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5">
            <CalendarClock className="size-3.5" aria-hidden />Saída {formatDeparture(departureAt)}
          </span>
          <span className="shrink-0 rounded-full bg-surface px-3 py-1.5">
            {daylightOnly ? "Somente de dia" : "Dia e noite"}
          </span>
          {timing ? (
            <span className="shrink-0 rounded-full bg-surface px-3 py-1.5">
              Mínimo {formatArrival(timing.minimumArrivalAt)}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
