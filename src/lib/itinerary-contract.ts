import { z } from "zod";

const stopSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
  kinds: z.array(z.string().max(24)).max(8),
  headline: z.string().max(180).optional(),
});

export const itineraryAIInputSchema = z.object({
  route: z.object({
    origin: z.string().trim().min(1).max(160),
    destination: z.string().trim().min(1).max(160),
    distanceKm: z.number().positive().max(50_000),
    departureAt: z.string().trim().min(1).max(40),
    minimumArrivalAt: z.string().trim().min(1).max(40),
    plannedArrivalAt: z.string().trim().min(1).max(40),
    daylightOnly: z.boolean(),
  }),
  availableStops: z.array(stopSchema).min(2).max(20),
  mandatoryStopIds: z.array(z.string().min(1).max(64)).max(20),
  excludedStopIds: z.array(z.string().min(1).max(64)).max(20),
  preferredOvernightStopId: z.string().max(64).nullable(),
  packingItems: z.array(z.string().trim().min(1).max(100)).max(30),
  preferences: z.string().trim().max(1600),
  vehicle: z.object({
    name: z.string().trim().min(1).max(80),
    vehicleClass: z.enum(["car", "motorcycle"]),
    fuelType: z.enum(["gasoline", "ethanol", "diesel"]),
    consumptionKmPerL: z.number().positive().max(100),
    tankLiters: z.number().positive().max(500),
    usableLiters: z.number().positive().max(500),
    fuelPricePerL: z.number().positive().max(1000),
  }),
});

export type ItineraryAIInput = z.infer<typeof itineraryAIInputSchema>;
