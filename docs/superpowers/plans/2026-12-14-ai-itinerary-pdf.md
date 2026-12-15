# AI Itinerary, Vehicle Cost and Toll Breakdown Implementation Plan

> For agentic workers: implement the tasks below in order with test-driven development; steps use checkboxes.

Goal: Let the rider customize the registered BR-040 waypoints, baggage and overnight preferences; recalculate vehicle-dependent fuel/toll/known lodging costs; use Groq with a local fallback; and download the validated itinerary as PDF.

Architecture: Keep authoritative calculations and toll amounts in deterministic modules. A server function calls Groq first, then the authenticated local OpenAI-compatible endpoint once, and validates model JSON against a whitelist of existing stop IDs. React renders the returned summary alongside deterministic costs; jsPDF exports that same state without another model call.

Tech Stack: React 19, TanStack Start server functions, TypeScript, Zod, Groq Chat Completions, local OpenAI-compatible Chat Completions, jsPDF, Node test runner, Vite.

Spec: `docs/superpowers/specs/2026-12-14-ai-itinerary-vehicle-pdf-design.md`

## Global Constraints

- Keep `GROQ_API_KEY` and `LOCAL_LLM_API_KEY` server-only; never use a `VITE_` prefix or serialize them to the client.
- Call the model only from an explicit user action; one Groq attempt and at most one local fallback per submission.
- Never ask the model to invent route distances, fuel prices, tolls, hotel rates or availability.
- Keep toll count and costs deterministic: 13 plazas; car category 1 total R$ 194,10; motorcycle is exempt at all listed plazas.
- Unknown lodging cost remains excluded/labeled, never silently treated as confirmed zero.
- Preserve the current route if both providers fail; show a Portuguese error state.
- Keep the existing Vite port contracts, PWA plugin, routes and auth settings.
- Every user-facing control remains mobile-first with touch targets of at least 44px and no horizontal page overflow.

---

### Task 1: Toll table and vehicle-aware deterministic costs

Files:
- Create `src/data/tolls.ts` with 13 ordered plaza entries, category-1 car prices, motorcycle exemption, concession, direction label, tariff date and official source URLs.
- Create `src/lib/route-costs.ts` with pure fuel, range, refuel-stop, toll and total-estimate functions.
- Create `src/lib/route-costs.test.ts`.
- Modify `package.json` test script to include the new `.ts` test via `node --experimental-strip-types --test`.

- [ ] Step 1: Write a failing test asserting 13 plazas, 13 car charges, R$ 19.410 cents total (19410 cents), and 13 motorcycle pass-throughs with zero charges.
- [ ] Step 2: Run `node --experimental-strip-types --test src/lib/route-costs.test.ts`; confirm it fails because `src/data/tolls.ts`/`route-costs.ts` do not exist.
- [ ] Step 3: Add the ordered tariff source data: Elovias Xerém/Areal/Simão Pereira R$ 21,00 each; EPR Via Mineira Barbacena/Conselheiro Lafaiete/Itabirito R$ 13,60 each; Via Cristais Capim Branco R$ 12,10, Curvelo R$ 12,20, Felixlândia R$ 12,40, São Gonçalo do Abaeté R$ 12,20, João Pinheiro R$ 12,30, Lagoa Grande R$ 12,50 and Paracatu R$ 16,60.
- [ ] Step 4: Add pure calculations accepting distance, consumption km/L, tank liters, usable liters, fuel price/L, vehicle class and user-entered lodging total. Return fuel liters/cost, initial range, refuel stops, toll plaza count/paid count/toll total, lodging known flag and total known cost.
- [ ] Step 5: Add tests for a 1.160 km, 10 km/L, R$ 6,40/L car simulation (116 L; R$ 742,40 fuel; R$ 194,10 tolls; R$ 500 lodging; R$ 1.436,50 total) and a 26 km/L Himalayan case.
- [ ] Step 6: Run the focused test; correct production logic until green; then add it to `npm test`.

### Task 2: Server-only env loading and validated Groq/local fallback

Files:
- Create `scripts/server-env.mjs` and `scripts/server-env.test.mjs`.
- Modify `vite.config.ts` to copy only approved server secret/model keys from `loadEnv(mode, root, "")` during serve/preview, without populating client `import.meta.env`.
- Create `src/lib/itinerary-ai-core.ts` and `src/lib/itinerary-ai-core.test.ts`.
- Create `src/lib/itinerary.server.ts` exporting the POST server function with a Zod validator.
- Modify `package.json` test script to include the new tests.

- [ ] Step 1: Write env tests: explicit process values win; only `GROQ_API_KEY`, `GROQ_MODEL`, `LOCAL_LLM_API_KEY`, `LOCAL_LLM_MODEL` copy from file env; no arbitrary or `VITE_` value copies. Run and see the expected missing-export failure.
- [ ] Step 2: Implement the small env allowlist helper and Vite serve-only hookup; run the env tests.
- [ ] Step 3: Write provider tests with injected `fetch`: Groq HTTP 200 plus valid JSON returns provider `groq`; Groq missing/401/429/malformed response calls local once; local valid response returns provider `local`; both failed/malformed return `AI_UNAVAILABLE`; output stop IDs outside the allowlist are rejected; credentials never appear in returned data.
- [ ] Step 4: Run the provider tests and verify the expected missing-module/function RED.
- [ ] Step 5: Implement `callGroq` against `https://api.groq.com/openai/v1/chat/completions` with `GROQ_MODEL` default `qwen/qwen3.8-27b`, JSON-object mode, small `max_tokens` and a bounded timeout. Implement the fallback at `http://127.0.0.1:3002/v1/chat/completions`, model `LOCAL_LLM_MODEL` default `auto`, and `Authorization: Bearer ${LOCAL_LLM_API_KEY}`. Do not forward the Groq key.
- [ ] Step 6: Validate input/output with Zod; enforce stop-ID whitelist, maximum free-text lengths, a global in-memory request cap and no more than one fallback call. Return generic Portuguese messages, never provider body/headers/keys.
- [ ] Step 7: Implement the TanStack POST function; run all focused env/provider tests and typecheck.

### Task 3: Vehicle, route customization, totals and visible errors

Files:
- Create `src/components/itinerary-customizer.tsx` for vehicle settings, optional stop selection, overnight city, packing items and notes.
- Modify `src/components/trip-app.tsx` to use the form, call the server function, render chosen provider/status, route result, fuel/toll/lodging breakdown and 13-row toll table.
- Modify `src/data/route.ts` only to remove outdated hard-coded toll prose and expose existing stop options where needed.

- [ ] Step 1: Add editable presets: Himalayan 411 (motorcycle; 26 km/L conservative; tank 15 L; usable 11 L; price R$ 6,40/L) and Honda Civic simulation (car category 1; editable sample values clearly labeled non-official; require correction for actual year/version).
- [ ] Step 2: Add calculator controls for vehicle type/name, fuel type, efficiency, tank, reserve/usable range, price, lodging amount, stop inclusion, overnight choice, baggage text and route preferences. Preserve exact cost math from Task 1.
- [ ] Step 3: Add `Recalcular com IA`; disable while pending; show “Groq” or “modelo local” when successful; on total outage show a `role="alert"` message and keep the current route/costs intact.
- [ ] Step 4: Add 13 toll rows in Rio→Brasília order with plaza, concession, current tariff by the selected vehicle class, paid/count indicator and official source link. Display “moto isenta” rather than inventing a charge.
- [ ] Step 5: Verify selecting a car changes fuel, range, refuel-stop count, toll charge and total; selecting a motorcycle shows 13 plazas and R$ 0,00 tolls.

### Task 4: Downloadable short PDF

Files:
- Install `jspdf` as a production dependency.
- Create `src/lib/itinerary-pdf.ts` with a pure formatting helper and browser download function.
- Modify `src/components/trip-app.tsx` to expose “Baixar PDF”.

- [ ] Step 1: Write a test for the PDF data-to-lines helper, asserting vehicle, selected stops, all 13 tolls, fuel/toll/total values and uncertainty note appear.
- [ ] Step 2: Run the focused test and confirm it fails because the helper is absent.
- [ ] Step 3: Implement a concise 1–2 page PDF using jsPDF, with page breaks, title/date, vehicle parameters, route, packing list, toll table, cost total, official source labels and “estimativa; confirme valores” disclaimer. Do not make a second AI call.
- [ ] Step 4: Run the PDF helper test; use browser download QA to open the generated blob and verify `%PDF` signature/text.

### Task 5: Full verification

- [ ] Run `npm run typecheck`.
- [ ] Run focused new tests, then `npm test`; record any known pre-existing failures separately.
- [ ] Run ESLint on all changed TypeScript/JavaScript files and inspect any repo-wide existing failure.
- [ ] Run `npm run build`.
- [ ] Start only with `npm run dev`; test on desktop and 390px mobile using the browser. Verify no horizontal overflow, provider error/fallback copy, vehicle update, 13 toll rows, total and PDF download.
- [ ] Stop the QA dev/preview processes when finished and confirm ports 8080/8081 no longer answer, respecting the user's request to run the app in their own terminal.
