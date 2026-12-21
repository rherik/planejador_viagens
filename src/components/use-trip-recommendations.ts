import { useCallback, useEffect, useRef, useState } from "react";
import { findDestinationMetrics } from "@/lib/route-service";
import { DESTINATIONS } from "@/data/destinations";
import { distanceBetween } from "@/lib/trip-app-helpers";
import type { GeoPlace, RouteMetric } from "@/lib/trip-planning";
export function useTripRecommendations(origin: GeoPlace | null, destination: GeoPlace | null, hasLoadedPreferences: boolean) {
  const [destinationMetrics, setDestinationMetrics] = useState<Record<string, RouteMetric | null> | null>(null);
  const [destinationMetricsLoading, setDestinationMetricsLoading] = useState(false);
  const [destinationMetricsError, setDestinationMetricsError] = useState<string | null>(null);
  const [recommendationsOpen, setRecommendationsOpen] = useState(false);
  const recommendationRequestId = useRef(0);
  const lastRecommendationOrigin = useRef<GeoPlace | null>(null);

  const refreshRecommendations = useCallback(async (place: GeoPlace) => {
    const requestId = ++recommendationRequestId.current;
    setDestinationMetricsLoading(true);
    setDestinationMetricsError(null);
    try {
      const result = await findDestinationMetrics({
        data: { origin: place, destinations: DESTINATIONS },
      });
      if (requestId !== recommendationRequestId.current) return;
      if (result.ok) {
        setDestinationMetrics(result.metrics);
        setDestinationMetricsError(null);
      } else {
        setDestinationMetrics(null);
        setDestinationMetricsError(result.message);
      }
    } catch {
      if (requestId === recommendationRequestId.current) {
        setDestinationMetrics(null);
        setDestinationMetricsError("O serviço de recomendações está indisponível agora.");
      }
    } finally {
      if (requestId === recommendationRequestId.current) setDestinationMetricsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedPreferences || !origin || (destination && !recommendationsOpen)) return;
    const previous = lastRecommendationOrigin.current;
    if (previous && distanceBetween(previous, origin) < 5) return;
    lastRecommendationOrigin.current = origin;
    void refreshRecommendations(origin);
  }, [hasLoadedPreferences, origin, destination, recommendationsOpen, refreshRecommendations]);

  const refreshSuggestions = () => {
    if (!origin) return;
    lastRecommendationOrigin.current = origin;
    void refreshRecommendations(origin);
  };

  const resetRecommendations = () => { lastRecommendationOrigin.current = null; ++recommendationRequestId.current; setDestinationMetrics(null); setDestinationMetricsLoading(false); setDestinationMetricsError(null); };
  return { destinationMetrics, destinationMetricsLoading, destinationMetricsError, setRecommendationsOpen, refreshSuggestions, resetRecommendations };
}
