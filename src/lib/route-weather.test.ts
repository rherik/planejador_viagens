import assert from "node:assert/strict";
import test from "node:test";
import {
  forecastWindowStatus,
  sampleRouteWeatherPoints,
  selectHourlyForecast,
} from "./route-weather.ts";
import { createWeatherService } from "./route-weather.server.ts";

const origin = { label: "Origem", lat: 0, lon: 0 };
const destination = { label: "Destino", lat: 0, lon: 4 };

test("amostra no máximo cinco pontos na geometria real, inclusive uma parada fora do eixo direto", () => {
  const points = sampleRouteWeatherPoints({
    origin,
    destination,
    viaPoints: [{ label: "Parada", lat: 2, lon: 2 }],
    geometry: [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 2 },
      { lat: 2, lon: 2 },
      { lat: 2, lon: 4 },
      { lat: 0, lon: 4 },
    ],
    departureAt: "2026-12-16T12:00:00.000Z",
    durationMinutes: 240,
  });
  assert.equal(points.length, 5);
  assert.equal(points[0].label, "Origem");
  assert.equal(points.at(-1)?.label, "Destino");
  assert.ok(points.some((point) => point.label === "Parada" && point.lat === 2 && point.lon === 2));
  assert.ok(points.every((point) => point.eta >= "2026-12-16T12:00:00.000Z"));
});

test("recusa datas fora da janela de dezesseis dias e duração que ultrapassa a janela", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(forecastWindowStatus("2026-12-16T12:00:00Z", 60, now), "available");
  assert.equal(forecastWindowStatus("2027-01-01T00:00:00Z", 60, now), "outside");
  assert.equal(forecastWindowStatus("2026-12-31T23:00:00Z", 120, now), "outside");
  assert.equal(forecastWindowStatus("2026-12-15T12:00:00Z", 60, now), "outside");
  assert.equal(forecastWindowStatus("indefinida", 60, now), "invalid");
});

test("consulta Open-Meteo em lote com até cinco coordenadas e associa o ETA de cada ponto", async () => {
  const now = Date.parse("2026-12-16T11:00:00Z");
  const points = [
    { label: "Origem", lat: -23, lon: -46, eta: "2026-12-16T12:05:00.000Z" },
    { label: "Destino", lat: -22, lon: -45, eta: "2026-12-16T14:10:00.000Z" },
  ];
  const queries: URL[] = [];
  const fetchImpl = async (input: RequestInfo | URL) => {
    queries.push(new URL(String(input)));
    return new Response(
      JSON.stringify(
        points.map(() => ({
          hourly: {
            time: [
              Date.parse("2026-12-16T12:00:00Z") / 1000,
              Date.parse("2026-12-16T14:00:00Z") / 1000,
            ],
            temperature_2m: [19, 25],
            precipitation_probability: [70, 10],
            weather_code: [61, 0],
          },
        })),
      ),
      { status: 200 },
    );
  };
  const result = await createWeatherService({
    fetchImpl: fetchImpl as typeof fetch,
    now: () => now,
  })(points);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].searchParams.get("forecast_days"), "16");
  assert.equal(queries[0].searchParams.get("timeformat"), "unixtime");
  assert.equal(queries[0].searchParams.get("timezone"), "auto");
  assert.equal(queries[0].searchParams.get("latitude"), "-23,-22");
  assert.deepEqual(
    result.map((point) => point.temperatureC),
    [19, 25],
  );
  assert.deepEqual(
    result.map((point) => point.precipitationProbability),
    [70, 10],
  );
});

test("rejeita resposta incompleta e falha de rede sem inventar dados", async () => {
  const points = [
    { label: "Origem", lat: 0, lon: 0, eta: "2026-12-16T12:00:00.000Z" },
    { label: "Destino", lat: 1, lon: 1, eta: "2026-12-16T13:00:00.000Z" },
  ];
  const now = () => Date.parse("2026-12-16T11:00:00Z");
  const invalid = createWeatherService({
    now,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify([
          {
            hourly: {
              time: [Date.parse(points[0].eta) / 1000],
              temperature_2m: [18],
              precipitation_probability: [null],
              weather_code: [0],
            },
          },
          {
            hourly: {
              time: [Date.parse(points[1].eta) / 1000],
              temperature_2m: [20],
              precipitation_probability: [10],
              weather_code: [0],
            },
          },
        ]),
      )) as typeof fetch,
  });
  await assert.rejects(invalid(points), /previsão confiável/);
  const offline = createWeatherService({
    now,
    fetchImpl: (async () => {
      throw new Error("offline");
    }) as typeof fetch,
  });
  await assert.rejects(offline(points), /previsão confiável/);
  await assert.rejects(
    invalid([{ ...points[0], eta: "2027-01-02T12:00:00.000Z" }, points[1]]),
    /16 dias/,
  );
});

test("seleciona a hora de previsão mais próxima do ETA absoluto, inclusive entre fusos", () => {
  const hourly = {
    time: [1797422400, 1797426000, 1797429600],
    temperature_2m: [18, 20, 22],
    precipitation_probability: [10, 80, 20],
    weather_code: [0, 61, 3],
  };
  const eta = new Date((1797426000 + 8 * 60) * 1000).toISOString();
  assert.deepEqual(selectHourlyForecast(hourly, eta), {
    forecastAt: new Date(1797426000 * 1000).toISOString(),
    temperatureC: 20,
    precipitationProbability: 80,
    weatherCode: 61,
  });
});
