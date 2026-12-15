// Browser-only QA. All remote research below is explicitly synthetic fixture data.
// Run against npm run dev: node --test src/components/trip-frontend.browser.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:8080";
/** @param {import("node:test").TestContext} t */
async function setup(t, viewport = { width: 1280, height: 900 }, mode = "dialog", reducedMotion = /** @type {"reduce" | "no-preference"} */ ("reduce")) {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport, reducedMotion });
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/src/lib/vehicle-fuel-lookup.ts*", route => route.fulfill({
    contentType: "application/javascript",
    body: `export const findVehicleSpecs = input => { window.fixture.calls.push(input.data); return new Promise(resolve => window.fixture.resolveSpecs = resolve); };
      export const findRouteFuelPrice = input => { window.fixture.fuelCalls.push(input.data); return new Promise(resolve => window.fixture.resolveFuel = resolve); };`,
  }));
  await page.route("**/src/lib/route-service.ts*", route => route.fulfill({
    contentType: "application/javascript",
    body: `export const calculateTripRoute = input => {window.fixture.routeCalls.push(input.data); return new Promise(resolve => window.fixture.resolveRoute = resolve);};
      export const findDestinationMetrics = async () => ({ok:false,message:'Fixture: sem recomendações remotas'});
      export const searchTripPlaces = async () => ({ok:true,places:[]});
      export const resolveTripLocation = async ({data}) => ({ok:true,place:{...data,label:'Cidade GPS fixture'}});`,
  }));
  await page.route("**/__frontend_fixture", route => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;
      await import('/src/styles.css');
      const componentSource = await (await fetch('/src/components/trip-setup-dialog.tsx')).text();
      const reactUrl = componentSource.split('"').find(part => part.includes('/deps/react.js?'));
      const React = (await import(reactUrl)).default;
      const {createRoot} = (await import('/node_modules/.vite/deps/react-dom_client.js')).default;
      const {TripSetupDialog} = await import('/src/components/trip-setup-dialog.tsx');
      window.fixture = {calls: [], fuelCalls: [], routeCalls: []};
      const {VEHICLE_PRESETS} = await import('/src/data/vehicles.ts');
      if ('${mode}' === 'app') localStorage.setItem('rota-livre.trip-preferences.v1', JSON.stringify({version:1, originMode:'manual',origin:{label:'Origem fixture',lat:-22,lon:-44},destination:{label:'Destino fixture',lat:-21,lon:-43},vehicle:VEHICLE_PRESETS['himalayan-411'],departureAt:'2026-12-16T08:00',daylightOnly:true,extraMinutes:0,autoUpdateLocation:false}));
      function Harness() { const [open, setOpen] = React.useState(true); return React.createElement(React.Fragment, null,
        React.createElement('button', {onClick: () => setOpen(true)}, 'Reabrir fixture'),
        React.createElement(TripSetupDialog, {open, initial:null, deviceLocation:null, locationMessage:null, onRequestDeviceLocation:async()=>null, onSearchPlaces:async()=>[], onSubmit:()=>{}, onOpenChange:setOpen})); }
      const Root = '${mode}' === 'app' ? (await import('/src/components/trip-app.tsx')).TripApp : Harness;
      createRoot(document.getElementById('root')).render(React.createElement(Root));
    </script></body></html>`,
  }));
  await page.goto(`${base}/__frontend_fixture`);
  try { await (mode === "app" ? page.getByRole("heading", {name:"Estimativa do veículo"}) : page.getByRole("dialog")).waitFor({timeout:10000}); } catch (error) { console.error({errors}); throw error; }
  t.after(() => assert.deepEqual(errors, [], "No uncaught browser errors"));
  return page;
}
const specsFixture = {
  ok: true,
  specs: { vehicleName:"Fixture Oficial", year:2022, fuelType:"gasoline", tankLiters:18,
    consumptionKmPerL:null, sourceName:"Fabricante fixture", sourceUrl:"https://example.com/fixture",
    tankSourceUrl:"https://example.com/fixture/tank", consumptionSourceUrl:null, note:"Fixture sintética; nenhum dado real." },
};

test("fixture: ignore vehicle response after model changes", async t => {
  const page = await setup(t);
  await page.getByRole("button", {name:"Buscar dados oficiais com IA"}).click();
  await page.getByLabel("Nome do veículo / versão").fill("Novo modelo manual");
  await page.evaluate(result => Reflect.get(window, "fixture").resolveSpecs(result), specsFixture);
  await page.waitForTimeout(200);
  assert.equal(await page.getByLabel("Nome do veículo / versão").inputValue(), "Novo modelo manual");
  assert.equal(await page.getByText("Dados encontrados:", {exact:false}).count(), 0);
});

test("fixture: partial official data retains manual consumption and explains missing fields", async t => {
  const page = await setup(t);
  await page.getByLabel("Consumo (km/L)", {exact:true}).fill("27");
  await page.getByRole("button", {name:"Buscar dados oficiais com IA"}).click();
  assert.equal(await page.evaluate(() => Reflect.get(window, "fixture").calls[0].fuelType), "gasoline");
  await page.evaluate(result => Reflect.get(window, "fixture").resolveSpecs(result), specsFixture);
  await page.getByText("Consumo oficial não encontrado", {exact:false}).waitFor();
  assert.equal(await page.getByLabel("Consumo (km/L)", {exact:true}).inputValue(), "27");
  assert.equal(await page.getByLabel("Tanque (L)", {exact:true}).inputValue(), "18");
  assert.equal(await page.getByRole("link", {name:"Fonte do tanque"}).getAttribute("href"), specsFixture.specs.tankSourceUrl);
});

test("fixture: fractional and empty years disable research", async t => {
  const page = await setup(t);
  const year = page.getByLabel("Ano de fabricação/modelo");
  await year.fill("2022.5");
  assert.equal(await page.getByRole("button", {name:"Buscar dados oficiais com IA"}).isDisabled(), true);
  await year.fill("");
  assert.equal(await page.getByRole("button", {name:"Buscar dados oficiais com IA"}).isDisabled(), true);
});

/** @param {import("playwright").Page} page */
async function resolveFixtureRoute(page) {
  await page.waitForFunction(() => Boolean(Reflect.get(window, "fixture").resolveRoute));
  await page.evaluate(() => {
    const geometry = Array.from({length:3001}, (_,index) => ({lat:-22 + index/3000,lon:-44 + index/3000}));
    Reflect.get(window, "fixture").geometry = geometry;
    Reflect.get(window, "fixture").resolveRoute({ok:true,route:{distanceMeters:150000,durationSeconds:8000,legs:[{distanceMeters:150000,durationSeconds:8000}],geometry}});
  });
  await page.waitForFunction(() => Reflect.get(window, "fixture").fuelCalls.length > 0);
}
const fuelFixture = {ok:true,estimate:{averagePriceBRL:6.5,fuelType:"gasoline",sampledAt:"2026-12-15",stations:[{name:"Posto fixture",location:"Local fixture",priceBRL:6.5,sourceUrl:"https://example.com/fixture/fuel",lat:-21.5,lon:-43.5,sampledAt:"2026-12-15"}],note:"Fixture sintética; não é pesquisa real."}};

test("fixture: fuel search samples computed geometry preserving endpoints", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  const {input,geometry} = await page.evaluate(() => ({input:Reflect.get(window, "fixture").fuelCalls[0], geometry:Reflect.get(window, "fixture").geometry}));
  assert.ok(input.geometry?.length > 2, "Use real geometry, not just endpoints");
  assert.ok(input.geometry.length <= 2000);
  assert.deepEqual(input.geometry[0], geometry[0]);
  assert.deepEqual(input.geometry.at(-1), geometry.at(-1));
});

test("fixture: fuel lookup never overwrites manual edit made in flight", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  const price = page.getByLabel("Preço estimado por litro (R$)", {exact:true});
  await price.fill("8.77");
  await page.evaluate(result => Reflect.get(window, "fixture").resolveFuel(result), fuelFixture);
  await page.waitForTimeout(250);
  assert.equal(await price.inputValue(), "8.77");
  assert.equal(await page.evaluate(() => Reflect.get(window, "fixture").fuelCalls.length), 1, "Manual edit must not trigger another lookup");
});

test("fixture: route change invalidates fuel response before next route resolves", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await page.getByRole("button", {name:/Planejar viagem para/}).first().click();
  await page.waitForFunction(() => Reflect.get(window, "fixture").routeCalls.length === 2);
  await page.evaluate(result => Reflect.get(window, "fixture").resolveFuel(result), fuelFixture);
  await page.waitForTimeout(250);
  assert.equal(await page.getByText("Posto fixture", {exact:false}).count(), 0);
  assert.notEqual(await page.getByLabel("Preço estimado por litro (R$)", {exact:true}).inputValue(), "6.5");
});

test("fixture: single external-navigation menu is keyboard accessible on mobile", async t => {
  const page = await setup(t, {width:390,height:844}, "app");
  await resolveFixtureRoute(page);
  const trigger = page.getByRole("button", {name:"Abrir rota",exact:true});
  assert.equal(await trigger.count(), 1);
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", {name:/Google Maps/}).waitFor();
  assert.match(await page.getByRole("menuitem", {name:/Waze/}).getAttribute("href") ?? "", /waze/);
  assert.equal(await page.getByText(/até 3 paradas/i).count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
});

test("fixture: failed fuel research exposes explicit retry and manual fallback", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await page.evaluate(() => Reflect.get(window, "fixture").resolveFuel({ok:false,message:"Fixture: pesquisa indisponível"}));
  await page.getByText(/Use o preço manual de planejamento/).waitFor();
  await page.getByRole("button", {name:"Tentar novamente — preços"}).click();
  await page.waitForFunction(() => Reflect.get(window, "fixture").fuelCalls.length === 2);
  await page.evaluate(result => Reflect.get(window, "fixture").resolveFuel(result), fuelFixture);
  await page.getByText("Posto fixture", {exact:false}).waitFor();
  assert.equal(await page.getByText(/não é preço ao vivo/i).count(), 1);
});

test("fixture: modal has an exit transition and restores focus after Escape", async t => {
  const page = await setup(t, {width:390,height:844}, "dialog", "no-preference");
  await page.getByRole("button", {name:"Fechar configurações"}).click();
  await page.getByRole("dialog").waitFor({state:"hidden"});
  const opener = page.getByRole("button", {name:"Reabrir fixture"});
  await opener.click();
  await page.getByRole("dialog").waitFor();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog").count(), 1, "Content stays mounted during Motion exit");
  await page.getByRole("dialog").waitFor({state:"hidden"});
  assert.equal(await opener.evaluate(element => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test("fixture: browser location resolves real label and preserves GPS coordinates without persistence", async t => {
  const page = await setup(t, undefined, "app");
  await page.evaluate(() => Object.defineProperty(navigator, "geolocation", {configurable:true,value:{
    /** @param {(position: {coords: {latitude: number, longitude: number}}) => void} success */
    getCurrentPosition: success => success({coords:{latitude:-20.12345,longitude:-45.12345}}),
    /** @param {(position: {coords: {latitude: number, longitude: number}}) => void} success */
    watchPosition: success => {Reflect.get(window, "fixture").gpsUpdate = success; return 1;},clearWatch:()=>{},
  }}));
  await page.getByRole("button", {name:/Editar viagem/}).click();
  await page.getByRole("button", {name:"Usar minha localização"}).click();
  await page.waitForFunction(() => (/** @type {HTMLInputElement | null} */ (document.querySelector('[role=dialog] input')))?.value === "Cidade GPS fixture");
  assert.equal(await page.getByLabel("Ou pesquise a origem").inputValue(), "Cidade GPS fixture");
  await page.getByRole("button", {name:"Calcular minha viagem"}).click();
  await page.getByRole("dialog").waitFor({state:"hidden"});
  assert.match(await page.getByRole("banner").innerText(), /Cidade GPS fixture/);
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('rota-livre.trip-preferences.v1') ?? 'null'));
  assert.equal(persisted.origin, null, "Device GPS must not persist");
});
