import assert from "node:assert/strict";
import test from "node:test";
import { createRouteService } from "./route-service.server.ts";

const origin = { label: "Minha localização", lat: -22.91, lon: -43.17 };
const destination = { label: "Paraty, RJ", lat: -23.22, lon: -44.71 };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("reverse geocoding returns an explicit locality while preserving exact device coordinates", async () => {
  let calls = 0;
  const service = createRouteService({
    now: () => 10_000,
    sleep: async () => {},
    fetchImpl: async (input) => {
      calls++;
      const url = new URL(String(input));
      assert.equal(url.pathname, "/reverse");
      assert.equal(url.searchParams.get("zoom"), "14");
      return jsonResponse({ address: { suburb: "Tijuca", city: "Rio de Janeiro", state: "Rio de Janeiro", country: "Brasil" } });
    },
  });
  const first = await service.reverseGeocode(-22.912345, -43.234567);
  assert.equal(first.label, "Tijuca, Rio de Janeiro, Brasil");
  assert.equal(first.lat, -22.912345);
  const second = await service.reverseGeocode(-22.912345, -43.234567);
  assert.equal(second.lat, -22.912345);
  assert.equal(second.label, first.label);
  assert.equal(calls, 1);
});

test("reverse geocoding does not share locality labels across distinct coordinates", async () => {
  let calls = 0;
  const service = createRouteService({ sleep: async () => {}, fetchImpl: async () => {
    calls++;
    return jsonResponse({ address: { city: calls === 1 ? "Cidade A" : "Cidade B", country: "Brasil" } });
  } });
  assert.match((await service.reverseGeocode(-22.912345, -43.234567)).label, /Cidade A/);
  assert.match((await service.reverseGeocode(-22.912346, -43.234568)).label, /Cidade B/);
});

test("simultaneous identical GPS lookups share one external request", async () => {
  let calls = 0;
  const service = createRouteService({ sleep: async () => {}, fetchImpl: async () => {
    calls++;
    return jsonResponse({ address: { city: "Rio de Janeiro", country: "Brasil" } });
  } });
  const results = await Promise.all(Array.from({ length: 8 }, () => service.reverseGeocode(-22.9, -43.2)));
  assert.equal(results.length, 8);
  assert.equal(calls, 1);
});

test("reverse geocoding rejects missing locality or invalid GPS without inventing a city", async () => {
  let calls = 0;
  const service = createRouteService({ fetchImpl: async () => { calls++; return jsonResponse({ error: "Unable to geocode" }); } });
  await assert.rejects(service.reverseGeocode(NaN, -43));
  assert.equal(calls, 0);
  await assert.rejects(service.reverseGeocode(-22, -43));
});

test("manual geocoding maps Nominatim results and caches the normalized query", async () => {
  let calls = 0;
  const service = createRouteService({
    env: { GEOCODER_BASE_URL: "https://geo.example" },
    fetchImpl: async (input) => {
      calls += 1;
      assert.match(String(input), /format=jsonv2/);
      return jsonResponse([{ display_name: "Paraty, Rio de Janeiro, Brasil", lat: "-23.22", lon: "-44.71" }]);
    },
    now: () => 10_000,
    sleep: async () => {},
  });

  const first = await service.searchPlaces("  Paraty, RJ ");
  const second = await service.searchPlaces("paraty, rj");

  assert.deepEqual(first, second);
  assert.equal(first[0]?.label, "Paraty, Rio de Janeiro, Brasil");
  assert.equal(first[0]?.lat, -23.22);
  assert.equal(first[0]?.lon, -44.71);
  assert.equal(calls, 1);
});

test("geocoding rejects empty or oversized manual queries without network access", async () => {
  let calls = 0;
  const service = createRouteService({
    fetchImpl: async () => {
      calls += 1;
      return jsonResponse([]);
    },
    sleep: async () => {},
  });

  await assert.rejects(service.searchPlaces("   "), /localidade/i);
  await assert.rejects(service.searchPlaces("a".repeat(201)), /localidade/i);
  assert.equal(calls, 0);
});

test("serializes concurrent public geocoding requests at least one second apart", async () => {
  let clock = 10_000;
  const startTimes: number[] = [];
  const service = createRouteService({
    fetchImpl: async (input) => {
      startTimes.push(clock);
      const query = new URL(String(input)).searchParams.get("q") ?? "place";
      return jsonResponse([{ display_name: query, lat: "-23.22", lon: "-44.71" }]);
    },
    now: () => clock,
    sleep: async (milliseconds) => {
      clock += milliseconds;
    },
  });

  await Promise.all(
    ["Paraty, RJ", "Ouro Preto, MG", "Brasília, DF"].map((query) =>
      service.searchPlaces(query),
    ),
  );

  assert.deepEqual(startTimes, [10_000, 11_100, 12_200]);
});

test("geocoding caps the warm-instance queue instead of accumulating unlimited public requests", async () => {
  const service = createRouteService({ sleep: async () => {}, fetchImpl: async () => jsonResponse([{ display_name: "Fixture", lat: -22, lon: -43 }]) });
  const results = await Promise.allSettled(Array.from({ length: 20 }, (_, index) => service.searchPlaces(`Cidade ${index}`)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 8);
  assert.equal(results.filter((result) => result.status === "rejected").length, 12);
});

test("route service converts OSRM distance, duration, and GeoJSON coordinates", async () => {
  const service = createRouteService({
    env: { ROUTING_API_BASE_URL: "https://route.example" },
    fetchImpl: async (input) => {
      assert.match(String(input), /route\/v1\/driving\/[-\d.]+,[-\d.]+;/);
      return jsonResponse({
        code: "Ok",
        routes: [
          {
            distance: 255_000,
            duration: 12_600,
            legs: [{ distance: 255_000, duration: 12_600 }],
            geometry: { coordinates: [[-43.17, -22.91], [-44.71, -23.22]] },
          },
        ],
      });
    },
  });

  const route = await service.getRoute(origin, destination);
  assert.equal(route.distanceMeters, 255_000);
  assert.equal(route.durationSeconds, 12_600);
  assert.deepEqual(route.legs, [{ distanceMeters: 255_000, durationSeconds: 12_600 }]);
  assert.deepEqual(route.geometry, [
    { lat: -22.91, lon: -43.17 },
    { lat: -23.22, lon: -44.71 },
  ]);
});

test("route service identifies its requests to the public OSRM endpoint", async () => {
  let userAgent: string | null = null;
  const service = createRouteService({
    env: { ROUTING_API_BASE_URL: "https://route.example" },
    fetchImpl: async (input, init) => {
      userAgent = new Headers(init?.headers).get("user-agent");
      assert.match(String(input), /route\/v1\/driving/);
      return jsonResponse({
        code: "Ok",
        routes: [
          {
            distance: 255_000,
            duration: 12_600,
            legs: [{ distance: 255_000, duration: 12_600 }],
            geometry: { coordinates: [[-43.17, -22.91], [-44.71, -23.22]] },
          },
        ],
      });
    },
  });

  await service.getRoute(origin, destination);
  assert.match(userAgent ?? "", /^RotaLivre\//);
});

test("route service includes intermediate user stops in road order", async () => {
  const waypoint = { label: "Belo Horizonte", lat: -19.92, lon: -43.94 };
  let requestedUrl = "";
  const service = createRouteService({
    fetchImpl: async (input) => {
      requestedUrl = String(input);
      return jsonResponse({
        code: "Ok",
        routes: [{ distance: 600_000, duration: 28_000, legs: [{ distance: 300_000, duration: 14_000 }, { distance: 300_000, duration: 14_000 }], geometry: { coordinates: [[-43.17, -22.91], [-43.94, -19.92], [-44.71, -23.22]] } }],
      });
    },
  });

  const route = await service.getRoute(origin, destination, [waypoint]);
  assert.match(requestedUrl, /-43\.17000,-22\.91000;-43\.94000,-19\.92000;-44\.71000,-23\.22000/);
  assert.deepEqual(route.legs, [
    { distanceMeters: 300_000, durationSeconds: 14_000 },
    { distanceMeters: 300_000, durationSeconds: 14_000 },
  ]);
});

test("route matrix returns null for destinations with no road route", async () => {
  const destinations = [
    {
      id: "paraty",
      name: "Paraty",
      lat: destination.lat,
      lon: destination.lon,
      category: "litoral",
      description: "Praias e centro histórico",
    },
    {
      id: "island",
      name: "Ilha remota",
      lat: -23.0,
      lon: -44.0,
      category: "natureza",
      description: "Destino sem ligação rodoviária",
    },
  ];
  const service = createRouteService({
    fetchImpl: async () =>
      jsonResponse({
        code: "Ok",
        distances: [[255_000, null]],
        durations: [[12_600, null]],
      }),
  });

  const metrics = await service.getDestinationMetrics(origin, destinations);
  assert.deepEqual(metrics.paraty, { distanceMeters: 255_000, durationSeconds: 12_600 });
  assert.equal(metrics.island, null);
});

test("provider errors do not leak request URLs or raw response bodies", async () => {
  const service = createRouteService({
    fetchImpl: async () => new Response("private provider diagnostic", { status: 503 }),
  });
  await assert.rejects(service.getRoute(origin, destination), (error: unknown) => {
    assert.match(String(error), /serviço de rotas.*indisponível/i);
    assert.doesNotMatch(String(error), /private provider diagnostic|route\.v1/);
    return true;
  });
});
