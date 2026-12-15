import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";

/** Content remains visible in SSR; motion is an enhancement, never a reveal gate. */
export function ResearchFeedback({ state, children }: {
  state: "loading" | "success" | "error" | null;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const Icon = state === "loading" ? LoaderCircle : state === "error" ? TriangleAlert : Check;
  return (
    <div aria-live="polite" aria-atomic="true" hidden={!state}>
      <AnimatePresence initial={false}>
        {state ? (
          <motion.div key={state} initial={{ opacity: 1, y: reducedMotion ? 0 : 4 }} animate={{ y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.16 }}
            className={`mt-2 flex items-start gap-2 rounded-xl border border-line bg-bg/50 p-3 text-xs ${state === "error" ? "text-caution" : "text-muted"}`}
            aria-busy={state === "loading"}>
            <Icon className={`mt-0.5 size-4 shrink-0 ${state === "loading" ? "motion-safe:animate-spin" : ""}`} aria-hidden />
            <div className="min-w-0 flex-1 space-y-2">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
