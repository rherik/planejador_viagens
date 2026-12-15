import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, LocateFixed, MapPin, Search, X } from "lucide-react";
import { VEHICLE_PRESETS, type VehiclePresetId } from "@/data/vehicles";
import type { GeoPlace, TripPreferences } from "@/lib/trip-planning";
import type { VehicleProfile } from "@/lib/route-costs";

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
  deviceLocation,
  locationMessage,
  onRequestDeviceLocation,
  onSearchPlaces,
  onSubmit,
  onOpenChange,
}: {
  open: boolean;
  initial: TripPreferences | null;
  deviceLocation: GeoPlace | null;
  locationMessage: string | null;
  onRequestDeviceLocation: () => Promise<GeoPlace | null>;
  onSearchPlaces: (query: string) => Promise<GeoPlace[]>;
  onSubmit: (preferences: TripPreferences) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [originMode, setOriginMode] = useState<"device" | "manual">(initial?.originMode ?? "manual");
  const [origin, setOrigin] = useState<GeoPlace | null>(initial?.origin ?? null);
  const [destination, setDestination] = useState<GeoPlace | null>(initial?.destination ?? null);
  const [originQuery, setOriginQuery] = useState(initial?.origin?.label ?? "");
  const [destinationQuery, setDestinationQuery] = useState(initial?.destination?.label ?? "");
  const [searchTarget, setSearchTarget] = useState<"origin" | "destination" | null>(null);
  const [searchResults, setSearchResults] = useState<GeoPlace[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [vehicleClass, setVehicleClass] = useState<"car" | "motorcycle">(
    initial?.vehicle.vehicleClass ?? "motorcycle",
  );
  const [vehicle, setVehicle] = useState<VehicleProfile>(
    initial?.vehicle ?? VEHICLE_PRESETS["himalayan-411"],
  );
  const [departureAt, setDepartureAt] = useState(initial?.departureAt ?? localDateTimeAfterOneHour());
  const [daylightOnly, setDaylightOnly] = useState(initial?.daylightOnly ?? true);
  const [extraMinutes, setExtraMinutes] = useState(initial?.extraMinutes ?? 0);
  const [autoUpdateLocation, setAutoUpdateLocation] = useState(
    initial?.autoUpdateLocation ?? true,
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (originMode !== "device" || !deviceLocation) return;
    setOrigin(deviceLocation);
    setOriginQuery("Minha localização atual");
  }, [originMode, deviceLocation]);

  const chooseVehicle = (preset: VehiclePresetId) => {
    const nextVehicle = VEHICLE_PRESETS[preset];
    setVehicle(nextVehicle);
    setVehicleClass(nextVehicle.vehicleClass);
  };

  const search = async (target: "origin" | "destination") => {
    const query = target === "origin" ? originQuery : destinationQuery;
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
    }
    setSearchTarget(null);
    setSearchResults([]);
    setSearchError(null);
  };

  const useDeviceLocation = async () => {
    setFormError(null);
    const place = await onRequestDeviceLocation();
    if (!place) return;
    setOrigin(place);
    setOriginQuery("Minha localização atual");
    setOriginMode("device");
    setAutoUpdateLocation(true);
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
    if (
      !Number.isFinite(vehicle.consumptionKmPerL) ||
      vehicle.consumptionKmPerL <= 0 ||
      !Number.isFinite(vehicle.tankLiters) ||
      vehicle.tankLiters <= 0 ||
      !Number.isFinite(vehicle.usableLiters) ||
      vehicle.usableLiters <= 0 ||
      vehicle.usableLiters > vehicle.tankLiters ||
      !Number.isFinite(vehicle.fuelPricePerL) ||
      vehicle.fuelPricePerL <= 0
    ) {
      setFormError("Confira consumo, tanque, combustível utilizável e preço por litro.");
      return;
    }
    onSubmit({
      version: 1,
      originMode,
      origin,
      destination,
      vehicle: { ...vehicle, vehicleClass },
      departureAt,
      daylightOnly,
      extraMinutes,
      autoUpdateLocation: originMode === "device" && autoUpdateLocation,
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-2xl sm:w-[calc(100%-2rem)] sm:p-7">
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
                Nome do veículo
                <input className={fieldClass} value={vehicle.name} maxLength={80} onChange={(event) => setVehicle({ ...vehicle, name: event.currentTarget.value })} />
              </label>
              <label className={labelClass}>
                Combustível
                <select
                  className={fieldClass}
                  value={vehicle.fuelType}
                  onChange={(event) =>
                    setVehicle({
                      ...vehicle,
                      fuelType: event.currentTarget.value as VehicleProfile["fuelType"],
                    })
                  }
                >
                  <option value="gasoline">Gasolina</option>
                  <option value="ethanol">Etanol</option>
                  <option value="diesel">Diesel</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelClass}>
                  Consumo (km/L)
                  <input className={fieldClass} type="number" min="0.1" max="100" step="0.1" value={vehicle.consumptionKmPerL} onChange={(event) => setVehicle({ ...vehicle, consumptionKmPerL: Number(event.currentTarget.value) })} />
                </label>
                <label className={labelClass}>
                  Preço do combustível/L (R$)
                  <input className={fieldClass} type="number" min="0.01" max="1000" step="0.01" value={vehicle.fuelPricePerL} onChange={(event) => setVehicle({ ...vehicle, fuelPricePerL: Number(event.currentTarget.value) })} />
                </label>
                <label className={labelClass}>
                  Tanque (L)
                  <input className={fieldClass} type="number" min="1" max="500" step="0.1" value={vehicle.tankLiters} onChange={(event) => setVehicle({ ...vehicle, tankLiters: Number(event.currentTarget.value) })} />
                </label>
                <label className={labelClass}>
                  Combustível utilizável (L)
                  <input className={fieldClass} type="number" min="0.1" max={vehicle.tankLiters} step="0.1" value={vehicle.usableLiters} onChange={(event) => setVehicle({ ...vehicle, usableLiters: Number(event.currentTarget.value) })} />
                </label>
              </div>
              <p className="text-xs text-muted">
                Consumo e capacidade são editáveis. Valores do Honda Civic são apenas simulação.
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
            <button type="button" onClick={save} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-ink">
              <Check className="size-4" aria-hidden />
              Calcular minha viagem
            </button>
          </div>
          <Dialog.Close className="sr-only">Fechar</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
