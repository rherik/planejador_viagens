import { useEffect, useRef, useState } from "react";
import { findRouteFuelPrice } from "@/lib/vehicle-fuel-lookup";
import type { FuelKind, FuelPriceLookup } from "@/lib/vehicle-fuel-ai";
import type { GeoPlace } from "@/lib/trip-planning";

type FuelRoute = {
  signature: string;
  distanceMeters: number;
  geometry: Array<{ lat: number; lon: number }>;
};
type ResearchState = { key: string; loading: boolean; lookup: FuelPriceLookup | null; message: string | null };

export function useRouteFuelPrice({
  origin, destination, fuelType, route, routeSignature, routeLoading, routeSummary,
  manualPriceRevision, onApply,
}: {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  fuelType: FuelKind | undefined;
  route: FuelRoute | null;
  routeSignature: string;
  routeLoading: boolean;
  routeSummary: string;
  manualPriceRevision: React.RefObject<number>;
  onApply: (price: number, fuel: FuelKind, manualRevision: number) => void;
}) {
  const [requested, setRequested] = useState<{ signature: string; attempt: number } | null>(null);
  const [state, setState] = useState<ResearchState | null>(null);
  const requestId = useRef(0);
  const signature = JSON.stringify([routeSignature, fuelType]);
  const key = JSON.stringify([signature, route?.signature, routeLoading, requested?.attempt]);
  const eligible = Boolean(origin && destination && fuelType && route && !routeLoading && route.signature === routeSignature && route.distanceMeters > 0 && route.geometry.length >= 2);

  useEffect(() => {
    const requests = requestId;
    const id = ++requests.current;
    setState(null);
    if (!eligible || requested?.signature !== signature || !origin || !destination || !fuelType || !route) return;
    // A short stability window coalesces route/GPS updates before paid research.
    const timer = window.setTimeout(() => {
      const revision = manualPriceRevision.current;
      setState({ key, loading: true, lookup: null, message: null });
      void findRouteFuelPrice({ data: {
        origin, destination, fuelType,
        distanceKm: route.distanceMeters / 1000,
        geometry: route.geometry.length <= 2000 ? route.geometry : Array.from({ length: 2000 }, (_, index) => route.geometry[Math.round(index * (route.geometry.length - 1) / 1999)]),
        routeSummary,
      } }).then((result) => {
        if (id !== requestId.current) return;
        if (!result.ok) {
          setState({ key, loading: false, lookup: null, message: `${result.message} Use o preço manual de planejamento.` });
          return;
        }
        if (result.estimate.fuelType !== fuelType) {
          setState({ key, loading: false, lookup: null, message: "A pesquisa retornou outro combustível. Mantivemos o preço manual." });
          return;
        }
        const changedManually = manualPriceRevision.current !== revision;
        setState({ key, loading: false, lookup: result.estimate, message: changedManually ? "Pesquisa concluída; sua alteração manual de preço foi preservada." : null });
        if (!changedManually) onApply(result.estimate.averagePriceBRL, fuelType, revision);
      }).catch(() => {
        if (id === requestId.current) setState({ key, loading: false, lookup: null, message: "A pesquisa de preços falhou. Use o preço manual de planejamento ou tente novamente." });
      });
    }, 800);
    return () => { window.clearTimeout(timer); ++requests.current; };
    // Scalars deliberately exclude editable price/name, so edits never spend another lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, eligible, route, origin?.lat, origin?.lon, destination?.lat, destination?.lon, onApply, manualPriceRevision]);

  const current = eligible && state?.key === key ? state : null;
  return {
    lookup: current?.lookup ?? null,
    message: current?.message ?? null,
    loading: eligible && requested?.signature === signature && (!current || current.loading),
    canRetry: eligible,
    retry: () => setRequested(value => ({signature, attempt: (value?.attempt ?? 0) + 1})),
  };
}
