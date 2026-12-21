import assert from "node:assert/strict";
import test from "node:test";
import { estimateTripTiming, rankDestinations, serializeTripPreferences, restoreTripPreferences } from "./trip-planning.ts";
import { estimateRouteCosts } from "./route-costs.ts";

const car = {
  name: "Honda Civic (simulação)",
  vehicleClass: "car" as const,
  fuelType: "gasoline" as const,
  consumptionKmPerL: 10,
  tankLiters: 50,
  usableLiters: 45,
  fuelPricePerL: 6.4,
};

test("direct arrival uses router duration without stops, detours, margin or daylight wait", () => {
  const departureAt = new Date(2026, 11, 14, 15, 0);
  const estimate = estimateTripTiming({
    directDurationSeconds: 10_800,
    plannedDurationSeconds: 14_400,
    departureAt,
    daylightOnly: true,
    extraMinutes: 30,
  });
  assert.equal(estimate.minimumTravelMinutes, 180);
  assert.equal(estimate.minimumArrivalAt.getTime(), departureAt.getTime() + 180 * 60_000);
  assert.equal(estimate.drivingMinutes, 240);
  assert.equal(estimate.restStops, 1);
  assert.equal(estimate.restMinutes, 15);
  assert.equal(estimate.plannedTravelMinutes, 285);
  assert.equal(estimate.plannedArrivalAt.getDate(), 15);
  assert.equal(estimate.plannedArrivalAt.getHours(), 7);
  assert.equal(estimate.plannedArrivalAt.getMinutes(), 45);
  assert.equal(estimate.daylightWaitingMinutes, 720);
});

test("changing only the chosen route cannot change direct arrival", () => {
  const departureAt = new Date(2026, 11, 14, 8, 0);
  const direct = { directDurationSeconds: 7_200, departureAt, daylightOnly: false };
  const withoutStops = estimateTripTiming({ ...direct, plannedDurationSeconds: 7_200 });
  const viaStop = estimateTripTiming({ ...direct, plannedDurationSeconds: 18_000, extraMinutes: 60 });
  assert.equal(withoutStops.minimumArrivalAt.getTime(), viaStop.minimumArrivalAt.getTime());
  assert.equal(withoutStops.minimumTravelMinutes, viaStop.minimumTravelMinutes);
  assert.ok(viaStop.plannedArrivalAt.getTime() > withoutStops.plannedArrivalAt.getTime());
});

test("recommendations rank actual route duration and mark trips that need an overnight", () => {
  const ranked = rankDestinations({
    destinations: [
      {
        id: "far",
        name: "Destino distante",
        lat: -20,
        lon: -45,
        category: "natureza",
        description: "Escapada de estrada",
      },
      {
        id: "near",
        name: "Destino próximo",
        lat: -21,
        lon: -44,
        category: "natureza",
        description: "Viagem curta",
      },
    ],
    routeMetrics: {
      far: { distanceMeters: 720_000, durationSeconds: 36_000 },
      near: { distanceMeters: 180_000, durationSeconds: 7_200 },
    },
    averageSpeedKmH: 72,
    daylightOnly: true,
    dailyDriveLimitMinutes: 480,
  });

  assert.deepEqual(ranked.map((item) => item.id), ["near", "far"]);
  assert.equal(ranked[0]?.requiresOvernight, false);
  assert.equal(ranked[1]?.requiresOvernight, true);
});

test("device GPS coordinates are not persisted in trip preferences", () => {
  const serialized = serializeTripPreferences({
    version: 1,
    originMode: "device",
    origin: { label: "Localização atual", lat: -23.55, lon: -46.63 },
    destination: { label: "Paraty, RJ", lat: -23.22, lon: -44.71 },
    vehicle: car,
    departureAt: "2026-12-14T08:00",
    daylightOnly: true,
    extraMinutes: 120,
    autoUpdateLocation: true,
  });
  const saved = JSON.parse(serialized) as { origin: unknown; originMode: string };

  assert.equal(saved.originMode, "device");
  assert.equal(saved.origin, null);
});

test("unknown toll cost stays unknown and is not silently included as zero", () => {
  const estimate = estimateRouteCosts({
    distanceKm: 240,
    vehicle: car,
    tolls: null,
  });

  assert.equal(estimate.tollCostBRL, null);
  assert.equal(estimate.tollPlazaCount, null);
  assert.equal(estimate.totalKnownCostBRL, estimate.fuelCostBRL);
});


test("restores incomplete drafts without null numeric values or GPS coordinates", () => {
  const saved = serializeTripPreferences({ version:1, originMode:"device", origin:{label:"GPS",lat:1,lon:2}, destination:null, vehicle:{...car, vehicleYear:2022, fuelPricePerL:Number.NaN}, departureAt:"2026-12-14T08:00", daylightOnly:true, extraMinutes:0, autoUpdateLocation:true });
  const restored = restoreTripPreferences(saved);
  assert.equal(restored?.origin,null);
  assert.ok(Number.isNaN(restored?.vehicle.fuelPricePerL));
  assert.equal(restoreTripPreferences(saved.replace('"car"','"truck"')),null);
  assert.equal(restoreTripPreferences(saved.replace('2026-12-14T08:00','not a date')),null);
});
