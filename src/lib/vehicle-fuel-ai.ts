import { z } from "zod";
import type { GeoPlace } from "./trip-planning.ts";

const httpsUrl = z.string().url().max(2048).refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port &&
    /^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
    !url.hostname.endsWith(".local") && !url.hostname.endsWith(".internal");
});
// An explicit registry is safer than trusting a model to label a blog as official.
const officialDomains = [
  "gov.br", "inmetro.gov.br", "royalenfield.com", "honda.com.br", "honda.com",
  "yamaha-motor.com.br", "yamaha-motor.eu", "toyota.com.br", "toyota.com",
  "vw.com.br", "volkswagen.com.br", "fiat.com.br", "chevrolet.com.br",
  "renault.com.br", "nissan.com.br", "ford.com.br", "ford.com", "hyundai.com.br",
  "hyundai.com", "caoachery.com.br", "peugeot.com.br", "citroen.com.br",
  "jeep.com.br", "ram.com.br", "mitsubishimotors.com.br", "kia.com.br", "kia.com",
  "bmw.com.br", "bmw-motorrad.com.br", "mercedes-benz.com.br", "audi.com.br",
  "volvocars.com", "suzukiveiculos.com.br", "suzukimotos.com.br", "suzuki.com.br",
  "kawasakibrasil.com", "kawasaki.com.br", "triumphmotorcycles.com.br",
  "harley-davidson.com", "ducati.com", "ktm.com", "bajaj.com.br",
  "haojue.com.br", "daframotos.com.br", "shineray.com.br", "zontes.com.br",
];
const officialUrl = httpsUrl.refine((value) => {
  const host = new URL(value).hostname;
  return officialDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
});
// Identifiable editorial automotive sources, not manufacturer or government declarations.
const secondaryDomains = ["quatrorodas.abril.com.br"];
const vehicleSourceUrl = officialUrl.or(httpsUrl.refine((value) => {
  const host = new URL(value).hostname;
  return secondaryDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}));
export function isSecondaryVehicleSource(value: string): boolean {
  const host = new URL(value).hostname;
  return secondaryDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
// Conflicting manufacturers cannot jointly document one vehicle, even if both are official sites.
function manufacturerSource(value: string): string | null {
  const host = new URL(value).hostname;
  if (host === "gov.br" || host.endsWith(".gov.br")) return null;
  const domain = officialDomains.filter((candidate) => host === candidate || host.endsWith(`.${candidate}`))
    .sort((a, b) => b.length - a.length)[0];
  return domain ?? null;
}
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
export const geometryPointSchema = z.object({
  lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
});
const placeSchema = geometryPointSchema.extend({ label: z.string().trim().min(1).max(200) });
export const vehicleLookupInputSchema = z.object({
  vehicleName: z.string().trim().min(2).max(120),
  year: z.number().int().min(1950).max(2035),
  vehicleClass: z.enum(["car", "motorcycle"]),
  fuelType: z.enum(["gasoline", "ethanol", "diesel"]),
});
export const fuelLookupInputSchema = z.object({
  origin: placeSchema, destination: placeSchema,
  fuelType: z.enum(["gasoline", "ethanol", "diesel"]),
  distanceKm: z.number().positive().max(20_000),
  routeSummary: z.string().trim().min(1).max(1000),
  geometry: z.array(geometryPointSchema).min(2).max(2000),
});
const vehicleSpecsSchema = z.object({
  vehicleName: z.string().trim().min(1).max(120),
  year: z.number().int().min(1950).max(2035),
  // Legacy direct parser callers can omit class; research never accepts it as an identity match.
  vehicleClass: z.enum(["car", "motorcycle"]).nullable().default(null),
  tankLiters: z.number().positive().max(500).nullable(),
  consumptionKmPerL: z.number().positive().max(200).nullable(),
  reserveLiters: z.number().positive().max(500).nullable().default(null),
  reserveSourceUrl: vehicleSourceUrl.nullable().default(null),
  fuelType: z.enum(["gasoline", "ethanol", "diesel"]),
  sourceName: z.string().trim().min(1).max(160),
  sourceUrl: vehicleSourceUrl,
  tankSourceUrl: vehicleSourceUrl.nullable(),
  consumptionSourceUrl: vehicleSourceUrl.nullable(),
  note: z.string().trim().min(1).max(600),
}).refine((data) => data.tankLiters !== null || data.consumptionKmPerL !== null || data.reserveLiters !== null)
  .refine((data) => (data.tankLiters === null) === (data.tankSourceUrl === null))
  .refine((data) => (data.consumptionKmPerL === null) === (data.consumptionSourceUrl === null))
  .refine((data) => (data.reserveLiters === null) === (data.reserveSourceUrl === null))
  .refine((data) => data.reserveLiters === null || data.tankLiters === null || data.reserveLiters < data.tankLiters)
  .refine((data) => {
    const owners = [data.sourceUrl, data.tankSourceUrl, data.consumptionSourceUrl, data.reserveSourceUrl]
      .filter((url): url is string => url !== null).map(manufacturerSource).filter((owner): owner is string => owner !== null);
    return new Set(owners).size <= 1;
  });
export const fuelStationSchema = geometryPointSchema.extend({
  name: z.string().trim().min(1).max(120),
  location: z.string().trim().min(1).max(160),
  priceBRL: z.number().min(1).max(30),
  sourceUrl: httpsUrl,
  sampledAt: dateOnly,
});
const fuelEstimateSchema = z.object({
  averagePriceBRL: z.number().positive().max(100),
  fuelType: z.enum(["gasoline", "ethanol", "diesel"]),
  sampledAt: dateOnly,
  stations: z.array(fuelStationSchema).min(1).max(8),
  note: z.string().trim().min(1).max(600),
});

export type VehicleSpecsLookup = z.infer<typeof vehicleSpecsSchema>;
export type FuelPriceLookup = z.infer<typeof fuelEstimateSchema>;
export type FuelKind = FuelPriceLookup["fuelType"];
export type VehicleLookupInput = z.infer<typeof vehicleLookupInputSchema>;
export type FuelLookupInput = z.infer<typeof fuelLookupInputSchema>;

export function parseVehicleSpecs(value: unknown): VehicleSpecsLookup {
  return vehicleSpecsSchema.parse(value);
}

export function parseFuelEstimate(value: unknown): FuelPriceLookup {
  return fuelEstimateSchema.parse(value);
}

export function buildNavigationLinks(origin: GeoPlace, destination: GeoPlace, waypoints: GeoPlace[] = []) {
  const originText = `${origin.lat},${origin.lon}`;
  const destinationText = `${destination.lat},${destination.lon}`;
  const google = new URL("https://www.google.com/maps/dir/");
  google.searchParams.set("api", "1");
  google.searchParams.set("origin", originText);
  google.searchParams.set("destination", destinationText);
  google.searchParams.set("travelmode", "driving");
  const compatibleStops = waypoints.slice(0, 3);
  if (compatibleStops.length) google.searchParams.set("waypoints", compatibleStops.map((point) => `${point.lat},${point.lon}`).join("|"));
  const waze = new URL("https://www.waze.com/ul");
  waze.searchParams.set("ll", destinationText);
  waze.searchParams.set("navigate", "yes");
  return { googleMaps: google.toString(), waze: waze.toString(), omittedWaypoints: waypoints.length - compatibleStops.length };
}
