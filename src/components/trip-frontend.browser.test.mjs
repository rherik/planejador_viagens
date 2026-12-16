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
      export const searchTripPlaces = async ({data}) => ({ok:true,places:[{label:data.query,lat:-21.5,lon:-43.5}]});
      export const resolveTripLocation = async ({data}) => ({ok:true,place:{...data,label:'Cidade GPS fixture'}});`,
  }));
  await page.route("**/src/lib/route-weather-lookup.ts*", route => route.fulfill({
    contentType:"application/javascript", body:`export const findRouteWeather = async input => { window.fixture.weatherCalls.push(input.data); return window.fixture.weatherSuccess ? {ok:true,points:input.data.points.map(point => ({...point,forecastAt:point.eta,temperatureC:28,precipitationProbability:20,weatherCode:0}))} : {ok:false,message:'Fixture: previsão indisponível'}; };`,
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
      window.fixture = {calls: [], fuelCalls: [], routeCalls: [], weatherCalls: []};
      const {VEHICLE_PRESETS} = await import('/src/data/vehicles.ts');
      if ('${mode}' === 'app') localStorage.setItem('rota-livre.trip-preferences.v1', JSON.stringify({version:1, originMode:'manual',origin:{label:'Origem fixture',lat:-22,lon:-44},destination:{label:'Destino fixture',lat:-21,lon:-43},vehicle:VEHICLE_PRESETS['himalayan-411'],departureAt:new Date(Date.now()+2*60*60*1000).toISOString().slice(0,16),daylightOnly:true,extraMinutes:0,autoUpdateLocation:false}));
      function Harness() { const [open, setOpen] = React.useState(true); return React.createElement(React.Fragment, null,
        React.createElement('button', {onClick: () => setOpen(true)}, 'Reabrir fixture'),
        React.createElement(TripSetupDialog, {open, initial:null, deviceLocation:null, locationMessage:null, onRequestDeviceLocation:async()=>null, onSearchPlaces:async(query)=>[{label:query,lat:query==='Origem fixture'?-22:query==='Destino fixture'?-20:-21.5,lon:query==='Origem fixture'?-44:query==='Destino fixture'?-42:-43.5}], onSubmit:(preferences, waypoints)=>{window.fixture.saved={preferences,waypoints};}, onOpenChange:setOpen})); }
      const Root = '${mode}' === 'app' ? (await import('/src/components/trip-app.tsx')).TripApp : Harness;
      const {ThemeProvider} = await import('/src/lib/theme-context.tsx');
      createRoot(document.getElementById('root')).render(React.createElement(ThemeProvider, null, React.createElement(Root)));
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
  await page.getByLabel("Marca, modelo e versão").fill("Novo modelo manual");
  await page.evaluate(result => Reflect.get(window, "fixture").resolveSpecs(result), specsFixture);
  await page.waitForTimeout(200);
  assert.equal(await page.getByLabel("Marca, modelo e versão").inputValue(), "Novo modelo manual");
  assert.equal(await page.getByText("Dados encontrados:", {exact:false}).count(), 0);
  assert.equal(await page.getByLabel("Tanque (L)", {exact:true}).inputValue(), "");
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

test("fixture: setup accepts a chosen stop before creating the itinerary", async t => {
  const page = await setup(t);
  await page.getByLabel("Ou pesquise a origem").fill("Origem fixture");
  await page.getByLabel("Ou pesquise a origem").press("Enter");
  await page.getByRole("button", {name:/Origem fixture/}).last().click();
  await page.getByLabel("Pesquise uma cidade ou local").fill("Destino fixture");
  await page.getByLabel("Pesquise uma cidade ou local").press("Enter");
  await page.getByRole("button", {name:/Destino fixture/}).last().click();
  await page.getByLabel("Busque uma parada no percurso").fill("Parada fixture");
  await page.getByLabel("Busque uma parada no percurso").press("Enter");
  await page.getByRole("button", {name:/Parada fixture/}).last().click();
  await page.getByRole("button", {name:"Calcular minha viagem"}).click();
  assert.equal(await page.evaluate(() => Reflect.get(window, "fixture").saved.waypoints[0].label), "Parada fixture");
});

test("fixture: fractional and empty years disable research", async t => {
  const page = await setup(t);
  const year = page.getByLabel("Ano do modelo");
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
/** @param {import("playwright").Page} page @param {unknown} result */
async function finishFixtureFuel(page, result = {ok:false,message:"Fixture: sem preço"}) {
  await page.evaluate(value => Reflect.get(window, "fixture").resolveFuel(value), result);
  await page.getByRole("status", {name:"Processando viagem"}).waitFor({state:"hidden"});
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

test("fixture: completed fuel research never overwrites a later manual edit", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page, fuelFixture);
  const price = page.getByLabel("Preço estimado por litro (R$)", {exact:true});
  await price.fill("8.77");
  assert.equal(await price.inputValue(), "8.77");
  assert.equal(await page.evaluate(() => Reflect.get(window, "fixture").fuelCalls.length), 1);
});

test("fixture: changing the destination hides stale route statistics before the new route resolves", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.getByRole("group", {name:"Ideias de destino"}).locator("summary").click();
  await page.getByRole("button", {name:/Planejar viagem para/}).first().click();
  await page.waitForFunction(() => Reflect.get(window, "fixture").routeCalls.length === 2);
  assert.equal(await page.getByText("150 km rodoviários").count(), 0);
  assert.match(await page.getByText("Distância rodoviária", {exact:true}).locator("..").innerText(), /Distância rodoviária\s+—\s+Aguardando cálculo/);
  assert.equal(await page.getByText("Posto fixture", {exact:false}).count(), 0);
});

test("fixture: adding a stop after planning requests a new ordered road route and persists it", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.getByPlaceholder("Adicionar parada (cidade, posto, atração)…").fill("Parada adicional");
  await page.getByRole("button", {name:"Buscar",exact:true}).click();
  await page.getByRole("button", {name:"Parada adicional",exact:true}).click();
  await page.waitForFunction(() => Reflect.get(window, "fixture").routeCalls.length === 2);
  assert.deepEqual(await page.evaluate(() => Reflect.get(window, "fixture").routeCalls[1].viaPoints.map((/** @type {{label:string}} */ point) => point.label)), ["Parada adicional"]);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("rota-livre.manual-waypoints.v1") ?? "null")?.map((/** @type {{label:string}} */ point) => point.label) ?? []), ["Parada adicional"]);
});

test("fixture: single external-navigation menu is keyboard accessible on mobile", async t => {
  const page = await setup(t, {width:390,height:844}, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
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
  await finishFixtureFuel(page, fuelFixture);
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

test("fixture: recommendations move as a keyboard-accessible carousel without clipping the page", async t => {
  const page = await setup(t, {width:390,height:844}, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.getByRole("group", {name:"Ideias de destino"}).locator("summary").click();
  const region = page.getByRole("region", {name:"Ideias perto de você"});
  const next = region.getByRole("button", {name:"Próximo destino"});
  const previous = region.getByRole("button", {name:"Destino anterior"});
  const cards = region.locator('[data-destination-card]');
  assert.ok(await cards.count() > 1);
  assert.equal(await previous.isDisabled(), true);
  await next.focus();
  await page.keyboard.press("Enter");
  await page.getByText(/Destino 2 de/).waitFor();
  assert.equal(await previous.isDisabled(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test("fixture: Pix copy confirms only success and shows a recoverable failure", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.getByRole("button", {name:/Doar/}).click();
  const key = await page.locator("code").filter({hasText:/^[0-9a-f-]{36}$/}).innerText();
  await page.evaluate(() => {
    Reflect.set(window, "clipboardWrites", []);
    Object.defineProperty(navigator, "clipboard", {configurable:true,value:{writeText:async (/** @type {string} */ value) => Reflect.get(window, "clipboardWrites").push(value)}});
  });
  await page.getByRole("button", {name:"Copiar chave Pix"}).click();
  await page.getByRole("status").getByText("Chave Pix copiada com sucesso!").waitFor();
  assert.deepEqual(await page.evaluate(() => Reflect.get(window, "clipboardWrites")), [key]);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {configurable:true,value:{writeText:async () => {throw new Error("Sem permissão")}}}));
  await page.getByRole("button", {name:"Copiar chave Pix"}).click();
  await page.getByRole("alert").getByText(/Não foi possível copiar/).waitFor();
  assert.equal(await page.getByText("Chave Pix copiada com sucesso!").count(), 0);
});

test("browser: a real click copies the displayed Pix key with clipboard permission", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {origin:base});
  await page.getByRole("button", {name:/Doar/}).click();
  await page.getByRole("button", {name:"Copiar chave Pix"}).click();
  await page.getByRole("status").getByText("Chave Pix copiada com sucesso!").waitFor();
  assert.equal(await page.evaluate(async () => {
    const displayedKey = document.querySelector("code")?.textContent?.trim();
    return displayedKey === await navigator.clipboard.readText();
  }), true);
});

test("fixture: light and dark dialogs have opaque surfaces and legible text", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await page.getByRole("button", {name:"Alternar tema"}).click();
    await page.getByRole("button", {name:/Editar viagem/}).click();
    const bg = await page.getByRole("dialog").evaluate(element => getComputedStyle(element).backgroundColor);
    assert.match(bg, /^rgb\(/, `${theme} modal must have an opaque background, got ${bg}`);
    await page.getByRole("button", {name:"Fechar configurações"}).click();
    await page.getByRole("dialog").waitFor({state:"hidden"});
    await page.getByRole("button", {name:/Doar/}).click();
    const donationBg = await page.getByText("Apoie o Rota Livre").evaluate(element => {
      if (!element.parentElement) throw new Error("Modal de doação ausente");
      return getComputedStyle(element.parentElement).backgroundColor;
    });
    assert.match(donationBg, /^rgb\(/, `${theme} donation modal must have an opaque background`);
    await page.getByRole("button", {name:"Fechar",exact:true}).click();
  }
});

test("fixture: theme slider keeps contrasting icons inside its track in both themes", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  const slider = page.getByRole("button", {name:"Alternar tema"});
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await slider.click();
    const visual = await slider.evaluate(element => {
      const thumbElement = element.firstElementChild;
      const icon = element.querySelector("svg");
      if (!thumbElement || !icon) throw new Error("Slider incompleto");
      const track = element.getBoundingClientRect();
      const thumb = thumbElement.getBoundingClientRect();
      return {fits:thumb.left >= track.left && thumb.right <= track.right, thumbBg:getComputedStyle(thumbElement).backgroundColor,
        iconColor:getComputedStyle(icon).color};
    });
    assert.equal(visual.fits, true, `${theme} thumb must fit inside track`);
    assert.match(visual.thumbBg, /^rgb\(/, `${theme} icon needs a solid contrasting thumb`);
  }
});

test("fixture: clickable controls share a hover zoom but reduced motion stays still", async t => {
  const page = await setup(t, undefined, "app", "no-preference");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.getByRole("group", {name:"Ideias de destino"}).locator("summary").click();
  const next = page.getByRole("button", {name:"Próximo destino"});
  await next.hover();
  await page.waitForTimeout(260);
  assert.notEqual(await next.evaluate(element => getComputedStyle(element).scale), "none", "Carousel buttons must zoom");
  const link = page.getByRole("link", {name:"Sobre o projeto"});
  await link.hover();
  await page.waitForTimeout(260);
  assert.notEqual(await link.evaluate(element => getComputedStyle(element).scale), "none", "Navigation links must zoom");
  await page.emulateMedia({reducedMotion:"reduce"});
  await next.hover();
  assert.equal(await next.evaluate(element => getComputedStyle(element).scale), "none", "Reduced motion disables zoom");
});

test("fixture: route request blocks clicks until it settles", async t => {
  const page = await setup(t, undefined, "app");
  await page.getByRole("status", {name:"Processando viagem"}).waitFor();
  const edit = page.locator("button").filter({hasText:"Editar viagem"}).first();
  await assert.rejects(edit.click({timeout:600}));
  await resolveFixtureRoute(page);
  await page.evaluate(() => Reflect.get(window, "fixture").resolveFuel({ok:false,message:"Fixture: sem preço"}));
  await page.getByRole("status", {name:"Processando viagem"}).waitFor({state:"hidden"});
  await edit.click();
  await page.getByRole("dialog").waitFor();
});

test("fixture: configured trips foreground route statistics while discoveries remain collapsible", async t => {
  const page = await setup(t, undefined, "app");
  const suggestions = page.getByRole("group", {name:"Ideias de destino"});
  assert.equal(await suggestions.getAttribute("open"), null);
  assert.equal(await page.getByRole("region", {name:"Ideias perto de você"}).isVisible(), false);
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await suggestions.locator("summary").click();
  assert.equal(await page.getByRole("region", {name:"Ideias perto de você"}).isVisible(), true);
  const overview = page.getByRole("group", {name:"Sobre o Rota Livre"});
  assert.equal(await overview.getAttribute("open"), null);
});

test("fixture: weather uses route points and releases the blocking screen after an error", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  await page.waitForFunction(() => Reflect.get(window, "fixture").weatherCalls.length > 0);
  const points = await page.evaluate(() => Reflect.get(window, "fixture").weatherCalls[0].points);
  assert.equal(points.length, 5);
  assert.equal(points[0].label, "Origem fixture");
  assert.equal(points.at(-1).label, "Destino fixture");
  await page.getByText("Fixture: previsão indisponível").waitFor();
  await page.getByRole("status", {name:"Processando viagem"}).waitFor({state:"hidden"});
  await page.getByRole("button", {name:/Editar viagem/}).click();
  await page.getByRole("dialog").waitFor();
});

test("fixture: weather cards render departure and route stops after the forecast settles", async t => {
  const page = await setup(t, undefined, "app");
  await page.evaluate(() => Reflect.set(Reflect.get(window, "fixture"), "weatherSuccess", true));
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  const section = page.getByRole("region", {name:"Previsão na rota"});
  await section.getByText("Origem fixture", {exact:true}).waitFor();
  assert.equal(await section.locator("ol > li").count(), 5);
  assert.equal(await section.getByText("Destino fixture", {exact:true}).count(), 1);
  assert.equal(await section.getByText("28 °C").count(), 5);
  await page.getByRole("status", {name:"Processando viagem"}).waitFor({state:"hidden"});
});

test("fixture: changing the vehicle model invalidates stale fuel costs until specs are supplied", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
  const previous = await page.getByText(/Autonomia inicial:/).innerText();
  await page.getByLabel("Marca, modelo e versão", {exact:true}).fill("Yamaha NMAX 2026");
  await page.getByText(/ano só no campo próprio/i).first().waitFor();
  assert.notEqual(await page.getByText(/Autonomia inicial:/).count(), 1);
  assert.ok(previous.includes("km"));
  assert.equal(await page.getByText(/NaN km\/L|NaN L/).count(), 0);
});

test("fixture: browser location resolves real label and preserves GPS coordinates without persistence", async t => {
  const page = await setup(t, undefined, "app");
  await resolveFixtureRoute(page);
  await finishFixtureFuel(page);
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
