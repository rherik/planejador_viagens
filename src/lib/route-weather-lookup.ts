import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const pointSchema = z.object({
  label: z.string().trim().min(1).max(240),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
  eta: z.iso.datetime({ offset: false }),
});

export const findRouteWeather = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ points: z.array(pointSchema).min(2).max(5) }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const { lookupRouteWeather } = await import("./route-weather.server.ts");
      return { ok: true as const, points: await lookupRouteWeather(data.points) };
    } catch {
      return {
        ok: false as const,
        message: "Não foi possível consultar a previsão no momento. Tente novamente.",
      };
    }
  });
