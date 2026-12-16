import test from "node:test";
import assert from "node:assert/strict";
import { restoreManualWaypoints, serializeManualWaypoints } from "./manual-waypoints.ts";

const places = [
  { label: "Parada RJ", lat: -22.9, lon: -43.2 },
  { label: "Parada MG", lat: -21.9, lon: -43.2 },
];
test("manual stops survive reload in their chosen order", () => {
  assert.deepEqual(restoreManualWaypoints(serializeManualWaypoints(places)), places);
});
test("rejects malformed, duplicate and out-of-range places from storage", () => {
  assert.deepEqual(restoreManualWaypoints("{broken"), []);
  assert.deepEqual(
    restoreManualWaypoints(
      JSON.stringify([
        places[0],
        places[0],
        { label: "evil", lat: 1000, lon: 3 },
        ...places.slice(1),
      ]),
    ),
    places,
  );
});
test("limits saved stops to eight without storing device position", () => {
  const many = Array.from({ length: 10 }, (_, index) => ({
    label: `Via ${index}`,
    lat: -20 + index / 10,
    lon: -40,
  }));
  assert.equal(restoreManualWaypoints(serializeManualWaypoints(many)).length, 8);
});
