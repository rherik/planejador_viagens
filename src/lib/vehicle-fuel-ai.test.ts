import test from "node:test";
import assert from "node:assert/strict";
import { buildNavigationLinks, parseVehicleSpecs, parseFuelEstimate } from "./vehicle-fuel-ai.ts";

const specs = {
  vehicleName: "Royal Enfield Himalayan 411", year: 2022,
  tankLiters: 15, consumptionKmPerL: null, fuelType: "gasoline",
  sourceName: "Manual do proprietário", sourceUrl: "https://www.royalenfield.com/br/pt/",
  tankSourceUrl: "https://www.royalenfield.com/br/pt/", consumptionSourceUrl: null,
  note: "Não foi encontrado consumo declarado oficialmente para esse ano.",
};
const station = {
  name: "Posto de teste", location: "Rio de Janeiro, RJ", lat: -22.9, lon: -43.2,
  priceBRL: 6.19, sourceUrl: "https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos",
  sampledAt: "2026-12-14",
};

test("accepts partial official vehicle specs without fabricating missing consumption", () => {
  const result = parseVehicleSpecs(specs);
  assert.equal(result.tankLiters, 15);
  assert.equal(result.consumptionKmPerL, null);
});

test("rejects official values without their own official source", () => {
  assert.throws(() => parseVehicleSpecs({ ...specs, consumptionKmPerL: 26 }));
  assert.throws(() => parseVehicleSpecs({ ...specs, tankSourceUrl: "https://example.com/manual" }));
  assert.throws(() => parseVehicleSpecs({ ...specs, tankLiters: null, tankSourceUrl: null }));
  assert.throws(() => parseVehicleSpecs({ ...specs, sourceUrl: "javascript:alert(1)" }));
});

test("accepts identifiable secondary source only when attached to the consumption value", () => {
  const article = "https://quatrorodas.abril.com.br/testes/himalayan-411-2022";
  const documented = { ...specs, sourceName: "Quatro Rodas (fonte secundária)", consumptionKmPerL: 26,
    consumptionSourceUrl: article };
  assert.equal(parseVehicleSpecs(documented).consumptionKmPerL, 26);
  assert.throws(() => parseVehicleSpecs({ ...documented, consumptionSourceUrl: null, sourceUrl: article }));
  assert.throws(() => parseVehicleSpecs({ ...documented, consumptionSourceUrl: "https://blog.example/teste" }));
});

test("fuel prices require dated and geolocated stations", () => {
  const estimate = parseFuelEstimate({
    averagePriceBRL: 6.19, fuelType: "gasoline", sampledAt: "2026-12-14",
    stations: [station], note: "Referência da pesquisa, confirme no local.",
  });
  assert.equal(estimate.stations[0].lat, -22.9);
  assert.throws(() => parseFuelEstimate({ ...estimate, stations: [{ ...station, sampledAt: "2026-02-31" }] }));
  assert.throws(() => parseFuelEstimate({ ...estimate, stations: [] }));
  assert.throws(() => parseFuelEstimate({ ...estimate, stations: [{ ...station, sourceUrl: "https://localhost/precos" }] }));
});

test("navigation exports origin, destination and at most three ordered stops for mobile compatibility", () => {
  const origin = { label: "Rio", lat: -22.9, lon: -43.2 };
  const destination = { label: "Brasília", lat: -15.8, lon: -47.9 };
  const stops = [1, 2, 3, 4].map((n) => ({ label: `Parada ${n}`, lat: -22 + n, lon: -44 }));
  const links = buildNavigationLinks(origin, destination, stops);
  const google = new URL(links.googleMaps);
  assert.equal(google.searchParams.get("origin"), "-22.9,-43.2");
  assert.equal(google.searchParams.get("destination"), "-15.8,-47.9");
  assert.equal(google.searchParams.get("waypoints"), "-21,-44|-20,-44|-19,-44");
  assert.equal(links.omittedWaypoints, 1);
  assert.equal(new URL(links.waze).searchParams.get("ll"), "-15.8,-47.9");
  assert.equal(new URL(links.waze).searchParams.get("navigate"), "yes");
});
