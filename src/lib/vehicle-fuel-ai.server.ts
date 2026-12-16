import { createInMemoryRateLimiter } from "./itinerary-ai-core.ts";
import { createVehicleFuelLookup } from "./vehicle-fuel-research.server.ts";
import type { FuelLookupInput, VehicleLookupInput } from "./vehicle-fuel-ai.ts";

const allowLookup = createInMemoryRateLimiter(8, 60_000);
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();

// Best-effort, per warm server instance only. Not a replacement for a provider
// budget or Vercel Firewall rate limiting on a public production deployment.
async function cached<T>(key: string, ttl: number, run: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;
  if (!allowLookup()) throw new Error("Muitas pesquisas em pouco tempo. Aguarde um minuto e tente novamente.");
  const task = run().then((value) => {
    cache.set(key, { expiresAt: Date.now() + ttl, value });
    if (cache.size > 40) cache.delete(cache.keys().next().value!);
    return value;
  }).finally(() => { inFlight.delete(key); });
  inFlight.set(key, task);
  return task;
}
function lookup() {
  return createVehicleFuelLookup({
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_RESEARCH_MODEL,
    geminiApiKey: process.env.GEMINI_API_KEY,
    geminiModel: process.env.GEMINI_MODEL,
  });
}
function safeMessage(error: unknown): string {
  // Only our short, controlled service messages can leave the server.
  if (error instanceof Error && /^(A pesquisa |Não encontramos |Muitas pesquisas )/.test(error.message) && error.message.length < 400) return error.message;
  return "A pesquisa com IA está indisponível agora. Tente novamente ou preencha os campos manualmente.";
}
export async function lookupVehicleSpecs(input: VehicleLookupInput) {
  try {
    const specs = await cached(`vehicle:${JSON.stringify(input)}`, 6 * 60 * 60_000, () => lookup().vehicle(input));
    return { ok: true as const, specs };
  } catch (error) {
    return { ok: false as const, message: safeMessage(error) };
  }
}
export async function lookupRouteFuelPrice(input: FuelLookupInput) {
  try {
    const estimate = await cached(`fuel:${JSON.stringify(input)}`, 30 * 60_000, () => lookup().fuel(input));
    return { ok: true as const, estimate };
  } catch (error) {
    return { ok: false as const, message: safeMessage(error) };
  }
}
