import assert from "node:assert/strict";
import test from "node:test";
import { applyServerEnvironment } from "./server-env.mjs";

test("copies only approved server keys from Vite file env", () => {
  const target = {};
  applyServerEnvironment(target, {
    GROQ_API_KEY: "groq-secret",
    GROQ_MODEL: "qwen/qwen3.8-27b",
    GROQ_RESEARCH_MODEL: "openai/gpt-oss-20b",
    GEMINI_API_KEY: "gemini-secret",
    GEMINI_MODEL: "gemini-3-flash-preview",
    LOCAL_LLM_API_KEY: "local-secret",
    LOCAL_LLM_MODEL: "auto",
    GEOCODER_BASE_URL: "https://geo.example",
    ROUTING_API_BASE_URL: "https://routes.example",
    VITE_GROQ_API_KEY: "must-not-copy",
    OTHER_SECRET: "must-not-copy",
  });
  assert.deepEqual(target, {
    GROQ_API_KEY: "groq-secret",
    GROQ_MODEL: "qwen/qwen3.8-27b",
    GROQ_RESEARCH_MODEL: "openai/gpt-oss-20b",
    GEMINI_API_KEY: "gemini-secret",
    GEMINI_MODEL: "gemini-3-flash-preview",
    LOCAL_LLM_API_KEY: "local-secret",
    LOCAL_LLM_MODEL: "auto",
    GEOCODER_BASE_URL: "https://geo.example",
    ROUTING_API_BASE_URL: "https://routes.example",
  });
});

test("preserves explicit process environment values over file values", () => {
  const target = { GROQ_API_KEY: "shell-key", LOCAL_LLM_MODEL: "local-override" };
  applyServerEnvironment(target, {
    GROQ_API_KEY: "file-key",
    LOCAL_LLM_MODEL: "auto",
  });
  assert.equal(target.GROQ_API_KEY, "shell-key");
  assert.equal(target.LOCAL_LLM_MODEL, "local-override");
});

test("ignores empty file entries", () => {
  const target = {};
  applyServerEnvironment(target, { GROQ_API_KEY: "", LOCAL_LLM_API_KEY: "  " });
  assert.deepEqual(target, {});
});

test("loads stage 3 secrets on the server only", () => {
  const target = {};
  applyServerEnvironment(target, { UPSTASH_REDIS_REST_TOKEN:"redis-secret", AI_IP_HASH_SECRET:"hash-secret", GOOGLE_PLACES_API_KEY:"places-secret", VITE_GOOGLE_PLACES_API_KEY:"never" });
  assert.deepEqual(target, {UPSTASH_REDIS_REST_TOKEN:"redis-secret", AI_IP_HASH_SECRET:"hash-secret", GOOGLE_PLACES_API_KEY:"places-secret"});
});
