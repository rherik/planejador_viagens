import { z } from "zod";

export const geoPlaceSchema = z.object({
  label: z.string().trim().min(1).max(240),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
});

const destinationCandidateSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(240),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
  category: z.string().trim().min(1).max(40),
  description: z.string().trim().max(240),
});

export const reverseLocationInputSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
});

export const searchPlacesInputSchema = z.object({
  query: z.string().trim().min(2).max(200),
});

export const tripRouteInputSchema = z.object({
  origin: geoPlaceSchema,
  destination: geoPlaceSchema,
  viaPoints: z.array(geoPlaceSchema).max(10).default([]),
});

export const destinationMetricsInputSchema = z.object({
  origin: geoPlaceSchema,
  destinations: z.array(destinationCandidateSchema).max(20),
});

export type SearchPlacesInput = z.infer<typeof searchPlacesInputSchema>;
export type TripRouteInput = z.infer<typeof tripRouteInputSchema>;
export type DestinationMetricsInput = z.infer<typeof destinationMetricsInputSchema>;
