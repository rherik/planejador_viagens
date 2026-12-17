const SERVER_ENV_KEYS = [
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GROQ_RESEARCH_MODEL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "LOCAL_LLM_API_KEY",
  "LOCAL_LLM_MODEL",
  "GEOCODER_BASE_URL",
  "ROUTING_API_BASE_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "AI_IP_HASH_SECRET",
  "TRUSTED_CLIENT_IP_HEADER",
  "AI_GLOBAL_DAILY_ATTEMPTS",
  "AI_GROQ_DAILY_ATTEMPTS",
  "AI_GEMINI_DAILY_ATTEMPTS",
  "AI_LOCAL_DAILY_ATTEMPTS",
  "GOOGLE_PLACES_ENABLED",
  "GOOGLE_PLACES_API_KEY",
  "GOOGLE_PLACES_DAILY_ATTEMPTS",
];

export function applyServerEnvironment(processEnv, fileEnv) {
  for (const key of SERVER_ENV_KEYS) {
    if (processEnv[key]) continue;
    const value = fileEnv[key];
    if (typeof value === "string" && value.trim()) processEnv[key] = value.trim();
  }
  return processEnv;
}
