import { useMemo, useState } from "react";
import {
  DISTANCE_KM,
  GAS_BRL,
  KM_PER_L_EASY,
  KM_PER_L_PLAN,
  TANK_L,
  USABLE_L,
  fillsAfterStart,
  fuelCost,
  liters,
  prep,
  stops,
  type Kind,
  type PlanId,
} from "@/data/route";
import { TripMap } from "@/components/trip-map";
import { Fuel, MapPin, Moon, TriangleAlert, Utensils } from "lucide-react";

const filters: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "sleep", label: "Pernoite" },
  { id: "fuel", label: "Gasolina" },
  { id: "food", label: "Comida" },
  { id: "caution", label: "Cuidado" },
];

function money(n: number) {
  return n.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function TripApp() {
  const [plan, setPlan] = useState<PlanId>("seguro");
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [activeId, setActiveId] = useState("bh");
  const [done, setDone] = useState<Record<string, boolean>>({});

  const visible = useMemo(
    () =>
      stops.filter((s) => s.plans.includes(plan) && (filter === "all" || s.kinds.includes(filter))),
    [plan, filter],
  );

  const mapStops = useMemo(() => stops.filter((s) => s.plans.includes(plan)), [plan]);

  const active = stops.find((s) => s.id === activeId) ?? mapStops[0];
  const activeLink =
    active.id === "curvelo" && plan === "dividido" && active.link
      ? {
          ...active.link,
          href: active.link.href.replace(
            "checkin=2027-01-04&checkout=2027-01-05",
            "checkin=2027-01-03&checkout=2027-01-04",
          ),
          label: "Buscar diária em Curvelo, 3 a 4/1",
        }
      : active.link;

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="border-b border-line px-4 py-5 sm:px-8">
        <p className="text-sm tracking-wide text-muted">
          Himalayan 411 · {plan === "dividido" ? "3 a 5" : "4 e 5"} de janeiro de 2027
        </p>
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Rio → Brasília
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Pela BR-040, cerca de {DISTANCE_KM.toLocaleString("pt-BR")} km. Petrópolis, Juiz de Fora,
          Belo Horizonte, Curvelo, Três Marias, Paracatu, Cristalina.
        </p>
      </header>

      <section className="border-b border-line bg-surface px-4 py-4 sm:px-8">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
          Escolha o roteiro
        </p>
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setPlan("seguro");
              setActiveId("bh");
            }}
            className={`min-h-11 rounded-full px-4 text-sm ${plan === "seguro" ? "bg-moss text-moss-ink" : "bg-surface-2 text-fg"}`}
          >
            Primeira viagem · 4–5 jan
          </button>
          <button
            type="button"
            onClick={() => {
              setPlan("pedido");
              setActiveId("cristalina");
            }}
            className={`min-h-11 rounded-full px-4 text-sm ${plan === "pedido" ? "bg-primary text-primary-ink" : "bg-surface-2 text-fg"}`}
          >
            Chegada cedo · 4–5 jan
          </button>
          <button
            type="button"
            onClick={() => {
              setPlan("dividido");
              setActiveId("curvelo");
            }}
            className={`min-h-11 rounded-full px-4 text-sm ${plan === "dividido" ? "bg-primary text-primary-ink" : "bg-surface-2 text-fg"}`}
          >
            Viagem em dois dias · 3–5 jan
          </button>
        </div>
        {plan === "dividido" ? (
          <div className="mb-4 max-w-3xl rounded-xl border border-line bg-bg p-4 text-sm leading-relaxed">
            <p className="font-medium">
              Alternativa recomendada: viajar com luz do dia e chegar a Brasília em 4/1.
            </p>
            <p className="mt-1 text-muted">
              03/01: Rio → Curvelo (cerca de 600 km; saída entre 6h e 6h30; previsão de 10–12h com
              pausas curtas). Pernoite em Curvelo. 04/01: Curvelo → Brasília (cerca de 570 km; saída
              às 7h; chegada estimada entre 15h e 17h). Reserve também Brasília para a noite de 04
              para 05/01; a data pode ter hospedagem excepcionalmente concorrida. Confirme valores,
              disponibilidade e estacionamento antes de viajar.
            </p>
          </div>
        ) : null}
        {plan !== "dividido" ? (
          <p className="max-w-3xl text-sm leading-relaxed">
            Chegar na manhã do dia 5, dormindo na noite do 4, só fecha se o pernoite for em{" "}
            <strong className="font-medium text-fg">Cristalina</strong> — uns 1.040 km no primeiro
            dia, com o fim da tarde no escuro. Na primeira viagem interestadual, não faça isso.
            Durma em Belo Horizonte ou Curvelo e entre em Brasília na tarde do dia 5.
          </p>
        ) : null}
      </section>

      <section className="grid gap-px bg-line md:grid-cols-4">
        <Stat
          label="Distância"
          value={`${DISTANCE_KM.toLocaleString("pt-BR")} km`}
          hint="BR-040, aproximado"
        />
        <Stat
          label="Gasolina"
          value={
            plan === "dividido"
              ? "R$ 380–420"
              : `${money(fuelCost(KM_PER_L_EASY))}–${money(fuelCost(KM_PER_L_PLAN))}`
          }
          hint={
            plan === "dividido"
              ? "estimativa do roteiro anterior"
              : `a R$ ${GAS_BRL.toLocaleString("pt-BR")} / L`
          }
        />
        <Stat
          label="Paradas de tanque"
          value={`${fillsAfterStart(KM_PER_L_EASY)} a ${fillsAfterStart(KM_PER_L_PLAN) + 1}`}
          hint={`tanque de ${TANK_L} L, saindo cheio`}
        />
        <Stat label="Separe" value={money(400)} hint="gasolina, com folga de feriado" />
      </section>

      <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="relative m-3 min-h-[360px] overflow-hidden rounded-xl border border-line lg:m-4 lg:min-h-[640px] lg:border-r">
          <TripMap stops={mapStops} activeId={active.id} onSelect={setActiveId} />
          <div className="pointer-events-none absolute top-3 left-3 max-w-[240px] rounded-xl bg-bg/90 p-3 text-xs text-muted backdrop-blur">
            <p className="text-fg">{active.name}</p>
            <p>km {active.km.toLocaleString("pt-BR")}</p>
            <p className="mt-1">{active.headline}</p>
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex gap-2 overflow-x-auto border-b border-line px-4 py-3">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-11 shrink-0 rounded-full px-3 text-sm ${filter === f.id ? "bg-fg text-bg" : "bg-surface text-muted"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ul className="divide-y divide-line">
            {visible.map((stop) => (
              <li key={stop.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(stop.id)}
                  className={`flex w-full gap-3 px-4 py-3 text-left ${stop.id === active.id ? "bg-surface" : ""}`}
                >
                  <KindIcon kinds={stop.kinds} />
                  <span className="min-w-0">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{stop.name}</span>
                      <span className="shrink-0 text-sm text-muted">km {stop.km}</span>
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{stop.headline}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <article className="border-t border-line px-4 py-6 sm:px-8">
        <p className="text-sm text-muted">km {active.km.toLocaleString("pt-BR")}</p>
        <h2 className="font-display text-3xl">{active.name}</h2>
        <p className="mt-2 max-w-2xl">{active.detail}</p>
        {activeLink ? (
          <p className="mt-4 max-w-2xl">
            <a
              href={activeLink.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-ink"
            >
              {activeLink.label}
            </a>
            <span className="mt-2 block text-sm text-muted">{activeLink.price}</span>
          </p>
        ) : null}
      </article>

      <section className="grid gap-8 border-t border-line px-4 py-8 sm:px-8 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl">Tanque da 411</h2>
          <p className="mt-2 text-muted">
            Capacidade {TANK_L} litros. A luz de reserva acende com cerca de 2 a 3 litros. Planeje
            com {USABLE_L} litros úteis entre um posto e outro.
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            <li>
              A {KM_PER_L_EASY} km/L, em ritmo leve: {liters(KM_PER_L_EASY).toFixed(0)} litros,{" "}
              {money(fuelCost(KM_PER_L_EASY))}.
            </li>
            <li>
              A {KM_PER_L_PLAN} km/L, com baú, serra e chuva: {liters(KM_PER_L_PLAN).toFixed(0)}{" "}
              litros, {money(fuelCost(KM_PER_L_PLAN))}.
            </li>
            <li>
              Saia cheio. Complete em Juiz de Fora, Sete Lagoas e Três Marias. O quarto posto é
              folga se o vento ou a chuva piorarem a média.
            </li>
            <li>
              Pedágio: no trecho BH–Juiz de Fora a moto seguia isenta em outubro de 2026, com faixa
              própria a 10 km/h. Em Simão Pereira há pórtico sem cancela desde 16/11/2026 (carro R$
              21). Confira a placa no app da concessionária em até 30 dias. Deixe uns R$ 80 de
              margem, sem contar como gasto certo.
            </li>
          </ul>
        </div>
        <div>
          <h2 className="font-display text-2xl">Antes de sair</h2>
          <ul className="mt-4 space-y-3">
            {prep.map((item) => (
              <li key={item.id}>
                <label className="flex gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-5 accent-primary"
                    checked={!!done[item.id]}
                    onChange={() => setDone((d) => ({ ...d, [item.id]: !d[item.id] }))}
                  />
                  <span>
                    <span className="block font-medium">{item.title}</span>
                    <span className="block text-sm text-muted">{item.text}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-bg px-4 py-4 sm:px-6">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-2xl">{value}</p>
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

function KindIcon({ kinds }: { kinds: Kind[] }) {
  const kind = kinds.includes("sleep")
    ? "sleep"
    : kinds.includes("caution")
      ? "caution"
      : kinds.includes("fuel")
        ? "fuel"
        : kinds.includes("food")
          ? "food"
          : "start";
  const cls = "mt-0.5 size-4 shrink-0 text-primary";
  if (kind === "sleep") return <Moon className={cls} aria-hidden />;
  if (kind === "caution") return <TriangleAlert className={cls} aria-hidden />;
  if (kind === "fuel") return <Fuel className={cls} aria-hidden />;
  if (kind === "food") return <Utensils className={cls} aria-hidden />;
  return <MapPin className={cls} aria-hidden />;
}
