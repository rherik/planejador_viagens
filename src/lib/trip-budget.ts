import type { RouteCostEstimate } from "./route-costs.ts";
export const BUDGET_CATEGORIES = [
  { id: "fuel", label: "Combustível", color: "#0f766e" },
  { id: "tolls", label: "Pedágios", color: "#475569" },
  { id: "lodging", label: "Hospedagem", color: "#2563eb" },
  { id: "food", label: "Alimentação", color: "#b45309" },
  { id: "parking", label: "Estacionamento", color: "#0e7490" },
  { id: "activities", label: "Passeios", color: "#be185d" },
  { id: "other", label: "Outras despesas", color: "#7c3aed" },
] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number]["id"];
export type BudgetDraft = { amounts: Record<BudgetCategory, string>; travelers: number };
export type BudgetRow = (typeof BUDGET_CATEGORIES)[number] & { amount: number | null; source: "manual" | "calculated" | "unknown" };
export type TripBudget = { rows: BudgetRow[]; total: number; perTraveler: number; travelers: number; missing: string[] };
export function emptyBudget(): BudgetDraft {
  return { amounts: { fuel: "", tolls: "", lodging: "", food: "", parking: "", activities: "", other: "" }, travelers: 1 };
}
export function parseBudgetAmount(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(text)) return null;
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) && value <= 1_000_000 ? Math.round(value * 100) / 100 : null;
}
export function restoreBudget(raw: string | null): BudgetDraft {
  const draft = emptyBudget();
  try {
    const value = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return draft;
    for (const { id } of BUDGET_CATEGORIES) {
      const amount = value.amounts?.[id];
      if (typeof amount === "string" && parseBudgetAmount(amount) !== null) draft.amounts[id] = amount;
    }
    if (Number.isInteger(value.travelers) && value.travelers >= 1 && value.travelers <= 100) draft.travelers = value.travelers;
  } catch { /* invalid or unavailable storage */ }
  return draft;
}
export function calculateBudget(draft: BudgetDraft, costs: RouteCostEstimate | null): TripBudget {
  const travelers = Number.isInteger(draft.travelers) && draft.travelers >= 1 && draft.travelers <= 100 ? draft.travelers : 1;
  const rows: BudgetRow[] = BUDGET_CATEGORIES.map((category) => {
    const raw = draft.amounts[category.id];
    const automatic = category.id === "fuel" ? costs?.fuelCostBRL : category.id === "tolls" ? costs?.tollCostBRL : null;
    const manual = parseBudgetAmount(raw);
    if (raw.trim()) return { ...category, amount: manual, source: manual === null ? "unknown" : "manual" };
    if (typeof automatic === "number" && Number.isFinite(automatic) && automatic >= 0) return { ...category, amount: automatic, source: "calculated" };
    return { ...category, amount: null, source: "unknown" };
  });
  const cents = rows.reduce((sum, row) => sum + Math.round((row.amount ?? 0) * 100), 0);
  return { rows, total: cents / 100, perTraveler: Math.round(cents / travelers) / 100, travelers, missing: rows.filter(row => row.amount === null).map(row => row.label) };
}
