import { budgetSlices } from "@/lib/budget-chart";
import type { TripBudget } from "@/lib/trip-budget";
import { money } from "@/lib/trip-app-helpers";
export function BudgetDonut({budget}:{budget:TripBudget}) {
 const slices=budgetSlices(budget); const circumference=2*Math.PI*66;
 return <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
  <svg viewBox="0 0 180 180" className="w-full max-w-52 shrink-0" role="img" aria-label={slices.length?`Distribuição do orçamento conhecido: ${slices.map(s=>`${s.label} ${Math.round(s.fraction*100)}%`).join(", ")}`:"Sem despesas positivas"}>
   <circle cx="90" cy="90" r="66" fill="none" stroke="currentColor" opacity=".12" strokeWidth="25"/>
   {slices.map(s=><circle key={s.id} cx="90" cy="90" r="66" fill="none" stroke={s.color} strokeWidth="25" strokeDasharray={`${s.fraction*circumference} ${circumference}`} strokeDashoffset={-(s.start+Math.PI/2)/(2*Math.PI)*circumference} transform="rotate(-90 90 90)"><title>{s.label}: {money(s.amount!)}</title></circle>)}
   <text x="90" y="85" textAnchor="middle" fill="currentColor" fontSize="11">Total conhecido</text><text x="90" y="101" textAnchor="middle" fill="currentColor" fontSize={money(budget.total).length>13?10:13} fontWeight="700">{money(budget.total)}</text>
  </svg>
  <ul className="w-full space-y-2 text-xs">{budget.rows.map(row=><li key={row.id} className="grid grid-cols-[10px_1fr_auto] items-center gap-2"><span className="size-2.5 rounded-full" style={{backgroundColor:row.color}}/><span>{row.label}</span><span className="text-right tabular-nums">{row.amount===null?"—":money(row.amount)}<span className="block text-muted">{row.amount===null?"Não informado":budget.total>0?`${(row.amount/budget.total*100).toLocaleString("pt-BR",{maximumFractionDigits:1})}%`:"0%"}</span></span></li>)}</ul>
 </div>;
}
