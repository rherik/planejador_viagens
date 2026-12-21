// Unmocked runtime smoke for dev and the Vercel/Nitro preview build.
// Fixed sample coordinates are QA input, not the user's actual location.
// This performs real geocoding/routing requests and can consume a research call
// if GROQ_API_KEY is configured in the server environment.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { checkedUrl } from "./browser-guard.mjs";

const base = checkedUrl(process.env.QA_BASE_URL ?? "http://127.0.0.1:8081");
const outDir = process.env.QA_OUTPUT_DIR ?? join(tmpdir(), "rota-livre-runtime-qa");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: viewport.width > 500 ? "no-preference" : "reduce", geolocation: { latitude: -22.912345, longitude: -43.234567 }, permissions: ["geolocation"] });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    const response = await page.goto(base, { waitUntil: "domcontentloaded" });
    assert.equal(response?.status(), 200);
    await page.getByRole("dialog").waitFor();
    await page.getByLabel("Ano do modelo").waitFor();
    await page.screenshot({ path: join(outDir, `modal-${viewport.width}.png`) });
    if (process.env.QA_EXPECT_UNCONFIGURED_AI === "1") {
      await page.getByRole("button", { name: "Buscar dados oficiais com IA", exact: true }).click();
      await page.getByText(/A pesquisa com IA não está configurada/).waitFor();
    }
    await page.getByRole("button", { name: "Usar minha localização", exact: true }).click();
    await page.waitForFunction(() => {
      const input = [...document.querySelectorAll("input")].find((element) => element.value.includes("Rio de Janeiro"));
      return Boolean(input);
    }, null, { timeout: 30_000 });
    const gpsLabel = await page.getByLabel("Ou pesquise a origem").inputValue();
    assert.match(gpsLabel, /Rio de Janeiro/);
    await page.getByRole("button", { name: "Fechar configurações", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.evaluate(() => {
      localStorage.setItem("rota-livre.trip-preferences.v1", JSON.stringify({
        version: 1, originMode: "manual", origin: { label: "Rio de Janeiro, RJ", lat: -22.91, lon: -43.17 },
        destination: { label: "Paraty, RJ", lat: -23.22, lon: -44.71 },
        vehicle: { name: "Veículo de teste manual", vehicleYear: 2022, vehicleClass: "car", fuelType: "gasoline", consumptionKmPerL: 10, tankLiters: 50, usableLiters: 45, fuelPricePerL: 6.4 },
        departureAt: new Date(Date.now()+2*60*60*1000).toISOString().slice(0,16), daylightOnly: true, extraMinutes: 0, autoUpdateLocation: false,
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    const navigation = page.getByRole("button", { name: "Abrir rota", exact: true });
    await navigation.waitFor({ timeout: 40_000 });
    await navigation.click();
    const maps = page.getByRole("menuitem", { name: /Google Maps/ });
    const waze = page.getByRole("menuitem", { name: /Waze/ });
    await maps.waitFor();
    assert.equal(new URL(await maps.getAttribute("href")).searchParams.get("destination"), "-23.22,-44.71");
    assert.equal(new URL(await waze.getAttribute("href")).searchParams.get("navigate"), "yes");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    await page.screenshot({ path: join(outDir, `route-${viewport.width}.png`) });
    await page.keyboard.press("Escape");
    if (process.env.QA_EXPECT_UNCONFIGURED_AI === "1") {
      await page.getByText(/Use o preço manual de planejamento/).waitFor({ timeout: 15_000 });
    }
    assert.deepEqual(errors, [], "No uncaught errors/hydration errors on the actual SSR page");
    results.push({ viewport, status: response.status(), gpsLabel, actualRoute: true, navigationLinks: true, horizontalOverflow: false, errors, screenshots: [`modal-${viewport.width}.png`, `route-${viewport.width}.png`] });
    await context.close();
  }
  writeFileSync(join(outDir, "verdict.json"), JSON.stringify({ base, results }, null, 2));
  console.log(JSON.stringify({ base, results, outDir }, null, 2));
} finally {
  await browser.close();
}
