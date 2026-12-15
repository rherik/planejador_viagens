import { createServerFn } from "@tanstack/react-start";
import { fuelLookupInputSchema, vehicleLookupInputSchema } from "./vehicle-fuel-ai.ts";

export const findVehicleSpecs = createServerFn({ method: "POST" })
  .validator((input: unknown) => vehicleLookupInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { lookupVehicleSpecs } = await import("./vehicle-fuel-ai.server.ts");
    return lookupVehicleSpecs(data);
  });

export const findRouteFuelPrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => fuelLookupInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { lookupRouteFuelPrice } = await import("./vehicle-fuel-ai.server.ts");
    return lookupRouteFuelPrice(data);
  });
