import { getRequest } from "@tanstack/react-start/server";
import { generateItineraryWithFallback } from "./itinerary-ai-core.ts";
import type { ItineraryAIInput } from "./itinerary-contract.ts";
import { requestIdentity,takeUserQuota,protectedAIFetch,LIMIT_MESSAGE,SERVICE_MESSAGE } from "./ai-availability.server.ts";
export async function runItineraryAI(input:ItineraryAIInput) {
  try { await takeUserQuota(requestIdentity(getRequest()?.headers ?? new Headers())); } catch(error) {
    return {ok:false as const,code:error instanceof Error&&error.message===LIMIT_MESSAGE ? "AI_RATE_LIMITED" as const : "AI_UNAVAILABLE" as const,message:error instanceof Error&&error.message===LIMIT_MESSAGE?LIMIT_MESSAGE:SERVICE_MESSAGE};
  }
  return generateItineraryWithFallback(input,{
    GROQ_API_KEY:process.env.GROQ_API_KEY,GROQ_MODEL:process.env.GROQ_MODEL,GEMINI_API_KEY:process.env.GEMINI_API_KEY,GEMINI_MODEL:process.env.GEMINI_MODEL,
    LOCAL_LLM_API_KEY:process.env.LOCAL_LLM_API_KEY,LOCAL_LLM_MODEL:process.env.LOCAL_LLM_MODEL,localFallbackEnabled:process.env.NODE_ENV!=="production",
  },protectedAIFetch);
}
