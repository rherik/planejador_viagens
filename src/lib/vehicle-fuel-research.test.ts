import test from "node:test";
import assert from "node:assert/strict";
import { createVehicleFuelLookup } from "./vehicle-fuel-research.server.ts";

const now = () => new Date("2026-12-15T15:00:00Z");
const input = { vehicleName: "Honda Civic EXL 2.0", year: 2022, vehicleClass: "car" as const, fuelType: "gasoline" as const };
const specs = { ...input, tankLiters: 56, consumptionKmPerL: 13, sourceName: "Ficha do fabricante / PBEV", sourceUrl: "https://www.honda.com.br/automoveis", tankSourceUrl: "https://www.honda.com.br/automoveis", consumptionSourceUrl: "https://www.gov.br/inmetro/pt-br/assuntos/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem", note: "Exemplo fictício de teste, não especificação real." };
const fuelInput = {
  origin: { label: "Origem", lat: -22.9, lon: -43.2 }, destination: { label: "Destino", lat: -22, lon: -43 },
  fuelType: "gasoline" as const, distanceKm: 190, routeSummary: "Via ponto intermediário",
  geometry: [{ lat: -22.9, lon: -43.2 }, { lat: -22.5, lon: -44 }, { lat: -22, lon: -43 }],
};
const station = { name: "Posto fictício A", location: "Local de teste", lat: -22.5, lon: -44, priceBRL: 6, sampledAt: "2026-12-14", sourceUrl: "https://www.gov.br/anp/pt-br/assuntos/precos" };
const response = (value: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }));

test("forces server-side browser search using a supported model without structured output mode", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test-not-a-real-key", model: "unsupported-model", now,
    fetchImpl: async (url, init) => {
      assert.equal(String(url), "https://api.groq.com/openai/v1/chat/completions");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, "openai/gpt-oss-20b");
      assert.equal(body.tool_choice, "required");
      assert.deepEqual(body.tools, [{ type: "browser_search" }]);
      assert.equal(body.response_format, undefined);
      assert.match(body.messages[1].content, /2022/);
      assert.match(body.messages[1].content, /gasoline/);
      return response(specs);
    },
  });
  assert.equal((await service.vehicle(input)).tankLiters, 56);
});

test("refuses a different year or fuel and unsupported official claims", async () => {
  for (const patch of [{ year: 2023 }, { fuelType: "ethanol" }, { tankSourceUrl: "https://blog.example/manual" }]) {
    const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => response({ ...specs, ...patch }) });
    await assert.rejects(service.vehicle(input));
  }
});

test("unconfigured research does not perform network traffic", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ fetchImpl: async () => { calls++; return response(specs); } });
  await assert.rejects(service.vehicle(input), /configurada/);
  assert.equal(calls, 0);
});

test("computes average from recent unique stations near the actual route, not the model's mean or straight-line endpoints", async () => {
  const stations = [station, { ...station }, { ...station, name: "Posto fictício B", lat: -22.501, priceBRL: 8 },
    { ...station, name: "Longe do desvio", lat: -22.45, lon: -43.1, priceBRL: 2 },
    { ...station, name: "Preço antigo", lat: -22.503, priceBRL: 1, sampledAt: "2026-10-10" },
    { ...station, name: "Preço futuro", lat: -22.504, priceBRL: 1, sampledAt: "2026-12-16" }];
  const service = createVehicleFuelLookup({ apiKey: "test", now, fetchImpl: async () => response({ stations, fuelType: "gasoline", note: "Fixture fictícia, não cotação real." }) });
  const result = await service.fuel(fuelInput);
  assert.equal(result.averagePriceBRL, 7);
  assert.equal(result.stations.length, 2);
  assert.equal(result.sampledAt, "2026-12-14");
});

test("deduplicates renamed station aliases and uses their latest observed price", async () => {
  const stations = [{ ...station, name: "Posto Alfa", priceBRL: 2, sampledAt: "2026-12-10" },
    { ...station, name: "Posto Alfa LTDA", priceBRL: 6, sampledAt: "2026-12-14" },
    { ...station, name: "Posto Beta", lat: -22.501, priceBRL: 12 }];
  const service = createVehicleFuelLookup({ apiKey: "test", now, fetchImpl: async () => response({ stations, fuelType: "gasoline", note: "Fixture." }) });
  const result = await service.fuel(fuelInput);
  assert.equal(result.averagePriceBRL, 9);
  assert.equal(result.stations.length, 2);
});

test("mandatory no-live-price disclaimer survives a 600-character model note", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test", now, fetchImpl: async () => response({ stations: [station], fuelType: "gasoline", note: "x".repeat(600) }) });
  const result = await service.fuel(fuelInput);
  assert.ok(result.note.length <= 600);
  assert.match(result.note, /não cotação em tempo real/);
  assert.match(result.note, /não garante acesso/);
});

test("no fresh corridor station is an unavailable result, never a fabricated fallback price", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test", now, fetchImpl: async () => response({ stations: [{ ...station, lat: -10 }], fuelType: "gasoline", note: "Fora da rota." }) });
  await assert.rejects(service.fuel(fuelInput), /postos|preços/);
});

test("falls back to Gemini grounded search for route fuel when Groq fails", async () => {
  const calls: string[] = [];
  const service = createVehicleFuelLookup({ apiKey: "groq-test", geminiApiKey: "gemini-test", now,
    fetchImpl: async (url, init) => {
      calls.push(String(url));
      if (String(url).includes("api.groq.com")) return new Response("upstream unavailable", {status:503});
      assert.match(String(url), /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3-flash-preview:generateContent/);
      assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "gemini-test");
      const body = JSON.parse(String(init?.body));
      assert.deepEqual(body.tools, [{google_search:{}}]);
      return new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({fuelType:"gasoline",stations:[station],note:"Pesquisa fixture, não preço real."})}]},groundingMetadata:{groundingChunks:[{web:{uri:station.sourceUrl}}]}}]}));
    },
  });
  const result = await service.fuel(fuelInput);
  assert.equal(result.averagePriceBRL, 6);
  assert.equal(result.stations.length, 1);
  assert.equal(calls.length, 2);
});

test("does not accept ungrounded Gemini prices as observed stations", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({geminiApiKey:"gemini-test", now, fetchImpl: async () => {
    calls++;
    return new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({fuelType:"gasoline",stations:[station],note:"Fictício"})}]}}]}));
  }});
  await assert.rejects(service.fuel(fuelInput), /pesquisa|postos|preços/);
  assert.equal(calls, 1);
});

test("provider bodies and schema dumps do not escape into user-facing errors", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => new Response("secret provider body", { status: 500 }) });
  await assert.rejects(service.vehicle(input), (error: unknown) => {
    assert.doesNotMatch(String(error), /secret provider body|test-not-a-real-key/);
    return true;
  });
});
