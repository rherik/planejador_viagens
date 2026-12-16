import { Download, Sparkles, TriangleAlert } from "lucide-react";
import type { Stop } from "@/data/route";
import type { VehiclePresetId } from "@/data/vehicles";
import type { AIProvider, ItineraryAIOutput } from "@/lib/itinerary-ai-core";
import type { VehicleProfile } from "@/lib/route-costs";
import { vehicleIdentityError } from "@/lib/vehicle-identity";

type Props = {
  routeLabel: string;
  availableStops: Stop[];
  requiredStopIds: string[];
  mandatoryStopIds: string[];
  excludedStopIds: string[];
  onToggleMandatoryStop: (id: string, checked: boolean) => void;
  onToggleExcludedStop: (id: string, checked: boolean) => void;
  preferredOvernightStopId: string | null;
  onOvernightChange: (id: string | null) => void;
  vehiclePresetId: VehiclePresetId;
  vehicle: VehicleProfile;
  onVehiclePresetChange: (id: VehiclePresetId) => void;
  onVehicleChange: (vehicle: VehicleProfile) => void;
  onEditVehicleDetails: () => void;
  lodgingCostsText: string;
  onLodgingCostsChange: (value: string) => void;
  packingText: string;
  onPackingTextChange: (value: string) => void;
  preferences: string;
  onPreferencesChange: (value: string) => void;
  isGenerating: boolean;
  aiResult: ItineraryAIOutput | null;
  aiProvider: AIProvider | null;
  aiError: string | null;
  canDownloadPdf: boolean;
  canRecalculate: boolean;
  onRecalculate: () => void;
  onDownloadPdf: () => void;
};

const fieldClass =
  "min-h-11 w-full rounded-lg border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary";
const labelClass = "block text-sm font-medium";

export function ItineraryCustomizer({
  routeLabel,
  availableStops,
  requiredStopIds,
  mandatoryStopIds,
  excludedStopIds,
  onToggleMandatoryStop,
  onToggleExcludedStop,
  preferredOvernightStopId,
  onOvernightChange,
  vehiclePresetId,
  vehicle,
  onVehiclePresetChange,
  onVehicleChange,
  onEditVehicleDetails,
  lodgingCostsText,
  onLodgingCostsChange,
  packingText,
  onPackingTextChange,
  preferences,
  onPreferencesChange,
  isGenerating,
  aiResult,
  aiProvider,
  aiError,
  canDownloadPdf,
  canRecalculate,
  onRecalculate,
  onDownloadPdf,
}: Props) {
  const overnightOptions = availableStops.filter((stop) => stop.kinds.includes("sleep"));
  const isSimulationVehicle = vehiclePresetId === "civic-simulation";
  const identityError = vehicleIdentityError(vehicle.name, vehicle.vehicleYear ?? Number.NaN, vehicle.manufactureYear);

  const updateNumber = (key: keyof VehicleProfile, raw: string) => {
    const value = raw === "" ? Number.NaN : Number(raw);
    onVehicleChange({ ...vehicle, [key]: value });
  };

  return (
    <section id="customize-route" className="border-t border-line bg-surface px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          Personalize o percurso
        </p>
        <h2 className="mt-1 font-display text-3xl">Recalcule com suas escolhas</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Rota ativa: {routeLabel}. A IA organiza as paradas permitidas e as sugestões de itens; os cálculos de combustível e pedágio permanecem no aplicativo.
        </p>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <fieldset className="rounded-2xl border border-line bg-bg p-4 sm:p-5">
            <legend className="px-2 font-medium">Veículo e combustível</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={vehiclePresetId === "himalayan-411"}
                onClick={() => onVehiclePresetChange("himalayan-411")}
                className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${vehiclePresetId === "himalayan-411" ? "border-primary bg-surface text-fg" : "border-line bg-bg text-muted"}`}
              >
                Himalayan 411 · motocicleta
              </button>
              <button
                type="button"
                aria-pressed={vehiclePresetId === "civic-simulation"}
                onClick={() => onVehiclePresetChange("civic-simulation")}
                className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${vehiclePresetId === "civic-simulation" ? "border-primary bg-surface text-fg" : "border-line bg-bg text-muted"}`}
              >
                Carro · Honda Civic (simulação)
              </button>
            </div>

            <label className={`${labelClass} mt-4`}>
              Marca, modelo e versão
              <input
                className={`${fieldClass} mt-1`}
                maxLength={80}
                placeholder="Ex.: Yamaha NMAX 160 ABS (sem ano)"
                value={vehicle.name}
                onChange={(event) => onVehicleChange({ ...vehicle, name: event.currentTarget.value })}
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className={labelClass}>Ano do modelo
                <input className={`${fieldClass} mt-1`} type="number" min="1950" max="2035" step="1" placeholder="Ex.: 2026" value={Number.isFinite(vehicle.vehicleYear) ? vehicle.vehicleYear : ""} onChange={(event) => updateNumber("vehicleYear", event.currentTarget.value)} />
              </label>
              <label className={labelClass}>Ano de fabricação (opcional)
                <input className={`${fieldClass} mt-1`} type="number" min="1950" max="2035" step="1" placeholder="Ex.: 2025" value={Number.isFinite(vehicle.manufactureYear) ? vehicle.manufactureYear : ""} onChange={(event) => onVehicleChange({ ...vehicle, manufactureYear: event.currentTarget.value === "" ? undefined : Number(event.currentTarget.value) })} />
              </label>
            </div>
            <p className="mt-2 text-xs text-muted">Ano do modelo é usado na busca oficial. Ao trocar nome, classe ou ano, consumo e tanque antigos são limpos para evitar previsões de outro veículo.</p>
            {identityError ? <p className="mt-2 text-sm text-caution" role="alert">{identityError}</p> : null}
            <button type="button" onClick={onEditVehicleDetails} className="mt-2 min-h-11 rounded-full border border-primary px-4 text-xs text-primary">Conferir dados oficiais do veículo</button>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className={labelClass}>
                Combustível
                <select
                  className={`${fieldClass} mt-1`}
                  value={vehicle.fuelType}
                  onChange={(event) =>
                    onVehicleChange({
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
              <label className={labelClass}>
                Consumo médio (km/L)
                <input
                  className={`${fieldClass} mt-1`}
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.1"
                  value={
                    Number.isFinite(vehicle.consumptionKmPerL) ? vehicle.consumptionKmPerL : ""
                  }
                  onChange={(event) => updateNumber("consumptionKmPerL", event.currentTarget.value)}
                />
              </label>
              <label className={labelClass}>
                Tanque (L)
                <input
                  className={`${fieldClass} mt-1`}
                  type="number"
                  min="1"
                  max="500"
                  step="0.1"
                  value={Number.isFinite(vehicle.tankLiters) ? vehicle.tankLiters : ""}
                  onChange={(event) => updateNumber("tankLiters", event.currentTarget.value)}
                />
              </label>
              <label className={labelClass}>
                Combustível utilizável (L)
                <input
                  className={`${fieldClass} mt-1`}
                  type="number"
                  min="0.1"
                  max={Number.isFinite(vehicle.tankLiters) ? vehicle.tankLiters : undefined}
                  step="0.1"
                  value={Number.isFinite(vehicle.usableLiters) ? vehicle.usableLiters : ""}
                  onChange={(event) => updateNumber("usableLiters", event.currentTarget.value)}
                />
              </label>
              <label className={`${labelClass} col-span-2`}>
                Preço estimado por litro (R$)
                <input
                  className={`${fieldClass} mt-1`}
                  type="number"
                  min="0.01"
                  max="1000"
                  step="0.01"
                  value={Number.isFinite(vehicle.fuelPricePerL) ? vehicle.fuelPricePerL : ""}
                  onChange={(event) => updateNumber("fuelPricePerL", event.currentTarget.value)}
                />
              </label>
            </div>
            {isSimulationVehicle ? (
              <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
                Valores iniciais são referências editáveis; confira as fontes retornadas para o
                ano, motor e combustível do seu veículo.
              </p>
            ) : null}
          </fieldset>

          <fieldset className="rounded-2xl border border-line bg-bg p-4 sm:p-5">
            <legend className="px-2 font-medium">Paradas e estadia</legend>
            <p className="text-xs text-muted">
              Marque paradas obrigatórias ou locais a evitar; o restante pode ser recomendado pela
              IA.
            </p>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {availableStops
                .filter((stop) => !requiredStopIds.includes(stop.id))
                .map((stop) => (
                  <div
                    key={stop.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 text-sm">{stop.name}</span>
                    <label className="flex min-h-11 items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="size-5 accent-primary"
                        checked={mandatoryStopIds.includes(stop.id)}
                        onChange={(event) =>
                          onToggleMandatoryStop(stop.id, event.currentTarget.checked)
                        }
                      />
                      Manter
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="size-5 accent-caution"
                        checked={excludedStopIds.includes(stop.id)}
                        onChange={(event) =>
                          onToggleExcludedStop(stop.id, event.currentTarget.checked)
                        }
                      />
                      Evitar
                    </label>
                  </div>
                ))}
            </div>

            <label className={`${labelClass} mt-4`}>
              Cidade para pernoite
              <select
                className={`${fieldClass} mt-1`}
                value={preferredOvernightStopId ?? ""}
                onChange={(event) => onOvernightChange(event.currentTarget.value || null)}
              >
                <option value="">Deixar a IA recomendar</option>
                {overnightOptions.map((stop) => (
                  <option
                    key={stop.id}
                    value={stop.id}
                    disabled={excludedStopIds.includes(stop.id)}
                  >
                    {stop.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${labelClass} mt-3`}>
              Custo total informado das hospedagens (R$)
              <input
                className={`${fieldClass} mt-1`}
                type="number"
                min="0"
                max="100000"
                step="1"
                placeholder="Deixe vazio se ainda não souber"
                value={lodgingCostsText}
                onChange={(event) => onLodgingCostsChange(event.currentTarget.value)}
              />
            </label>
          </fieldset>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <label className={labelClass}>
            Itens que você já pretende levar
            <textarea
              className="mt-1 min-h-28 w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
              maxLength={1200}
              placeholder="Ex.: roupa extra, kit de ferramentas, carregador…"
              value={packingText}
              onChange={(event) => onPackingTextChange(event.currentTarget.value)}
            />
          </label>
          <label className={labelClass}>
            Preferências ou desvio desejado
            <textarea
              className="mt-1 min-h-28 w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
              maxLength={1600}
              placeholder="Ex.: priorizar paradas curtas, evitar rodar após o pôr do sol…"
              value={preferences}
              onChange={(event) => onPreferencesChange(event.currentTarget.value)}
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRecalculate}
            disabled={isGenerating || !canRecalculate}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-ink disabled:cursor-wait disabled:opacity-60"
          >
            <Sparkles className="size-4" aria-hidden />
            {isGenerating ? "Recalculando…" : "Recalcular com IA"}
          </button>
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={!canDownloadPdf}
            className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface px-5 text-sm font-medium text-fg disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" aria-hidden />
            Baixar PDF
          </button>
        </div>
        {!canRecalculate ? (
          <p className="mt-2 text-sm text-caution">
            Informe consumo, tanque, combustível utilizável e preço válido para o veículo.
          </p>
        ) : null}

        {isGenerating ? (
          <p className="mt-4 text-sm text-muted" role="status" aria-live="polite">
            Consultando Groq. Se indisponível, tentaremos o modelo local.
          </p>
        ) : null}
        {aiError ? (
          <p
            className="mt-4 flex items-start gap-2 rounded-xl border border-caution/50 bg-surface p-3 text-sm"
            role="alert"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-caution" aria-hidden />
            <span>{aiError}</span>
          </p>
        ) : null}
        {aiResult ? (
          <article className="mt-4 rounded-2xl border border-line bg-bg p-4" aria-live="polite">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {aiProvider === "local" ? "Resultado do modelo local" : "Resultado da Groq"}
            </p>
            <p className="mt-2 leading-relaxed">{aiResult.summary}</p>
            {aiResult.overnightStopId ? (
              <p className="mt-2 text-sm">
                Pernoite sugerido:{" "}
                <strong>
                  {availableStops.find((stop) => stop.id === aiResult.overnightStopId)?.name ??
                    aiResult.overnightStopId}
                </strong>
              </p>
            ) : null}
            {aiResult.packingSuggestions.length ? (
              <div className="mt-3">
                <p className="text-sm font-medium">Sugestões de itens</p>
                <ul className="mt-1 list-inside list-disc text-sm text-muted">
                  {aiResult.packingSuggestions.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {aiResult.warnings.length ? (
              <ul className="mt-3 space-y-1 text-sm text-caution">
                {aiResult.warnings.map((warning, index) => (
                  <li key={`${warning}-${index}`}>Atenção: {warning}</li>
                ))}
              </ul>
            ) : null}
          </article>
        ) : null}
      </div>
    </section>
  );
}
