import { VehicleNameSuggestions } from "@/components/vehicle-name-suggestions";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { ResearchFeedback } from "@/components/research-feedback";
import { Check, LocateFixed, MapPin, Search, X } from "lucide-react";
import { VEHICLE_PRESETS, type VehiclePresetId } from "@/data/vehicles";
import { findVehicleSpecs } from "@/lib/vehicle-fuel-lookup";
import type { VehicleSpecsLookup } from "@/lib/vehicle-fuel-ai";
import type { GeoPlace, TripPreferences } from "@/lib/trip-planning";
import type { VehicleProfile } from "@/lib/route-costs";
import { vehicleIdentityError, withVehicleIdentity } from "@/lib/vehicle-identity";
import { applyResearchedVehicleSpecs } from "@/lib/vehicle-specs-application";

const fieldClass =
  "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary";
const labelClass = "block text-sm font-medium text-fg";

function localDateTimeAfterOneHour() {
  const date = new Date(Date.now() + 60 * 60_000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function TripSetupDialog({
  open,
  initial,
  initialWaypoints = [],
  deviceLocation,
  locationMessage,
  onRequestDeviceLocation,
  onSearchPlaces,
  onSubmit,
  onBusyChange,
  onOpenChange,
}: {
  open: boolean;
  initial: TripPreferences | null;
  initialWaypoints?: GeoPlace[];
  deviceLocation: GeoPlace | null;
  locationMessage: string | null;
  onRequestDeviceLocation: () => Promise<GeoPlace | null>;
  onSearchPlaces: (query: string) => Promise<GeoPlace[]>;
  onSubmit: (preferences: TripPreferences, waypoints: GeoPlace[]) => void;
  onBusyChange?: (busy: boolean) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [originMode, setOriginMode] = useState<"device" | "manual">(initial?.originMode ?? "manual");
  const [origin, setOrigin] = useState<GeoPlace | null>(initial?.origin ?? null);
  const [destination, setDestination] = useState<GeoPlace | null>(initial?.destination ?? null);
  const [originQuery, setOriginQuery] = useState(initial?.origin?.label ?? "");
  const [destinationQuery, setDestinationQuery] = useState(initial?.destination?.label ?? "");
  const [searchTarget, setSearchTarget] = useState<"origin" | "destination" | "waypoint" | null>(null);
  const [waypointQuery, setWaypointQuery] = useState("");
  const [waypoints, setWaypoints] = useState<GeoPlace[]>(initialWaypoints);
  const [searchResults, setSearchResults] = useState<GeoPlace[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [vehicleClass, setVehicleClass] = useState<"car" | "motorcycle">(
    initial?.vehicle.vehicleClass ?? "motorcycle",
  );
  const [vehicle, setVehicle] = useState<VehicleProfile>(
    initial?.vehicle ?? VEHICLE_PRESETS["himalayan-411"],
  );
  const [vehicleYear, setVehicleYear] = useState(initial?.vehicle.vehicleYear ?? 2022);
  const [manufactureYearText, setManufactureYearText] = useState(initial?.vehicle.manufactureYear?.toString() ?? "");
  const [vehicleLookupLoading, setVehicleLookupLoading] = useState(false);
  const [vehicleLookupError, setVehicleLookupError] = useState<string | null>(null);
  const [vehicleLookupSource, setVehicleLookupSource] = useState<VehicleSpecsLookup | null>(null);
  const [departureAt, setDepartureAt] = useState(initial?.departureAt ?? localDateTimeAfterOneHour());
  const [daylightOnly, setDaylightOnly] = useState(initial?.daylightOnly ?? true);
  const [extraMinutes, setExtraMinutes] = useState(initial?.extraMinutes ?? 0);
  const [autoUpdateLocation, setAutoUpdateLocation] = useState(
    initial?.autoUpdateLocation ?? true,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  useEffect(() => { onBusyChange?.(open && (searching || vehicleLookupLoading || locationLoading)); }, [onBusyChange, open, searching, vehicleLookupLoading, locationLoading]);
  useEffect(() => {
    const justOpened = open && !wasOpen.current;
    wasOpen.current = open;
    if (!justOpened) return;
    setOriginMode(initial?.originMode ?? "manual");
    setOrigin(initial?.originMode === "device" ? deviceLocation : initial?.origin ?? null);
    setDestination(initial?.destination ?? null);
    setOriginQuery((initial?.originMode === "device" ? deviceLocation?.label : initial?.origin?.label) ?? "");
    setDestinationQuery(initial?.destination?.label ?? "");
    setVehicle(initial?.vehicle ?? VEHICLE_PRESETS["himalayan-411"]);
    setVehicleClass(initial?.vehicle.vehicleClass ?? "motorcycle");
    setVehicleYear(initial?.vehicle.vehicleYear ?? 2022);
    setManufactureYearText(initial?.vehicle.manufactureYear?.toString() ?? "");
    setWaypoints(initialWaypoints);
    setWaypointQuery("");
    setDepartureAt(initial?.departureAt ?? localDateTimeAfterOneHour());
    setDaylightOnly(initial?.daylightOnly ?? true);
    setExtraMinutes(initial?.extraMinutes ?? 0);
    setAutoUpdateLocation(initial?.autoUpdateLocation ?? true);
    setFormError(null);
    setSearchResults([]);
    setSearchError(null);
  }, [open, initial, deviceLocation, initialWaypoints]);

  useEffect(() => {
    if (originMode !== "device" || !deviceLocation) return;
    setOrigin(deviceLocation);
    setOriginQuery(deviceLocation.label);
  }, [originMode, deviceLocation]);

  const chooseVehicle = (preset: VehiclePresetId) => {
    const nextVehicle = VEHICLE_PRESETS[preset];
    if (vehicleClass === nextVehicle.vehicleClass) return;
    setVehicle(nextVehicle);
    setVehicleClass(nextVehicle.vehicleClass);
    setVehicleYear(nextVehicle.vehicleYear ?? 2022);
    setManufactureYearText(nextVehicle.manufactureYear?.toString() ?? "");
    setVehicleLookupError(null);
    setVehicleLookupSource(null);
  };

  const vehicleRequestId = useRef(0);
  useEffect(() => {
    const requests = vehicleRequestId;
    ++requests.current;
    setVehicleLookupLoading(false);
    setVehicleLookupError(null);
    setVehicleLookupSource(null);
    return () => { ++requests.current; };
  }, [open, vehicle.name, vehicleYear, vehicleClass, vehicle.fuelType]);

  const validYear = Number.isFinite(vehicleYear) && Number.isInteger(vehicleYear) && vehicleYear >= 1950 && vehicleYear <= 2035;
  const manufactureYear = manufactureYearText.trim() === "" ? undefined : Number(manufactureYearText);
  const identityError = vehicleIdentityError(vehicle.name, vehicleYear, manufactureYear);
  const updateIdentity = (name: string, year: number) => {
    setVehicle((current) => withVehicleIdentity({ ...current, vehicleYear }, { name, vehicleYear: year }));
    setVehicleYear(year);
    setVehicleLookupSource(null);
  };
  const lookupSpecs = async () => {
    if (!open || identityError || vehicleLookupLoading) return;
    const requestId = ++vehicleRequestId.current;
    setVehicleLookupLoading(true);
    setVehicleLookupError(null);
    setVehicleLookupSource(null);
    try {
      const result = await findVehicleSpecs({
        data: { vehicleName: vehicle.name, year: vehicleYear, vehicleClass, fuelType: vehicle.fuelType },
      });
      if (requestId !== vehicleRequestId.current) return;
      if (!result.ok) throw new Error(result.message);
      const specs = result.specs;
      if (specs.fuelType !== vehicle.fuelType || specs.year !== vehicleYear) {
        throw new Error("A fonte não corresponde ao ano e combustível escolhidos. Mantivemos seus dados manuais.");
      }
      const updated = applyResearchedVehicleSpecs({ ...vehicle, vehicleYear }, specs);
      setVehicle(updated);
      setVehicleLookupSource(specs);
    } catch (error) {
      if (requestId === vehicleRequestId.current) setVehicleLookupError(error instanceof Error ? error.message : "Não encontramos especificações oficiais para esse veículo.");
    } finally {
      if (requestId === vehicleRequestId.current) setVehicleLookupLoading(false);
    }
  };

  const search = async (target: "origin" | "destination" | "waypoint") => {
    const query = target === "origin" ? originQuery : target === "destination" ? destinationQuery : waypointQuery;
    setSearching(true);
    setSearchTarget(target);
    setSearchError(null);
    setSearchResults([]);
    try {
      const results = await onSearchPlaces(query);
      setSearchResults(results);
      if (results.length === 0) setSearchError("Não encontramos essa localidade. Tente cidade e estado.");
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "A busca está indisponível agora.");
    } finally {
      setSearching(false);
    }
  };

  const selectSearchResult = (place: GeoPlace) => {
    if (searchTarget === "origin") {
      setOrigin(place);
      setOriginQuery(place.label);
      setOriginMode("manual");
      setAutoUpdateLocation(false);
    } else if (searchTarget === "destination") {
      setDestination(place);
      setDestinationQuery(place.label);
    } else if (searchTarget === "waypoint") {
      setWaypoints((current) => current.length >= 8 || current.some((item) => item.lat === place.lat && item.lon === place.lon) ? current : [...current, place]);
      setWaypointQuery("");
    }
    setSearchTarget(null);
    setSearchResults([]);
    setSearchError(null);
  };

  const useDeviceLocation = async () => {
    setFormError(null);
    setLocationLoading(true);
    try {
      const place = await onRequestDeviceLocation();
      if (!place) return;
      setOrigin(place);
      setOriginQuery(place.label);
      setOriginMode("device");
      setAutoUpdateLocation(true);
    } catch {
      setFormError("Não foi possível acessar a localização. Pesquise a origem manualmente.");
    } finally {
      setLocationLoading(false);
    }
  };

  const save = () => {
    setFormError(null);
    if (!origin || !destination) {
      setFormError("Escolha uma origem e um destino antes de salvar.");
      return;
    }
    if (origin.lat === destination.lat && origin.lon === destination.lon) {
      setFormError("A origem e o destino precisam ser diferentes.");
      return;
    }
    if (!departureAt || !Number.isFinite(Date.parse(departureAt))) {
      setFormError("Informe data e horário de saída válidos.");
      return;
    }
    if (identityError) {
      setFormError(identityError);
      return;
    }
    if (
      !Number.isFinite(vehicle.consumptionKmPerL) ||
      vehicle.consumptionKmPerL <= 0 ||
      !Number.isFinite(vehicle.tankLiters) ||
      vehicle.tankLiters <= 0 ||
      !Number.isFinite(vehicle.fuelPricePerL) ||
      vehicle.fuelPricePerL <= 0
    ) {
      setFormError("Confira consumo, tanque e preço por litro.");
      return;
    }
    onSubmit({
      version: 1,
      originMode,
      origin,
      destination,
      vehicle: { ...vehicle, vehicleYear, manufactureYear, vehicleClass },
      departureAt,
      daylightOnly,
      extraMinutes,
      autoUpdateLocation: originMode === "device" && autoUpdateLocation,
    }, waypoints);
  };

  return (
    <MotionConfig reducedMotion="user">
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal forceMount>
        <AnimatePresence>
          {open ? <motion.div key="setup-presence" initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.18 }}>
        <Dialog.Overlay forceMount asChild><motion.div initial={{ opacity: 1 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[1000] bg-black/75" /></Dialog.Overlay>
        <Dialog.Content forceMount asChild
          onOpenAutoFocus={() => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
          onCloseAutoFocus={(event) => { event.preventDefault(); if (returnFocus.current?.isConnected) returnFocus.current.focus(); }}>
        <motion.div initial={{ scale: reducedMotion ? 1 : 0.985 }} animate={{ scale: 1 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} layoutScroll className="fixed left-1/2 top-1/2 z-[1001] max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border-2 border-line bg-surface p-4 shadow-2xl sm:w-[calc(100%-2rem)] sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Prepare sua viagem
              </p>
              <Dialog.Title className="mt-1 font-display text-3xl sm:text-4xl">
                Para onde vamos?
              </Dialog.Title>
              <Dialog.Description className="mt-2 max-w-xl text-sm text-muted">
                Escolha percurso, veículo e ritmo. Você poderá mudar tudo pela barra superior.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line text-muted hover:text-fg"
                aria-label="Fechar configurações"
                title="Fechar e explorar a plataforma"
              >
                <X className="size-4" aria-hidden />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <section className="space-y-4" aria-label="Percurso">
              <h3 className="font-medium">Percurso</h3>
              <div className="rounded-xl border border-line bg-bg p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Origem</p>
                <p className="mt-1 break-words text-sm text-fg">{origin?.label ?? "Ainda não escolhida"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={useDeviceLocation}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm ${originMode === "device" ? "bg-moss text-moss-ink" : "border border-line text-fg"}`}
                  >
                    <LocateFixed className="size-4" aria-hidden />
                    Usar minha localização
                  </button>
                </div>
                {locationMessage ? <p className="mt-2 text-xs text-caution" role="status">{locationMessage}</p> : null}
                {deviceLocation && originMode === "device" ? (
                  <p className="mt-2 text-xs text-muted">Localização atualizada pelo navegador.</p>
                ) : null}
                <SearchField
                  label="Ou pesquise a origem"
                  value={originQuery}
                  onChange={(value) => {
                    setOriginQuery(value);
                    setOrigin(null);
                    setOriginMode("manual");
                    setAutoUpdateLocation(false);
                  }}
                  onSearch={() => search("origin")}
                  loading={searching && searchTarget === "origin"}
                />
              </div>

              <div className="rounded-xl border border-line bg-bg p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Destino</p>
                <p className="mt-1 break-words text-sm text-fg">{destination?.label ?? "Ainda não escolhido"}</p>
                <SearchField
                  label="Pesquise uma cidade ou local"
                  value={destinationQuery}
                  onChange={(value) => {
                    setDestinationQuery(value);
                    setDestination(null);
                  }}
                  onSearch={() => search("destination")}
                  loading={searching && searchTarget === "destination"}
                />
              </div>

              <div className="rounded-xl border border-line bg-bg p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Paradas personalizadas (até 8)</p>
                <p className="mt-1 text-xs text-muted">Escolha localidades antes de calcular. Elas também podem ser adicionadas ou removidas depois, na seção Paradas no percurso.</p>
                <SearchField label="Busque uma parada no percurso" value={waypointQuery} onChange={setWaypointQuery} onSearch={() => void search("waypoint")} loading={searching && searchTarget === "waypoint"} />
                {waypoints.length ? <ol className="mt-3 space-y-2">{waypoints.map((place, index) => <li key={`${place.lat}-${place.lon}`} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 break-words">{index + 1}. {place.label}</span><button type="button" className="min-h-11 shrink-0 rounded-full border border-line px-3 text-xs" aria-label={`Remover parada ${place.label}`} onClick={() => setWaypoints((current) => current.filter((_, position) => position !== index))}>Remover</button></li>)}</ol> : null}
                {waypoints.length >= 8 ? <p className="text-xs text-caution">Limite de oito paradas. Remova uma antes de adicionar outra.</p> : null}
              </div>
              {searchError ? <p className="text-sm text-caution" role="alert">{searchError}</p> : null}
              {searchResults.length ? (
                <ul className="space-y-2" aria-label="Resultados da busca">
                  {searchResults.map((place, index) => (
                    <li key={`${place.lat}-${place.lon}-${index}`}>
                      <button
                        type="button"
                        onClick={() => selectSearchResult(place)}
                        className="flex min-h-11 w-full items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-left text-sm hover:border-primary"
                      >
                        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {place.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>

            <section className="space-y-4" aria-label="Veículo e preferências">
              <h3 className="font-medium">Veículo</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={vehicleClass === "motorcycle"}
                  onClick={() => chooseVehicle("himalayan-411")}
                  className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${vehicleClass === "motorcycle" ? "border-primary bg-bg" : "border-line"}`}
                >
                  Motocicleta
                </button>
                <button
                  type="button"
                  aria-pressed={vehicleClass === "car"}
                  onClick={() => chooseVehicle("civic-simulation")}
                  className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${vehicleClass === "car" ? "border-primary bg-bg" : "border-line"}`}
                >
                  Carro
                </button>
              </div>
              <label className={labelClass}>
                Marca, modelo e versão
                <input className={fieldClass} value={vehicle.name} maxLength={80} placeholder="Ex.: Yamaha NMAX 160 ABS" onChange={(event) => updateIdentity(event.currentTarget.value, vehicleYear)} />
                <span className="mt-1 block text-xs text-muted">Informe o nome comercial completo, sem ano. A versão/motor ajuda a identificar tanque e consumo corretos.</span>
              </label>
              <VehicleNameSuggestions value={vehicle.name} vehicleClass={vehicleClass} onSelect={name => updateIdentity(name, vehicleYear)} />
              <div className="grid grid-cols-2 gap-3">
                <label className={labelClass}>
                  Ano do modelo
                  <input className={fieldClass} type="number" min="1950" max="2035" step="1" placeholder="Ex.: 2026" value={Number.isFinite(vehicleYear) ? vehicleYear : ""} aria-invalid={!validYear} onChange={(event) => updateIdentity(vehicle.name, event.currentTarget.valueAsNumber)} />
                </label>
                <label className={labelClass}>
                  Ano de fabricação (opcional)
                  <input className={fieldClass} type="number" min="1950" max="2035" step="1" placeholder="Ex.: 2025" value={manufactureYearText} onChange={(event) => setManufactureYearText(event.currentTarget.value)} />
                </label>
              </div>
              <p className="text-xs text-muted">Confira modelo, versão, ano e combustível antes de confirmar. A pesquisa preenche os campos encontrados; limite de 2 consultas por hora e 5 em 24 horas.</p>
              {identityError ? <p className="text-sm text-caution" role="alert">{identityError}</p> : null}
              <button type="button" onClick={() => void lookupSpecs()} disabled={vehicleLookupLoading || !!identityError} className="min-h-11 rounded-full border border-primary px-4 text-sm text-primary disabled:opacity-50">
                {vehicleLookupLoading ? "Pesquisando especificações…" : vehicleLookupError ? "Tentar novamente — preencher dados" : "Confirmar veículo e preencher dados"}
              </button>
              <ResearchFeedback state={vehicleLookupLoading ? "loading" : vehicleLookupError ? "error" : vehicleLookupSource ? "success" : null}>
                {vehicleLookupLoading ? <p>Conferindo fabricante e fontes oficiais para o ano e combustível escolhidos…</p> : null}
              {vehicleLookupSource ? (
                <div className="space-y-2">
                  <p>Dados encontrados: {vehicleLookupSource.note} <a className="underline" href={vehicleLookupSource.sourceUrl} target="_blank" rel="noreferrer">Fonte: {vehicleLookupSource.sourceName}</a></p>
                  {vehicleLookupSource.tankLiters === null ? <p className="text-caution">Tanque oficial não encontrado; mantivemos o valor manual.</p> : vehicleLookupSource.tankSourceUrl ? <a className="block underline" href={vehicleLookupSource.tankSourceUrl} target="_blank" rel="noreferrer">Fonte do tanque</a> : null}
                  {vehicleLookupSource.consumptionKmPerL === null ? <p className="text-caution">Consumo oficial não encontrado; mantivemos o valor manual. Nenhum consumo foi estimado como oficial.</p> : vehicleLookupSource.consumptionSourceUrl ? <a className="block underline" href={vehicleLookupSource.consumptionSourceUrl} target="_blank" rel="noreferrer">Fonte do consumo</a> : null}
                  {vehicleLookupSource.reserveSourceUrl ? <a className="block underline" href={vehicleLookupSource.reserveSourceUrl} target="_blank" rel="noreferrer">Fonte da reserva</a> : <p className="text-caution">Reserva não verificada para este modelo/ano. Informe o combustível utilizável antes da reserva manualmente.</p>}
                </div>
              ) : null}
              {vehicleLookupError ? <p>{vehicleLookupError}</p> : null}
              </ResearchFeedback>
              <label className={labelClass}>
                Combustível
                <select
                  className={fieldClass}
                  value={vehicle.fuelType}
                  onChange={(event) => {
                    const fuelType = event.currentTarget.value as VehicleProfile["fuelType"];
                    setVehicle((current) => ({
                      ...current,
                      fuelType,
                      consumptionKmPerL: Number.NaN,
                      tankLiters: Number.NaN,
                      usableLiters: Number.NaN,
                      fuelPricePerL: Number.NaN,
                    }));
                  }}
                >
                  <option value="gasoline">Gasolina</option>
                  <option value="ethanol">Etanol</option>
                  <option value="diesel">Diesel</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelClass}>
                  Consumo (km/L) <span className="text-red-500">*</span>
                  <input className={fieldClass} type="number" min="0.1" max="100" step="0.1" value={Number.isFinite(vehicle.consumptionKmPerL) ? vehicle.consumptionKmPerL : ""} onChange={(event) => { ++vehicleRequestId.current; setVehicleLookupLoading(false); setVehicleLookupSource(null); setVehicle({...vehicle, consumptionKmPerL: Number(event.currentTarget.value) }); }} />
                </label>
                <label className={labelClass}>
                  Preço manual/L (R$) <span className="text-red-500">*</span>
                  <input className={fieldClass} type="number" min="0.01" max="1000" step="0.01" value={Number.isFinite(vehicle.fuelPricePerL) ? vehicle.fuelPricePerL : ""} onChange={(event) => { ++vehicleRequestId.current; setVehicleLookupLoading(false); setVehicleLookupSource(null); setVehicle({...vehicle, fuelPricePerL: event.currentTarget.value === "" ? Number.NaN : Number(event.currentTarget.value) }); }} />
                </label>
                <label className={labelClass}>
                  Tanque (L) <span className="text-red-500">*</span>
                  <input className={fieldClass} type="number" min="1" max="500" step="0.1" value={Number.isFinite(vehicle.tankLiters) ? vehicle.tankLiters : ""} onChange={(event) => { ++vehicleRequestId.current; setVehicleLookupLoading(false); setVehicleLookupSource(null); setVehicle({...vehicle, tankLiters: event.currentTarget.valueAsNumber, usableLiters: Number.NaN }); }} />
                </label>
                <label className={labelClass}>
                  Combustível utilizável (L) <span className="text-muted">(opcional)</span>
                  <input className={fieldClass} type="number" min="0.1" max={Number.isFinite(vehicle.tankLiters) ? vehicle.tankLiters : undefined} step="0.1" value={Number.isFinite(vehicle.usableLiters) ? vehicle.usableLiters : ""} onChange={(event) => { ++vehicleRequestId.current; setVehicleLookupLoading(false); setVehicleLookupSource(null); setVehicle({...vehicle, usableLiters: Number(event.currentTarget.value) }); }} />
                </label>
              </div>
              <p className="text-xs text-muted">
                Valores iniciais são referências editáveis; confira as fontes retornadas. Após calcular a rota, você pode solicitar uma pesquisa de preços. Se a pesquisa falhar, mantemos o preço manual.
              </p>

              <h3 className="pt-2 font-medium">Seu ritmo</h3>
              <label className={labelClass}>
                Data e horário de saída
                <input className={fieldClass} type="datetime-local" value={departureAt} onChange={(event) => setDepartureAt(event.currentTarget.value)} />
              </label>
              <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-bg px-3 text-sm">
                <input type="checkbox" className="size-5 accent-primary" checked={daylightOnly} onChange={(event) => setDaylightOnly(event.currentTarget.checked)} />
                Viajar somente durante o dia (janela estimada 06:00–18:00)
              </label>
              <label className={labelClass}>
                Margem além da chegada mínima
                <select className={fieldClass} value={extraMinutes} onChange={(event) => setExtraMinutes(Number(event.currentTarget.value))}>
                  <option value={0}>Sem margem adicional</option>
                  <option value={60}>+ 1 hora</option>
                  <option value={120}>+ 2 horas</option>
                  <option value={240}>+ 4 horas</option>
                  <option value={480}>+ 8 horas</option>
                  <option value={720}>+ 12 horas</option>
                </select>
              </label>
              {originMode === "device" ? (
                <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-bg px-3 text-sm">
                  <input type="checkbox" className="size-5 accent-primary" checked={autoUpdateLocation} onChange={(event) => setAutoUpdateLocation(event.currentTarget.checked)} />
                  Atualizar localização automaticamente enquanto uso o app
                </label>
              ) : null}
            </section>
          </div>

          <p className="mt-5 rounded-xl border border-line bg-bg p-3 text-xs leading-relaxed text-muted">
            A localização do dispositivo exige permissão do navegador. As coordenadas são usadas para calcular rotas e sugestões; não salvamos o histórico de GPS. Ao pesquisar cidades, usamos OpenStreetMap. A estimativa não substitui navegação ao vivo.
          </p>
          {formError ? <p className="mt-3 text-sm text-caution" role="alert">{formError}</p> : null}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            {initial ? (
              <Dialog.Close asChild>
                <button type="button" className="min-h-11 rounded-full border border-line px-5 text-sm">Cancelar</button>
              </Dialog.Close>
            ) : null}
            <motion.button whileTap={reducedMotion ? undefined : { scale: 0.98 }} type="button" onClick={save} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-ink">
              <Check className="size-4" aria-hidden />
              Calcular minha viagem
            </motion.button>
          </div>
          <Dialog.Close className="sr-only">Fechar</Dialog.Close>
        </motion.div>
        </Dialog.Content>
          </motion.div> : null}
        </AnimatePresence>
      </Dialog.Portal>
    </Dialog.Root>
    </MotionConfig>
  );
}

function SearchField({
  label,
  value,
  onChange,
  onSearch,
  loading,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  loading: boolean;
}) {
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
    >
      <label className={`${labelClass} text-xs`}>
        {label}
        <div className="mt-1 flex gap-2">
          <input className={fieldClass.replace("mt-1", "mt-0")} value={value} maxLength={200} onChange={(event) => onChange(event.currentTarget.value)} placeholder="Ex.: Belo Horizonte, MG" />
          <button type="submit" disabled={loading || value.trim().length < 2} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-surface text-fg disabled:opacity-50" aria-label="Buscar localidade">
            <Search className="size-4" aria-hidden />
          </button>
        </div>
      </label>
    </form>
  );
}
