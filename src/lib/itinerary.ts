import { createServerFn } from "@tanstack/react-start";
import { itineraryAIInputSchema } from "./itinerary-contract.ts";

export const recalculateItinerary = createServerFn({ method: "POST" })
  .validator((input: unknown) => itineraryAIInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { runItineraryAI } = await import("./itinerary.server.ts");
    return runItineraryAI(data);
  });
