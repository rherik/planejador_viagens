import test from "node:test";
import assert from "node:assert/strict";
import { createVehicleFuelLookup } from "./vehicle-fuel-research.server.ts";
import { lookupVehicleSpecs } from "./vehicle-fuel-ai.server.ts";

// Synthetic catalog fixture: not a documented real-world vehicle.
test("an unverified built-in catalog vehicle never auto-applies", async () => {
  const service = createVehicleFuelLookup({ fetchImpl: async () => { throw new Error("No network without a key"); } });
  await assert.rejects(service.vehicle({ vehicleName: "Yamaha NMAX 160 ABS", year: 2026, vehicleClass: "motorcycle", fuelType: "gasoline" }), /configurada/);
});

test("uses only an exact, schema-validated catalog entry before paid research", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ catalogEntries: [specs], fetchImpl: async () => { calls++; return response(specs); } });
  assert.equal((await service.vehicle(input)).tankLiters, 56);
  assert.equal(calls, 0);
  await assert.rejects(service.vehicle({ ...input, year: 2023 }), /configurada/);
  assert.equal(calls, 0);
});

const now = () => new Date("2026-12-15T15:00:00Z");
const input = { vehicleName: "Honda Civic EXL 2.0", year: 2022, vehicleClass: "car" as const, fuelType: "gasoline" as const };
const specs = { ...input, tankLiters: 56, consumptionKmPerL: 13, reserveLiters: null as number | null, reserveSourceUrl: null as string | null, sourceName: "Ficha do fabricante / PBEV", sourceUrl: "https://www.honda.com.br/automoveis", tankSourceUrl: "https://www.honda.com.br/automoveis", consumptionSourceUrl: "https://www.gov.br/inmetro/pt-br/assuntos/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem", note: "Exemplo fictício de teste, não especificação real." };

test("preserves a documented reserve and keeps unknown reserve explicitly manual", async () => {
  const official = { ...specs, reserveLiters: 7, reserveSourceUrl: "https://www.honda.com.br/automoveis/manual/civic-exl-2022" };
  const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => response(official) });
  assert.equal((await service.vehicle(input)).reserveLiters, 7);
  const partial = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => response(specs) });
  assert.equal((await partial.vehicle(input)).reserveLiters, null);
});

test("rejects reserve without its matching official source or a source without reserve", async () => {
  for (const patch of [
    { reserveLiters: 7, reserveSourceUrl: null },
    { reserveLiters: null, reserveSourceUrl: "https://www.honda.com.br/automoveis/manual/civic-exl-2022" },
    { reserveLiters: 7, reserveSourceUrl: "https://blog.example/civic" },
    { reserveLiters: 7, reserveSourceUrl: "https://www.yamaha-motor.com.br/nmax-2022" },
    { reserveLiters: 60, reserveSourceUrl: "https://www.honda.com.br/automoveis/manual/civic-exl-2022" },
  ]) {
    const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => response({ ...specs, ...patch }) });
    await assert.rejects(service.vehicle(input), /dados oficiais compatíveis/);
  }
});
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

test("honors configured GPT-OSS 120B then falls back once to GPT-OSS 20B", async () => {
  const models: string[] = [];
  const service = createVehicleFuelLookup({ apiKey: "test", model: "openai/gpt-oss-120b", catalogEntries: [], fetchImpl: async (_url, init) => {
    models.push(JSON.parse(String(init?.body)).model);
    return models.length === 1 ? new Response("unavailable", { status: 503 }) : response(specs);
  } });
  assert.equal((await service.vehicle(input)).tankLiters, 56);
  assert.deepEqual(models, ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
});

test("rejects mismatched first response before accepting compatible fallback", async () => {
  const models: string[] = [];
  const service = createVehicleFuelLookup({ apiKey: "test", catalogEntries: [], fetchImpl: async (_url, init) => {
    models.push(JSON.parse(String(init?.body)).model);
    return response(models.length === 1 ? { ...specs, year: 2023 } : specs);
  } });
  assert.equal((await service.vehicle(input)).year, 2022);
  assert.deepEqual(models, ["openai/gpt-oss-20b", "openai/gpt-oss-120b"]);
});

test("preserves time for configured Gemini when both Groq searches time out", async () => {
  const calls: string[] = [];
  const service = createVehicleFuelLookup({ apiKey: "groq-test", geminiApiKey: "gemini-test", catalogEntries: [], researchTimeoutMs: 240,
    fetchImpl: async (url, init) => {
      if (String(url).includes("api.groq.com")) {
        calls.push(JSON.parse(String(init?.body)).model);
        return new Promise<Response>((_resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("simulated unresponsive provider")), 350);
          init?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new Error("simulated timeout")); }, { once: true });
        });
      }
      calls.push("gemini");
      return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(specs) }] },
        groundingMetadata: { groundingChunks: [{ web: { uri: specs.sourceUrl } }] } }] }));
    },
  });
  assert.equal((await service.vehicle(input)).tankLiters, specs.tankLiters);
  assert.deepEqual(calls, ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "gemini"]);
});

test("total deadline stops retries even when first request hangs", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ apiKey: "test", catalogEntries: [], researchTimeoutMs: 20, fetchImpl: async (_url, init) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("mock request did not abort")), 100);
      init?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new Error("mock aborted")); }, { once: true });
    });
  } });
  await assert.rejects(service.vehicle(input), /dados oficiais compatíveis/);
  // A spare millisecond can permit the second model; never a third attempt.
  assert.ok(calls >= 1 && calls <= 2);
});

test("does not accept a late valid response after the total deadline", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ apiKey: "test", catalogEntries: [], researchTimeoutMs: 15, fetchImpl: async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 45));
    return response(specs);
  } });
  await assert.rejects(service.vehicle(input), /dados oficiais compatíveis/);
  assert.equal(calls, 1);
});

test("parses a fenced JSON object after a preamble without losing braces inside strings", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test", catalogEntries: [], fetchImpl: async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: `Resultado da pesquisa:\n\u0060\u0060\u0060json\n${JSON.stringify({ ...specs, note: "Tanque {confira} no manual." })}\n\u0060\u0060\u0060\nFim.` } }] })) });
  assert.equal((await service.vehicle(input)).note, "Tanque {confira} no manual.");
});

test("labels a secondary value source as secondary in the vehicle suggestion", async () => {
  const article = "https://quatrorodas.abril.com.br/testes/consumo-civic";
  const service = createVehicleFuelLookup({ apiKey: "test", catalogEntries: [], fetchImpl: async () => response({
    ...specs, consumptionSourceUrl: article, sourceName: "Ficha do fabricante / PBEV",
  }) });
  const result = await service.vehicle(input);
  assert.equal(result.consumptionSourceUrl, article);
  assert.match(result.note, /fonte secundária/i);
  assert.doesNotMatch(result.sourceName, /PBEV/i);
});

test("refuses a different year or fuel and unsupported official claims", async () => {
  for (const patch of [{ year: 2023 }, { vehicleClass: "motorcycle" }, { vehicleName: "Honda Civic LX 2.0" }, { fuelType: "ethanol" }, { tankSourceUrl: "https://blog.example/manual" }]) {
    const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => response({ ...specs, ...patch }) });
    await assert.rejects(service.vehicle(input));
  }
});

test("server lookup returns ok:false with a safe message, not a success-shaped HTTP result", async () => {
  const result = await lookupVehicleSpecs({ ...input, year: 2040 });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /pesquisa|manual/i);
});

test("unconfigured research does not perform network traffic", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ fetchImpl: async () => { calls++; return response(specs); } });
  await assert.rejects(service.vehicle(input), /configurada/);
  assert.equal(calls, 0);
});

test("retries an invalid fuel result before accepting a valid station sample", async () => {
  let calls = 0;
  const service = createVehicleFuelLookup({ apiKey: "test", now, fetchImpl: async () => {
    calls++;
    return response(calls === 1 ? { fuelType: "ethanol", stations: [station], note: "Outro combustível." } :
      { fuelType: "gasoline", stations: [station], note: "Amostra de teste." });
  } });
  const result = await service.fuel(fuelInput);
  assert.equal(result.averagePriceBRL, 6);
  assert.equal(calls, 2);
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
  // Both approved Groq models, then separately configured Gemini.
  assert.equal(calls.length, 3);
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

test("unauthorized Groq research gives a safe actionable message instead of a generic 200 transport result", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test-not-a-real-key", fetchImpl: async () => new Response("redacted provider body", {status:403}) });
  await assert.rejects(service.vehicle(input), (error: unknown) => {
    assert.match(String(error), /Groq.*403|403.*Groq/);
    assert.doesNotMatch(String(error), /redacted provider body|test-not-a-real-key/);
    return true;
  });
});

test("provider bodies and schema dumps do not escape into user-facing errors", async () => {
  const service = createVehicleFuelLookup({ apiKey: "test", fetchImpl: async () => new Response("secret provider body", { status: 500 }) });
  await assert.rejects(service.vehicle(input), (error: unknown) => {
    assert.doesNotMatch(String(error), /secret provider body|test-not-a-real-key/);
    return true;
  });
});
