import { createServerFn } from "@tanstack/react-start";
import {
  destinationMetricsInputSchema,
  reverseLocationInputSchema,
  searchPlacesInputSchema,
  tripRouteInputSchema,
} from "./route-service-contract.ts";

export const searchTripPlaces = createServerFn({ method: "POST" })
  .validator((input: unknown) => searchPlacesInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { searchPlaces } = await import("./route-service.server.ts");
      return { ok: true as const, places: await searchPlaces(data.query) };
    } catch {
      return {
        ok: false as const,
        message: "A busca de localidade está temporariamente indisponível. Tente novamente ou use outra cidade.",
      };
    }
  });

export const resolveTripLocation = createServerFn({ method: "POST" })
  .validator((input: unknown) => reverseLocationInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { reverseGeocode } = await import("./route-service.server.ts");
      return { ok: true as const, place: await reverseGeocode(data.lat, data.lon) };
    } catch {
      return { ok: false as const, message: "O GPS foi obtido, mas não conseguimos identificar a localidade agora. As coordenadas permanecem disponíveis." };
    }
  });

export const calculateTripRoute = createServerFn({ method: "POST" })
  .validator((input: unknown) => tripRouteInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { getRoute } = await import("./route-service.server.ts");
      return {
        ok: true as const,
        route: await getRoute(data.origin, data.destination, data.viaPoints),
      };
    } catch {
      return {
        ok: false as const,
        message: "Não foi possível calcular essa rota agora. Revise origem e destino e tente de novo.",
      };
    }
  });

export const findDestinationMetrics = createServerFn({ method: "POST" })
  .validator((input: unknown) => destinationMetricsInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { getDestinationMetrics } = await import("./route-service.server.ts");
      return {
        ok: true as const,
        metrics: await getDestinationMetrics(data.origin, data.destinations),
      };
    } catch {
      return {
        ok: false as const,
        message: "As sugestões não estão disponíveis agora. Você ainda pode procurar um destino manualmente.",
      };
    }
  });
