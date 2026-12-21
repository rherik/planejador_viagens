import { getRequest } from "@tanstack/react-start/server";
import { lookupDocumentedVehicleSpec } from "../data/vehicle-catalog.ts";
import { createVehicleFuelLookup } from "./vehicle-fuel-research.server.ts";
import { parseVehicleSpecs, parseFuelEstimate, type FuelLookupInput, type VehicleLookupInput } from "./vehicle-fuel-ai.ts";
import { cacheKey, requestIdentity, sharedResearch, protectedAIFetch, LIMIT_MESSAGE, SERVICE_MESSAGE } from "./ai-availability.server.ts";
function lookup() { return createVehicleFuelLookup({ apiKey:process.env.GROQ_API_KEY, model:process.env.GROQ_RESEARCH_MODEL, geminiApiKey:process.env.GEMINI_API_KEY, geminiModel:process.env.GEMINI_MODEL, fetchImpl:protectedAIFetch }); }
function safeMessage(error:unknown) { return error instanceof Error && (error.message===LIMIT_MESSAGE || error.message===SERVICE_MESSAGE || /^(A pesquisa já está|Não encontramos )/.test(error.message)) ? error.message : SERVICE_MESSAGE; }
export async function lookupVehicleSpecs(input:VehicleLookupInput) {
  try {
    const documented=lookupDocumentedVehicleSpec(input); if(documented)return {ok:true as const,specs:documented};
    const normalized=input.vehicleName.trim().replace(/\s+/g," ").toLocaleLowerCase("pt-BR");
    const key=cacheKey("vehicle",[normalized,input.year,input.vehicleClass,input.fuelType]);
    const specs=await sharedResearch(key,requestIdentity(getRequest()?.headers ?? new Headers()),86400,raw=>{
      const s=parseVehicleSpecs(raw);
      if(s.vehicleName.trim().replace(/\s+/g," ").toLocaleLowerCase("pt-BR")!==normalized || s.year!==input.year || s.vehicleClass!==input.vehicleClass || s.fuelType!==input.fuelType)throw new Error(SERVICE_MESSAGE);
      return s;
    },()=>lookup().vehicle(input));
    return {ok:true as const,specs:{...specs,vehicleName:input.vehicleName}};
  }catch(error){return {ok:false as const,message:safeMessage(error)};}
}
export async function lookupRouteFuelPrice(input:FuelLookupInput) {
  try {
    const estimate=await sharedResearch(cacheKey("fuel",input),requestIdentity(getRequest()?.headers ?? new Headers()),1800,parseFuelEstimate,()=>lookup().fuel(input));
    return {ok:true as const,estimate};
  }catch(error){return {ok:false as const,message:safeMessage(error)};}
}
