import type { Kind, Stop } from "../data/route.ts";
export const STOP_CATEGORIES = [
  { id: "sleep", label: "Pernoite", color: "#7c3aed" },
  { id: "fuel", label: "Abastecimento", color: "#0f766e" },
  { id: "food", label: "Comida", color: "#b45309" },
  { id: "caution", label: "Atenção", color: "#b91c1c" },
] as const;
export type StopCategory = (typeof STOP_CATEGORIES)[number]["id"];
export type StopCategoryOverrides = Record<string, StopCategory[]>;
export function validCategories(value: unknown): StopCategory[] {
  return Array.isArray(value) ? STOP_CATEGORIES.filter(({ id }) => value.includes(id)).map(({ id }) => id) : [];
}
export function restoreStopCategories(raw: string | null): StopCategoryOverrides {
  try {
    const data: unknown = JSON.parse(raw ?? "null");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([id, value]) => /^[\w-]{1,64}$/.test(id) && Array.isArray(value)).slice(0, 100).map(([id, value]) => [id, validCategories(value)]));
  } catch { return {}; }
}
export function applyStopCategories(stop: Stop, overrides: StopCategoryOverrides): Stop {
  if (stop.kinds.includes("start") || stop.kinds.includes("arrive") || !Object.hasOwn(overrides, stop.id)) return stop;
  return { ...stop, kinds: validCategories(overrides[stop.id]) };
}
export function stopCategoryLabels(kinds: Kind[]): string[] {
  return STOP_CATEGORIES.filter(({ id }) => kinds.includes(id)).map(({ label }) => label);
}
