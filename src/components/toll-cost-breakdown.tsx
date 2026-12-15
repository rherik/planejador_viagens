import { TOLL_PLAZAS, type TollVehicleClass } from "@/data/tolls";
import { estimateTolls } from "@/lib/route-costs";

function money(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function TollCostBreakdown({
  selectedVehicleClass,
}: {
  selectedVehicleClass: TollVehicleClass;
}) {
  const carEstimate = estimateTolls("car");
  const motorcycleEstimate = estimateTolls("motorcycle");
  const groups = Array.from(new Set(TOLL_PLAZAS.map((plaza) => plaza.concession)));

  return (
    <section className="border-t border-line px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              BR-040 · Rio → Brasília
            </p>
            <h2 className="mt-1 font-display text-3xl">Pedágios por veículo</h2>
            <p className="mt-1 text-sm text-muted">
              Automóvel comum: categoria 1 (2 eixos, rodagem simples), sem desconto de TAG.
              Motocicleta isenta nas praças listadas.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div
              className={`rounded-xl border px-3 py-2 ${selectedVehicleClass === "car" ? "border-primary bg-surface" : "border-line bg-bg"}`}
            >
              <p className="text-muted">
                Carro · {carEstimate.chargedPlazaCount}/{carEstimate.plazaCount} cobranças
              </p>
              <p className="font-semibold">{money(carEstimate.totalBRL)}</p>
            </div>
            <div
              className={`rounded-xl border px-3 py-2 ${selectedVehicleClass === "motorcycle" ? "border-primary bg-surface" : "border-line bg-bg"}`}
            >
              <p className="text-muted">
                Moto · {motorcycleEstimate.chargedPlazaCount}/{motorcycleEstimate.plazaCount}{" "}
                cobranças
              </p>
              <p className="font-semibold">{money(motorcycleEstimate.totalBRL)}</p>
            </div>
          </div>
        </div>

        <p className="mt-3 text-sm font-medium">
          Total do veículo selecionado:{" "}
          {money(
            selectedVehicleClass === "car" ? carEstimate.totalBRL : motorcycleEstimate.totalBRL,
          )}{" "}
          · {TOLL_PLAZAS.length} praças no trajeto
        </p>

        <div className="mt-4 space-y-4">
          {groups.map((concession) => {
            const plazas = TOLL_PLAZAS.filter((plaza) => plaza.concession === concession);
            return (
              <div key={concession} className="overflow-hidden rounded-xl border border-line bg-bg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
                  <h3 className="font-medium">{concession}</h3>
                  <a
                    className="min-h-11 inline-flex items-center text-sm text-primary underline-offset-2 hover:underline"
                    href={plazas[0]?.tariffSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Fonte oficial das tarifas
                  </a>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-x-2 px-3 py-2 text-xs font-medium text-muted sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
                  <span>Praça</span>
                  <span className="text-right">Carro</span>
                  <span className="text-right">Moto</span>
                </div>
                {plazas.map((plaza) => (
                  <div
                    key={plaza.id}
                    className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-x-2 border-t border-line px-3 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_7rem_7rem]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{plaza.name}</p>
                      <a
                        className="text-xs text-muted underline-offset-2 hover:underline"
                        href={plaza.tariffSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {plaza.tariffReference} · {plaza.tariffUpdatedAt}
                      </a>
                    </div>
                    <span
                      className={`text-right tabular-nums ${selectedVehicleClass === "car" ? "font-semibold text-fg" : "text-muted"}`}
                    >
                      {money(plaza.carPriceBRL)}
                    </span>
                    <span
                      className={`text-right text-xs ${selectedVehicleClass === "motorcycle" ? "font-semibold text-fg" : "text-muted"}`}
                    >
                      {plaza.motorcycleExempt ? "Isenta" : money(0)}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Tarifas básicas consultadas para o roteiro; não incluem descontos de TAG, reboques ou
          categorias comerciais. Confira os links oficiais antes de viajar, pois tarifas e regras
          podem mudar.
        </p>
      </div>
    </section>
  );
}
