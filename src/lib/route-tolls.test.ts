import assert from "node:assert/strict";
import test from "node:test";
import { tollEstimateForRoute } from "./route-tolls.ts";

test("uses the BR-040 toll catalog for a Rio-to-Brasília trip by coordinates", () => {
  const estimate = tollEstimateForRoute(
    { label: "Minha localização atual", lat: -22.91, lon: -43.17 },
    { label: "Brasília", lat: -15.7939, lon: -47.8828 },
    "car",
  );
  assert.equal(estimate?.plazaCount, 13);
  assert.equal(estimate?.totalBRL, 194.1);
});

test("does not apply Rio-Brasília tariffs to reverse or unrelated routes", () => {
  assert.equal(
    tollEstimateForRoute(
      { label: "Brasília", lat: -15.7939, lon: -47.8828 },
      { label: "Rio de Janeiro", lat: -22.91, lon: -43.17 },
      "car",
    ),
    null,
  );
  assert.equal(
    tollEstimateForRoute(
      { label: "São Paulo", lat: -23.55, lon: -46.63 },
      { label: "Brasília", lat: -15.7939, lon: -47.8828 },
      "car",
    ),
    null,
  );
});

test("preserves motorcycle exemption on the supported BR-040 route", () => {
  const estimate = tollEstimateForRoute(
    { label: "Rio de Janeiro", lat: -22.91, lon: -43.17 },
    { label: "Brasília", lat: -15.7939, lon: -47.8828 },
    "motorcycle",
  );
  assert.equal(estimate?.plazaCount, 13);
  assert.equal(estimate?.chargedPlazaCount, 0);
  assert.equal(estimate?.totalBRL, 0);
});
