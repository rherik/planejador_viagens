import { createInMemoryRateLimiter, generateItineraryWithFallback } from "./itinerary-ai-core.ts";
import type { ItineraryAIInput } from "./itinerary-contract.ts";

const allowRecalculation = createInMemoryRateLimiter(5, 60_000);

export async function runItineraryAI(input: ItineraryAIInput) {
  if (!allowRecalculation()) {
    return {
      ok: false as const,
      code: "AI_RATE_LIMITED" as const,
      message: "Muitas solicitações em pouco tempo. Aguarde um minuto e tente novamente.",
    };
  }

  return generateItineraryWithFallback(input, {
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    LOCAL_LLM_API_KEY: process.env.LOCAL_LLM_API_KEY,
    LOCAL_LLM_MODEL: process.env.LOCAL_LLM_MODEL,
    localFallbackEnabled: process.env.NODE_ENV !== "production",
  });
}
