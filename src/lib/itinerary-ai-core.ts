import { z } from "zod";
import { itineraryAIInputSchema, type ItineraryAIInput } from "./itinerary-contract.ts";

const itineraryAIOutputSchema = z.object({
  summary: z.string().trim().min(1).max(700),
  stopIds: z.array(z.string().min(1).max(64)).min(2).max(20),
  overnightStopId: z.string().max(64).nullable(),
  packingSuggestions: z.array(z.string().trim().min(1).max(120)).max(16),
  warnings: z.array(z.string().trim().min(1).max(220)).max(8),
});

export type ItineraryAIOutput = z.infer<typeof itineraryAIOutputSchema>;

export type AIProvider = "groq" | "gemini" | "local";
export type AIResult =
  | { ok: true; provider: AIProvider; usedFallback: boolean; itinerary: ItineraryAIOutput }
  | {
      ok: false;
      code: "AI_UNAVAILABLE" | "AI_RATE_LIMITED";
      message: string;
    };

export type AIEnvironment = {
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  LOCAL_LLM_API_KEY?: string;
  LOCAL_LLM_MODEL?: string;
  localFallbackEnabled?: boolean;
};

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview";
const DEFAULT_LOCAL_URL = "http://127.0.0.1:3002/v1/chat/completions";
const DEFAULT_LOCAL_MODEL = "auto";
const MAX_COMPLETION_TOKENS = 650;
const REQUEST_TIMEOUT_MS = 25_000;

export function createInMemoryRateLimiter(maxRequests: number, windowMs: number) {
  if (
    !Number.isInteger(maxRequests) ||
    maxRequests < 1 ||
    !Number.isFinite(windowMs) ||
    windowMs < 1
  ) {
    throw new RangeError("rate limit settings must be positive");
  }
  const timestamps: number[] = [];
  return (now = Date.now()): boolean => {
    const cutoff = now - windowMs;
    while (timestamps.length && timestamps[0] <= cutoff) timestamps.shift();
    if (timestamps.length >= maxRequests) return false;
    timestamps.push(now);
    return true;
  };
}

const SYSTEM_PROMPT = [
  "Você é um assistente de planejamento de viagens rodoviárias.",
  "Use somente a rota, os locais cadastrados e os dados estruturados fornecidos pelo usuário.",
  "Não invente distâncias, preços, pedágios, disponibilidade de hotéis, clima ou condições atuais da via.",
  "Não faça cálculos monetários: eles já são feitos pelo aplicativo.",
  "Preserve a origem, o destino e a ordem das localidades fornecidas.",
  "Retorne apenas um objeto JSON com: summary, stopIds, overnightStopId, packingSuggestions e warnings.",
  "stopIds deve conter somente IDs fornecidos, em ordem de rota, incluindo os IDs obrigatórios e excluindo os locais marcados para evitar.",
  "Se não houver informação suficiente, explique isso em warnings em vez de adivinhar.",
].join(" ");

function promptFor(input: ItineraryAIInput): string {
  return JSON.stringify({
    request: "Personalize a organização do roteiro e sugira itens úteis.",
    route: input.route,
    availableStops: input.availableStops,
    mandatoryStopIds: input.mandatoryStopIds,
    excludedStopIds: input.excludedStopIds,
    preferredOvernightStopId: input.preferredOvernightStopId,
    packingItemsAlreadyChosen: input.packingItems,
    userPreferences: input.preferences,
    vehicle: input.vehicle,
    outputContract: {
      summary: "string, resumo curto em português",
      stopIds: "array de IDs disponíveis, em ordem de rota, contendo os obrigatórios",
      overnightStopId: "ID de parada cadastrada com tipo sleep, ou null",
      packingSuggestions: "array de sugestões curtas",
      warnings: "array de ressalvas que precisam de confirmação",
    },
  });
}

function contentFromResponse(payload: unknown): string {
  if (!payload || typeof payload !== "object") throw new Error("Malformed model response");
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") {
    throw new Error("Malformed model response");
  }
  const message = (choices[0] as { message?: unknown }).message;
  if (!message || typeof message !== "object") throw new Error("Malformed model response");
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const text = content
      .filter((part): part is { text: string } =>
        Boolean(
          part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string",
        ),
      )
      .map((part) => part.text)
      .join("\n");
    if (text) return text;
  }
  throw new Error("Malformed model response");
}

function parseJSONText(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

function validateOutput(raw: unknown, input: ItineraryAIInput): ItineraryAIOutput {
  const output = itineraryAIOutputSchema.parse(raw);
  const available = new Map(input.availableStops.map((stop, index) => [stop.id, { stop, index }]));
  const seen = new Set<string>();
  const excluded = new Set(input.excludedStopIds);
  for (const id of output.stopIds) {
    if (!available.has(id)) throw new Error("Model returned a stop outside the route");
    if (excluded.has(id)) throw new Error("Model returned a stop marked to avoid");
    if (seen.has(id)) throw new Error("Model returned duplicate stops");
    seen.add(id);
  }
  for (const id of input.mandatoryStopIds) {
    if (!available.has(id) || excluded.has(id))
      throw new Error("Mandatory stop is unavailable or excluded");
    if (!seen.has(id)) throw new Error("Model omitted a mandatory stop");
  }
  const ordered = [...output.stopIds].sort(
    (left, right) => available.get(left)!.index - available.get(right)!.index,
  );
  if (ordered.some((id, index) => id !== output.stopIds[index])) {
    throw new Error("Model returned stops out of route order");
  }
  const startStopId = input.availableStops.find((stop) => stop.kinds.includes("start"))?.id;
  const destinationStopId = input.availableStops.find((stop) => stop.kinds.includes("arrive"))?.id;
  if (!startStopId || !destinationStopId) {
    throw new Error("Route must include a registered start and destination");
  }
  if (!seen.has(startStopId) || !seen.has(destinationStopId)) {
    throw new Error("Model must preserve the selected origin and destination");
  }
  if (input.preferredOvernightStopId && output.overnightStopId !== input.preferredOvernightStopId) {
    throw new Error("Model changed the user's preferred overnight stop");
  }
  if (output.overnightStopId) {
    const overnight = available.get(output.overnightStopId)?.stop;
    if (
      !overnight?.kinds.includes("sleep") ||
      !seen.has(output.overnightStopId) ||
      excluded.has(output.overnightStopId)
    ) {
      throw new Error("Model returned an invalid overnight stop");
    }
  }
  return output;
}

async function callProvider({
  provider,
  input,
  apiKey,
  model,
  fetchImpl,
}: {
  provider: "groq" | "local";
  input: ItineraryAIInput;
  apiKey: string;
  model: string;
  fetchImpl: typeof fetch;
}): Promise<ItineraryAIOutput> {
  const url = provider === "groq" ? GROQ_URL : DEFAULT_LOCAL_URL;
  const headers = new Headers({
    "content-type": "application/json",
    authorization: `Bearer ${apiKey}`,
  });
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: promptFor(input) },
    ],
    temperature: 0.2,
  };
  if (provider === "groq") {
    body.max_completion_tokens = MAX_COMPLETION_TOKENS;
    body.response_format = { type: "json_object" };
  } else {
    body.max_tokens = MAX_COMPLETION_TOKENS;
  }

  const response = await fetchImpl(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  const payload: unknown = await response.json();
  return validateOutput(parseJSONText(contentFromResponse(payload)), input);
}

async function callGemini(input: ItineraryAIInput, apiKey: string, model: string, fetchImpl: typeof fetch) {
  const supportedModel = /^gemini-[a-z\d.-]+$/i.test(model) ? model : DEFAULT_GEMINI_MODEL;
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${supportedModel}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: promptFor(input) }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}`);
  const payload = await response.json() as { candidates?: Array<{
    finishReason?: string; content?: { parts?: Array<{ text?: string }> };
  }> };
  const candidate = payload.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw new Error("Incomplete Gemini response");
  const content = candidate.content?.parts?.map(part => part.text ?? "").join("\n");
  if (!content) throw new Error("Empty Gemini response");
  return validateOutput(parseJSONText(content), input);
}

export async function generateItineraryWithFallback(
  rawInput: unknown,
  env: AIEnvironment,
  fetchImpl: typeof fetch = fetch,
): Promise<AIResult> {
  let input: ItineraryAIInput;
  try {
    input = itineraryAIInputSchema.parse(rawInput);
  } catch {
    return {
      ok: false,
      code: "AI_UNAVAILABLE",
      message: "Revise os dados do roteiro e do veículo antes de recalcular.",
    };
  }

  const attempts: Array<{ provider: AIProvider; key: string; model: string }> = [];
  if (env.GROQ_API_KEY?.trim()) {
    attempts.push({
      provider: "groq",
      key: env.GROQ_API_KEY.trim(),
      model: env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL,
    });
  }
  if (env.GEMINI_API_KEY?.trim()) {
    attempts.push({
      provider: "gemini",
      key: env.GEMINI_API_KEY.trim(),
      model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    });
  }
  if (env.LOCAL_LLM_API_KEY?.trim() && env.localFallbackEnabled !== false) {
    attempts.push({
      provider: "local",
      key: env.LOCAL_LLM_API_KEY.trim(),
      model: env.LOCAL_LLM_MODEL?.trim() || DEFAULT_LOCAL_MODEL,
    });
  }
  if (!attempts.length) {
    return {
      ok: false,
      code: "AI_UNAVAILABLE",
      message:
        env.localFallbackEnabled === false
          ? "Configure a chave da Groq ou Gemini para esta implantação. O fallback do servidor local está disponível apenas durante o desenvolvimento. O roteiro atual foi mantido."
          : "Configure a chave da Groq, Gemini ou do modelo local. O roteiro atual foi mantido.",
    };
  }

  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    try {
      const itinerary = attempt.provider === "gemini"
        ? await callGemini(input, attempt.key, attempt.model, fetchImpl)
        : await callProvider({
            provider: attempt.provider,
            input,
            apiKey: attempt.key,
            model: attempt.model,
            fetchImpl,
          });
      return {
        ok: true,
        provider: attempt.provider,
        usedFallback: index > 0,
        itinerary,
      };
    } catch {
      // Never return provider response bodies, request headers, or credential values to the client.
    }
  }

  return {
    ok: false,
    code: "AI_UNAVAILABLE",
    message:
      env.localFallbackEnabled === false
        ? "Os provedores Groq e Gemini estão indisponíveis; o modelo local está indisponível nesta implantação. O roteiro atual foi mantido; tente novamente mais tarde."
        : "A IA está indisponível na Groq, Gemini e no modelo local. O roteiro atual foi mantido; confira a conexão e tente novamente.",
  };
}
