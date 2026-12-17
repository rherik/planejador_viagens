import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { START_ID, DESTINATION_ID, filters } from "@/lib/trip-app-helpers";
import { STOP_CATEGORIES, type StopCategory } from "@/lib/stop-categories";
import type { Kind, Stop } from "@/data/route";
import type { GeoPlace } from "@/lib/trip-planning";
type Props = {
  filter: Kind | "all"; setFilter: (value: Kind | "all") => void;
  waypointQuery: string; setWaypointQuery: (value: string) => void;
  waypointSearching: boolean; waypointError: string | null; waypointResults: GeoPlace[];
  manualWaypointIds: string[]; routeSearch: (query: string) => Promise<void>;
  addWaypoint: (place: GeoPlace) => void; removeWaypoint: (id: string) => void;
  visibleStops: Stop[]; activeStop: Stop | null; setActiveStopId: (id: string) => void;
  toggleStopCategory: (id: string, category: StopCategory) => void;
};
export function TripStopsPanel({ filter, setFilter, waypointQuery, setWaypointQuery, waypointSearching, waypointError, waypointResults, manualWaypointIds, routeSearch, addWaypoint, removeWaypoint, visibleStops, activeStop, setActiveStopId, toggleStopCategory }: Props) {
  const reducedMotion = useReducedMotion();
  return (
            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.85fr)]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl">Paradas no percurso</h3>
                    <p className="mt-1 text-sm text-muted">Adicione uma parada manual ou deixe a IA reorganizar as cadastradas.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {filters.map((item) => (
                      <button key={item.id} type="button" onClick={() => setFilter(item.id)} aria-pressed={filter === item.id} className={`min-h-10 rounded-full px-3 text-xs ${filter === item.id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void routeSearch(waypointQuery); }}>
                  <input className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-primary" value={waypointQuery} onChange={(event) => setWaypointQuery(event.currentTarget.value)} maxLength={200} placeholder="Adicionar parada (cidade, posto, atração)…" />
                  <button type="submit" disabled={waypointSearching || waypointQuery.trim().length < 2 || manualWaypointIds.length >= 8} className="min-h-11 rounded-lg bg-surface px-4 text-sm disabled:opacity-50">
                    {waypointSearching ? "Buscando…" : "Buscar"}
                  </button>
                </form>
                {waypointError ? <p className="mt-2 text-sm text-caution" role="alert">{waypointError}</p> : null}
                {waypointResults.length ? (
                  <ul className="mt-2 space-y-1 rounded-xl border border-line bg-bg p-2">
                    {waypointResults.map((place, index) => (
                      <li key={`${place.lat}-${place.lon}-${index}`}>
                        <button type="button" onClick={() => addWaypoint(place)} className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-surface">{place.label}</button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <motion.ul layout={reducedMotion ? false : "position"} className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                  <AnimatePresence initial={false}>
                  {visibleStops.map((stop) => (
                    <motion.li layout={reducedMotion ? false : "position"} initial={{ opacity: 1, y: reducedMotion ? 0 : 6 }} animate={{ y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} key={stop.id}>
                      <div className={`flex items-start gap-3 px-3 py-3 ${stop.id === activeStop?.id ? "bg-bg/60" : ""}`}>
                        <button type="button" onClick={() => setActiveStopId(stop.id)} className="min-h-11 min-w-0 flex-1 text-left">
                          <span className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-medium">{stop.name}</span>
                            {stop.km > 0 ? <span className="text-xs text-muted">~ km {stop.km.toLocaleString("pt-BR")}</span> : null}
                          </span>
                          <span className="mt-1 block text-sm text-muted">{stop.headline}</span>
                        </button>
                        {manualWaypointIds.includes(stop.id) ? (
                          <button type="button" onClick={() => removeWaypoint(stop.id)} className="min-h-11 px-2 text-xs text-muted hover:text-caution">Remover</button>
                        ) : null}
                      </div>
                      {stop.id !== START_ID && stop.id !== DESTINATION_ID && <div className="flex flex-wrap gap-2 px-3 pb-3" role="group" aria-label={`Categorias de ${stop.name}`}>
                        {STOP_CATEGORIES.map(({ id, label, color }) => {
                          const selected = stop.kinds.includes(id);
                          return <button key={id} type="button" aria-pressed={selected} onClick={() => toggleStopCategory(stop.id, id)} className="min-h-10 rounded-full border px-3 text-xs font-medium" style={{ borderColor: color, backgroundColor: selected ? color : "transparent", color: selected ? "white" : undefined }}>{label}{selected ? " ✓" : ""}</button>;
                        })}
                      </div>}
                    </motion.li>
                  ))}
                  </AnimatePresence>
                  {!visibleStops.length ? <li className="px-3 py-5 text-sm text-muted">Nenhuma parada corresponde a esse filtro.</li> : null}
                </motion.ul>
              </div>

              <article className="rounded-2xl border border-line bg-surface p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Parada selecionada</p>
                {activeStop ? (
                  <>
                    <p className="mt-1 text-sm text-muted">{activeStop.km > 0 ? `aprox. km ${activeStop.km.toLocaleString("pt-BR")}` : "início/fim do percurso"}</p>
                    <h3 className="mt-1 font-display text-2xl">{activeStop.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{activeStop.detail}</p>
                    {activeStop.link ? <a className="mt-3 inline-flex min-h-11 items-center text-sm text-primary underline" href={activeStop.link.href} target="_blank" rel="noreferrer">{activeStop.link.label}</a> : null}
                  </>
                ) : <p className="mt-3 text-sm text-muted">Escolha uma parada para ver os detalhes.</p>}
              </article>
            </div>
  );
}
