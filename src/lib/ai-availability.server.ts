import { createHash, createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";

// One Redis primary shared by all instances. Atomic sliding windows, not fixed-hour counters.
export const LIMIT_SCRIPT = `local now=tonumber(ARGV[1]); local hour=now-3600000; local day=now-86400000
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',day)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[3]) or redis.call('ZCOUNT',KEYS[1],'('..hour,'+inf')>=tonumber(ARGV[2]) then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[4]); redis.call('PEXPIRE',KEYS[1],86400000); return 1`;
const RELEASE_SCRIPT = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end`;
const memory = new Map<string,{value: string; until: number}>();
const windows = new Map<string,number[]>();
export const LIMIT_MESSAGE = "Muitas pesquisas: limite de 2 consultas por hora e 5 em 24 horas. Use os dados manuais ou tente mais tarde.";
export const SERVICE_MESSAGE = "A pesquisa está temporariamente indisponível. Os dados manuais continuam disponíveis.";
export function rollingWindow(values: number[], now: number, hourly: number, daily: number) {
  const recent = values.filter(t => t > now - 86400000);
  const allowed = recent.length < daily && recent.filter(t => t > now - 3600000).length < hourly;
  return { allowed, values: allowed ? [...recent, now] : recent };
}
function localAllowed() { return process.env.NODE_ENV !== "production" && !process.env.VERCEL; }
function redisConfigured() { return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN); }
async function redis<T>(...args: (string|number)[]): Promise<T> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !url.startsWith("https://")) throw new Error(SERVICE_MESSAGE);
  const res = await fetch(url, { method:"POST", headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"}, body:JSON.stringify(args.map(String)), signal:AbortSignal.timeout(2500), cache:"no-store" });
  if (!res.ok) throw new Error(SERVICE_MESSAGE);
  const body = await res.json() as {result:T; error?:string};
  if (body.error) throw new Error(SERVICE_MESSAGE);
  return body.result;
}
const prefix = "rota-livre:v3:";
export function requestIdentity(headers: Headers): string {
  // Vercel overwrites X-Forwarded-For. Other deployments MUST configure a trusted proxy
  // which removes the incoming custom header and injects the actual peer IP.
  const header = process.env.VERCEL ? "x-forwarded-for" : process.env.TRUSTED_CLIENT_IP_HEADER;
  const ip = header ? headers.get(header)?.trim() : null;
  if ((!ip || !isIP(ip)) && !localAllowed()) throw new Error(SERVICE_MESSAGE);
  const secret = process.env.AI_IP_HASH_SECRET;
  if (!secret && !localAllowed()) throw new Error(SERVICE_MESSAGE);
  return createHmac("sha256", secret || "local-development-only").update(ip && isIP(ip) ? ip : "local").digest("hex");
}
export function cacheKey(namespace:string, input:unknown) { return prefix + namespace + ":" + createHash("sha256").update(JSON.stringify(input)).digest("hex"); }
async function get(key:string): Promise<string|null> {
  if (redisConfigured()) return redis<string|null>("GET",key);
  if (!localAllowed()) throw new Error(SERVICE_MESSAGE);
  const hit=memory.get(key); if (!hit || hit.until<=Date.now()) { memory.delete(key); return null; } return hit.value;
}
async function set(key:string,value:string,seconds:number,nx=false): Promise<boolean> {
  if (redisConfigured()) return (await redis<string|null>("SET",key,value,"EX",seconds,...(nx?["NX"]:[]))) === "OK";
  if (!localAllowed()) throw new Error(SERVICE_MESSAGE);
  if (nx && (memory.get(key)?.until ?? 0) > Date.now()) return false;
  if (memory.size>=1000) memory.delete(memory.keys().next().value!);
  memory.set(key,{value,until:Date.now()+seconds*1000}); return true;
}
async function release(key:string,token:string) {
  if (redisConfigured()) { await redis("EVAL",RELEASE_SCRIPT,1,key,token); return; }
  if (memory.get(key)?.value===token) memory.delete(key);
}
async function take(key:string,hourly:number,daily:number) {
  if (redisConfigured()) return (await redis<number>("EVAL",LIMIT_SCRIPT,1,key,Date.now(),hourly,daily,randomUUID())) === 1;
  if (!localAllowed()) throw new Error(SERVICE_MESSAGE);
  if (windows.size>=1000 && !windows.has(key)) throw new Error(SERVICE_MESSAGE);
  const r=rollingWindow(windows.get(key)??[],Date.now(),hourly,daily); windows.set(key,r.values); return r.allowed;
}
export async function takeUserQuota(identity:string, namespace="ai") {
  if (!await take(prefix+"user:"+namespace+":"+identity,2,5)) throw new Error(LIMIT_MESSAGE);
}
function dailyCap(name:string, fallback:number) { const n=Number(process.env[name]); return Number.isSafeInteger(n)&&n>0&&n<=100000 ? n : fallback; }
export async function takeGlobalQuota(namespace:string, envName:string, fallback:number) {
  const cap=dailyCap(envName,fallback);
  if (!await take(prefix+"global:"+namespace,cap,cap)) throw new Error(SERVICE_MESSAGE);
}
// Protect actual upstream attempts (including fallback). Circuit is shared between instances.
export const protectedAIFetch: typeof fetch = async (input, init) => {
  const url=new URL(typeof input==="string" ? input : input instanceof URL ? input.href : input.url);
  const provider=url.hostname==="api.groq.com" ? "groq" : url.hostname==="generativelanguage.googleapis.com" ? "gemini" : "local";
  const circuit=prefix+"circuit:"+provider;
  if (await get(circuit)) throw new Error(SERVICE_MESSAGE);
  await takeGlobalQuota("ai-attempts","AI_GLOBAL_DAILY_ATTEMPTS",100);
  await takeGlobalQuota(provider,"AI_"+provider.toUpperCase()+"_DAILY_ATTEMPTS",50);
  try {
    const res=await fetch(input,init);
    if ([401,403,429].includes(res.status)||res.status>=500) await set(circuit,"1",res.status===429?120:60);
    return res;
  } catch(error) { await set(circuit,"1",60).catch(()=>{}); throw error; }
};
export async function sharedResearch<T>(key:string,identity:string,ttl:number,parse:(raw:unknown)=>T,run:()=>Promise<T>):Promise<T> {
  const read=async()=>{ const hit=await get(key); if(!hit)return null; try{return parse(JSON.parse(hit));}catch{return null;} };
  const hit=await read(); if(hit!==null)return hit;
  const lock=key+":lock", token=randomUUID();
  if(!await set(lock,token,60,true)) throw new Error("A pesquisa já está em andamento. Tente novamente em instantes.");
  try {
    const second=await read(); if(second!==null)return second;
    await takeUserQuota(identity);
    const value=parse(await run());
    await set(key,JSON.stringify(value),ttl);
    return value;
  } finally { await release(lock,token).catch(()=>{}); }
}
