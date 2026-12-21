import { useEffect, useState } from "react";
import { emptyBudget, restoreBudget } from "@/lib/trip-budget";
import { restoreStopCategories, type StopCategoryOverrides } from "@/lib/stop-categories";
const BUDGET_KEY = "rota-livre.budget.v1";
const CATEGORIES_KEY = "rota-livre.stop-categories.v1";
export function useTripExtras() {
  const [budgetDraft, setBudgetDraft] = useState(emptyBudget);
  const [stopCategories, setStopCategories] = useState<StopCategoryOverrides>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      setBudgetDraft(restoreBudget(window.localStorage.getItem(BUDGET_KEY)));
      setStopCategories(restoreStopCategories(window.localStorage.getItem(CATEGORIES_KEY)));
    } catch { /* local storage may be unavailable */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(BUDGET_KEY, JSON.stringify(budgetDraft)); } catch { /* in-memory fallback */ }
  }, [budgetDraft, loaded]);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(CATEGORIES_KEY, JSON.stringify(stopCategories)); } catch { /* in-memory fallback */ }
  }, [stopCategories, loaded]);
  return { budgetDraft, setBudgetDraft, stopCategories, setStopCategories };
}
