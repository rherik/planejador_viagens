import { BudgetDonut } from "@/components/budget-donut";
import { BUDGET_CATEGORIES, parseBudgetAmount, type BudgetDraft, type TripBudget } from "@/lib/trip-budget";
import { money } from "@/lib/trip-app-helpers";
export function TripBudgetPanel({ draft, budget, onChange }: { draft: BudgetDraft; budget: TripBudget; onChange: (draft: BudgetDraft) => void }) {
  return <section id="trip-budget" className="border-t border-line px-4 py-8 sm:px-8" aria-label="Orçamento inteligente">
    <div className="mx-auto max-w-6xl">
      <h2 className="font-display text-2xl">Orçamento inteligente</h2>
      <p className="mt-2 text-sm text-muted">Valores para todo o grupo, no percurso atual. Combustível e pedágios usam o cálculo disponível quando o campo está vazio. Digite 0 para uma despesa que não se aplica. Pedágios automáticos são um subtotal parcial da ANTT; informe o total revisado para substituir.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          {BUDGET_CATEGORIES.map(({ id, label, color }) => {
            const row = budget.rows.find(item => item.id === id)!;
            const invalid = draft.amounts[id].trim() !== "" && parseBudgetAmount(draft.amounts[id]) === null;
            return <label key={id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
              <span className="min-w-28 flex-1">{label}<span className="block text-xs text-muted">{invalid ? "Valor inválido" : row.source === "calculated" ? "Estimativa automática" : row.source === "manual" ? "Valor informado" : "Não informado"}</span></span>
              <input className="min-h-11 w-32 rounded-lg border border-line bg-bg px-3" inputMode="decimal" maxLength={12} aria-label={`${label} (R$)`} aria-invalid={invalid} value={draft.amounts[id]} placeholder={row.source === "calculated" ? row.amount!.toFixed(2).replace(".", ",") : "R$ —"} onChange={event => onChange({ ...draft, amounts: { ...draft.amounts, [id]: event.currentTarget.value } })} />
            </label>;
          })}
          <label className="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">Viajantes
            <input type="number" min={1} max={100} step={1} className="min-h-11 w-24 rounded-lg border border-line bg-bg px-3" value={draft.travelers} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 1 && value <= 100) onChange({ ...draft, travelers: value }); }} />
          </label>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4" aria-live="polite">
          <p className="text-sm text-muted">Total conhecido do orçamento</p><p className="mt-1 font-display text-3xl">{money(budget.total)}</p>
          <p className="mt-3 text-sm text-muted">Por viajante ({budget.travelers})</p><p className="font-display text-2xl">{money(budget.perTraveler)}</p>
          <BudgetDonut budget={budget} />
          {budget.missing.length > 0 && <p className="mt-4 text-xs text-caution">Total parcial. Não inclui: {budget.missing.join(", ")}.</p>}
          <p className="mt-3 text-xs text-muted">A divisão por viajante é igualitária. Valores manuais substituem, não somam, as estimativas automáticas; não alteram a autonomia nem as tarifas pesquisadas.</p>
        </div>
      </div>
    </div>
  </section>;
}
