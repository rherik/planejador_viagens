import test from "node:test";
import assert from "node:assert/strict";
import { vehicleIdentityError, withVehicleIdentity } from "./vehicle-identity.ts";
import type { VehicleProfile } from "./route-costs.ts";

const original: VehicleProfile = {
  name: "Himalayan 411",
  vehicleYear: 2022,
  vehicleClass: "motorcycle",
  fuelType: "gasoline",
  consumptionKmPerL: 26,
  tankLiters: 15,
  usableLiters: 13,
  fuelPricePerL: 6.4,
};

test("rejects conflicting year embedded in model name", () => {
  assert.match(vehicleIdentityError("Yamaha NMAX 2026", 2022) ?? "", /2026.*2022/);
  assert.equal(vehicleIdentityError("Yamaha NMAX 2026", 2026), null);
});

test("manufacture year may precede model year by one year, but cannot describe another vehicle generation", () => {
  assert.equal(vehicleIdentityError("Yamaha NMAX", 2026, 2025), null);
  assert.match(vehicleIdentityError("Yamaha NMAX", 2026, 2022) ?? "", /fabricação/);
});

test("changing model or model year clears old consumption and tank, preserving fuel price", () => {
  const changed = withVehicleIdentity(original, { name: "Yamaha NMAX", vehicleYear: 2026 });
  assert.equal(changed.name, "Yamaha NMAX");
  assert.equal(changed.vehicleYear, 2026);
  assert.equal(changed.fuelPricePerL, 6.4);
  assert.equal(Number.isNaN(changed.consumptionKmPerL), true);
  assert.equal(Number.isNaN(changed.tankLiters), true);
  assert.equal(Number.isNaN(changed.usableLiters), true);
  assert.deepEqual(
    withVehicleIdentity(original, { name: "Himalayan 411", vehicleYear: 2022 }),
    original,
  );
});
