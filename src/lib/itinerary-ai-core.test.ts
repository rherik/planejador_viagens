import assert from "node:assert/strict";
import test from "node:test";
import { createInMemoryRateLimiter, generateItineraryWithFallback } from "./itinerary-ai-core.ts";

const input = {
  route: {
    origin: "Rio de Janeiro",
    destination: "Brasília",
    distanceKm: 1160,
    departureAt: "2027-01-03T06:00",
    minimumArrivalAt: "2027-01-03T22:00",
    plannedArrivalAt: "2027-01-04T08:00",
    daylightOnly: true,
  },
  availableStops: [
    { id: "rio", name: "Rio de Janeiro", km: 0, kinds: ["start"] },
    { id: "curvelo", name: "Curvelo", km: 640, kinds: ["sleep", "fuel"] },
    { id: "bsb", name: "Brasília", km: 1160, kinds: ["arrive"] },
  ],
  mandatoryStopIds: ["rio", "curvelo", "bsb"],
  excludedStopIds: [],
  preferredOvernightStopId: "curvelo",
  packingItems: ["capa de chuva", "spray para pneu"],
  preferences: "Evitar condução à noite e fazer poucas paradas.",
  vehicle: {
    name: "Honda Civic (simulação)",
    vehicleClass: "car",
    fuelType: "gasoline",
    consumptionKmPerL: 10,
    tankLiters: 50,
    usableLiters: 45,
    fuelPricePerL: 6.4,
  },
};

function providerResponse(content: unknown) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

const validOutput = {
  summary: "Saia cedo e pernoite em Curvelo para evitar condução à noite.",
  stopIds: ["rio", "curvelo", "bsb"],
  overnightStopId: "curvelo",
  packingSuggestions: ["kit básico de ferramentas"],
  warnings: ["Confirme clima e hospedagem antes de sair."],
};

test("uses Groq first and returns its validated itinerary", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const result = await generateItineraryWithFallback(
    input,
    { GROQ_API_KEY: "groq-test", GROQ_MODEL: "qwen-test", LOCAL_LLM_API_KEY: "local-test" },
    async (url, init) => {
      calls.push({ url: String(url), init });
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer groq-test");
      return providerResponse(validOutput);
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.provider, "groq");
  assert.deepEqual(result.itinerary.stopIds, ["rio", "curvelo", "bsb"]);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /api\.groq\.com\/openai\/v1\/chat\/completions/);
});

test("defaults to a supported Groq model when no model is configured", async () => {
  let requestedModel: string | undefined;
  const result = await generateItineraryWithFallback(
    input,
    { GROQ_API_KEY: "groq-test" },
    async (_url, init) => {
      const payload = JSON.parse(String(init?.body)) as { model?: string };
      requestedModel = payload.model;
      return providerResponse(validOutput);
    },
  );

  assert.equal(result.ok, true);
  assert.equal(requestedModel, "openai/gpt-oss-20b");
});

test("falls back to Gemini when Groq fails and keeps the validated itinerary", async () => {
  const calls: string[] = [];
  const result = await generateItineraryWithFallback(input,
    {GROQ_API_KEY:"groq-test",GEMINI_API_KEY:"gemini-test",localFallbackEnabled:false},
    async (url, init) => {
      calls.push(String(url));
      if (String(url).includes("api.groq.com")) return new Response("unavailable",{status:503});
      assert.match(String(url), /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3-flash-preview:generateContent/);
      assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "gemini-test");
      const body = JSON.parse(String(init?.body));
      assert.ok(body.contents[0].parts[0].text.includes("availableStops"));
      return new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(validOutput)}]}}]}));
    });
  assert.equal(result.ok, true);
  assert.equal(result.provider, "gemini");
  assert.equal(result.usedFallback, true);
  assert.deepEqual(result.itinerary.stopIds, validOutput.stopIds);
  assert.equal(calls.length, 2);
});

test("Gemini alone works on a deployment without Groq or a local server", async () => {
  const result = await generateItineraryWithFallback(input,
    {GEMINI_API_KEY:"gemini-test",localFallbackEnabled:false},
    async () => new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(validOutput)}]}}]})));
  assert.equal(result.ok, true);
  assert.equal(result.provider, "gemini");
  assert.equal(result.usedFallback, false);
});

test("falls back once to the local model when Groq is unavailable", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const result = await generateItineraryWithFallback(
    input,
    { GROQ_API_KEY: "groq-test", LOCAL_LLM_API_KEY: "local-test", LOCAL_LLM_MODEL: "auto" },
    async (url, init) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("api.groq.com"))
        return new Response("rate limited", { status: 429 });
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer local-test");
      return providerResponse(validOutput);
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.provider, "local");
  assert.equal(result.usedFallback, true);
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /127\.0\.0\.1:3002\/v1\/chat\/completions/);
});

test("does not attempt the personal local model when fallback is disabled", async () => {
  const calls: string[] = [];
  const result = await generateItineraryWithFallback(
    input,
    {
      GROQ_API_KEY: "groq-test",
      LOCAL_LLM_API_KEY: "local-test",
      localFallbackEnabled: false,
    },
    async (url) => {
      calls.push(String(url));
      return new Response("unavailable", { status: 503 });
    },
  );

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
  assert.match(result.message, /modelo local.*indisponível nesta implantação/i);
  assert.doesNotMatch(JSON.stringify(result), /local-test|groq-test/);
});

test("rejects model-generated stop IDs outside the provided route", async () => {
  const calls: string[] = [];
  const result = await generateItineraryWithFallback(
    input,
    { GROQ_API_KEY: "groq-test", LOCAL_LLM_API_KEY: "local-test" },
    async (url) => {
      calls.push(String(url));
      return providerResponse({ ...validOutput, stopIds: ["rio", "outside-route", "bsb"] });
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "AI_UNAVAILABLE");
  assert.equal(calls.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /groq-test|local-test/);
});

test("rejects a user-excluded waypoint even when the model returns its valid ID", async () => {
  const inputWithExcludedStop = {
    ...input,
    availableStops: [
      input.availableStops[0],
      input.availableStops[1],
      { id: "paracatu", name: "Paracatu", km: 910, kinds: ["sleep"] },
      input.availableStops[2],
    ],
    excludedStopIds: ["paracatu"],
  };
  const outputWithExcludedStop = {
    ...validOutput,
    stopIds: ["rio", "curvelo", "paracatu", "bsb"],
  };
  const result = await generateItineraryWithFallback(
    inputWithExcludedStop,
    { GROQ_API_KEY: "groq-test", LOCAL_LLM_API_KEY: "local-test" },
    async () => providerResponse(outputWithExcludedStop),
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "AI_UNAVAILABLE");
});

test("reports a friendly unavailable result when no provider works", async () => {
  let calls = 0;
  const result = await generateItineraryWithFallback(
    input,
    { GROQ_API_KEY: "groq-test", LOCAL_LLM_API_KEY: "local-test" },
    async () => {
      calls += 1;
      throw new Error("socket failure");
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "AI_UNAVAILABLE");
  assert.match(result.message, /roteiro atual foi mantido/i);
  assert.equal(calls, 2);
  assert.doesNotMatch(JSON.stringify(result), /groq-test|local-test|socket failure/);
});

test("validates arbitrary trip endpoints instead of requiring Rio and Brasília IDs", async () => {
  const flexibleInput = {
    ...input,
    route: { ...input.route, origin: "Origem escolhida", destination: "Destino escolhido", distanceKm: 240 },
    availableStops: [
      { id: "origin", name: "Origem escolhida", km: 0, kinds: ["start"] },
      { id: "via", name: "Parada escolhida", km: 120, kinds: ["fuel", "sleep"] },
      { id: "destination", name: "Destino escolhido", km: 240, kinds: ["arrive"] },
    ],
    mandatoryStopIds: ["origin", "destination"],
    preferredOvernightStopId: null,
  };
  const output = {
    summary: "A parada intermediária permite dividir a viagem.",
    stopIds: ["origin", "via", "destination"],
    overnightStopId: "via",
    packingSuggestions: [],
    warnings: [],
  };
  const result = await generateItineraryWithFallback(
    flexibleInput,
    { GROQ_API_KEY: "groq-test" },
    async () => providerResponse(output),
  );

  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.itinerary.stopIds, ["origin", "via", "destination"]);
});

test("does not call providers when neither key is configured", async () => {
  let calls = 0;
  const result = await generateItineraryWithFallback(input, {}, async () => {
    calls += 1;
    return providerResponse(validOutput);
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "AI_UNAVAILABLE");
  assert.equal(calls, 0);
});

test("rate limiter blocks excess requests until the window expires", () => {
  const allow = createInMemoryRateLimiter(2, 1000);
  assert.equal(allow(1000), true);
  assert.equal(allow(1500), true);
  assert.equal(allow(1600), false);
  assert.equal(allow(2001), true);
});

test("lets the AI choose only a registered overnight city when the user leaves it open", async () => {
  const flexibleInput = {
    ...input,
    mandatoryStopIds: ["rio", "bsb"],
    preferredOvernightStopId: null,
  };
  const output = { ...validOutput, stopIds: ["rio", "curvelo", "bsb"], overnightStopId: "curvelo" };
  const result = await generateItineraryWithFallback(
    flexibleInput,
    { GROQ_API_KEY: "groq-test" },
    async () => providerResponse(output),
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.itinerary.overnightStopId, "curvelo");
});
