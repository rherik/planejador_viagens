// Run against npm run dev: node --test src/components/trip-route-map.browser.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:8080";

/** @param {import("node:test").TestContext} t */
async function setup(t, /** @type {{width:number,height:number}} */ viewport) {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport });
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/__route_map_fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;
      await import('/src/styles.css');
      const source = await (await fetch('/src/components/trip-route-map.tsx')).text();
      const reactUrl = source.split('"').find(part => part.includes('/deps/react.js?'));
      const React = (await import(reactUrl)).default;
      const {createRoot} = (await import('/node_modules/.vite/deps/react-dom_client.js')).default;
      const leafletUrl = source.match(/\\/node_modules\\/\\.vite\\/deps\\/leaflet\\.js\\?[^']+/)?.[0];
      const L = (await import(leafletUrl)).default;
      const invalidate = L.Map.prototype.invalidateSize;
      window.fixtureInvalidates = 0;
      L.Map.prototype.invalidateSize = function(...args) { window.fixtureInvalidates++; return invalidate.apply(this,args); };
      const {TripRouteMap} = await import('/src/components/trip-route-map.tsx');
      const root = createRoot(document.getElementById('root'));
      window.fixtureUnmount = () => root.unmount();
      root.render(React.createElement(TripRouteMap, {
        origin:{label:'Origem fixture',lat:-22,lon:-44},destination:{label:'Destino fixture',lat:-21,lon:-43},waypoints:[],
        geometry:[{lat:-22,lon:-44},{lat:-21,lon:-43}]
      }));
    </script></body></html>`,
    }),
  );
  await page.goto(`${base}/__route_map_fixture`);
  t.after(() => assert.deepEqual(errors, [], "No uncaught browser errors"));
  return page;
}

test("fullscreen keeps keyboard focus inside the map dialog", async (t) => {
  const page = await setup(t, { width: 390, height: 844 });
  await page.getByRole("button", { name: "Ver mapa em tela cheia" }).click();
  const dialog = page.getByRole("dialog", { name: "Mapa da rota em tela cheia" });
  await dialog.locator(".leaflet-control-zoom-in").waitFor();
  const focusables = dialog.locator("a[href], button:not([disabled])");
  const last = focusables.last();
  await last.focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await focusables.first().evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(await last.evaluate((element) => element === document.activeElement), true);
});

test("map redraws after fullscreen remount and invalidates on resize", async (t) => {
  const page = await setup(t, { width: 1280, height: 900 });
  const opener = page.getByRole("button", { name: "Ver mapa em tela cheia" });
  await page.locator("#root .leaflet-overlay-pane path").first().waitFor();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Mapa da rota em tela cheia" });
  await dialog.locator(".leaflet-overlay-pane path").first().waitFor();
  assert.ok((await dialog.locator(".leaflet-overlay-pane path").count()) >= 3);
  await page.waitForFunction(() => Reflect.get(window, "fixtureInvalidates") > 0);
  const before = await page.evaluate(() => Reflect.get(window, "fixtureInvalidates"));
  await page.setViewportSize({ width: 900, height: 700 });
  await page.waitForFunction(
    (previous) => Reflect.get(window, "fixtureInvalidates") > previous,
    before,
  );
  await dialog.getByRole("button", { name: "Sair da tela cheia" }).click();
  await page.locator("#root .leaflet-overlay-pane path").first().waitFor();
  assert.equal(await page.locator("#root .leaflet-control-zoom-in").count(), 1);
});

test("unmount while fullscreen restores body scroll", async (t) => {
  const page = await setup(t, { width: 390, height: 844 });
  await page.evaluate(() => {
    document.body.style.overflow = "auto";
  });
  await page.getByRole("button", { name: "Ver mapa em tela cheia" }).click();
  await page.evaluate(() => Reflect.get(window, "fixtureUnmount")());
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.evaluate(() => document.body.style.overflow), "auto");
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
]) {
  test(`map fullscreen opens, Escape closes and restores focus (${viewport.width}px)`, async (t) => {
    const page = await setup(t, viewport);
    const opener = page.getByRole("button", { name: "Ver mapa em tela cheia" });
    await opener.waitFor();
    await page.evaluate(() => {
      document.body.style.overflow = "auto";
    });
    await opener.click();
    const close = page.getByRole("button", { name: "Sair da tela cheia" });
    await close.waitFor();
    assert.equal(await close.evaluate((element) => element === document.activeElement), true);
    assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
    const overlay = close.locator("xpath=../..");
    const box = await overlay.boundingBox();
    assert.ok(
      box &&
        box.x === 0 &&
        box.y === 0 &&
        box.width === viewport.width &&
        box.height === viewport.height,
      "Overlay fills viewport",
    );
    assert.equal(await overlay.evaluate((element) => getComputedStyle(element).zIndex), "40");
    await page.keyboard.press("Escape");
    await close.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.body.style.overflow), "auto");
    assert.equal(await opener.evaluate((element) => element === document.activeElement), true);
  });
}
