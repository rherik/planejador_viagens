import { getRequest } from "@tanstack/react-start/server";
import { placesInput,placesResponse } from "./google-places-contract.ts";
import { requestIdentity,takeUserQuota,takeGlobalQuota } from "./ai-availability.server.ts";
import type { z } from "zod";
export async function queryGooglePlaces(input:z.infer<typeof placesInput>){
 if(process.env.GOOGLE_PLACES_ENABLED!=="true"||!process.env.GOOGLE_PLACES_API_KEY)return {ok:false as const,message:"Consulta Google Places não habilitada nesta instalação."};
 try{
  await takeUserQuota(requestIdentity(getRequest()?.headers ?? new Headers()),"places");await takeGlobalQuota("places","GOOGLE_PLACES_DAILY_ATTEMPTS",20);
  const fields=["id","displayName","formattedAddress","rating","userRatingCount","googleMapsUri","attributions",...(input.fuel?["fuelOptions"]:[])].map(field=>`places.${field}`).join(",");
  const response=await fetch("https://places.googleapis.com/v1/places:searchText",{method:"POST",headers:{"Content-Type":"application/json","X-Goog-Api-Key":process.env.GOOGLE_PLACES_API_KEY,"X-Goog-FieldMask":fields},body:JSON.stringify({textQuery:input.query,languageCode:"pt-BR",regionCode:"BR",pageSize:5,...(input.fuel?{includedType:"gas_station",strictTypeFiltering:true}:{})}),signal:AbortSignal.timeout(9000),cache:"no-store"});
  if(!response.ok)throw new Error("Places unavailable");
  const parsed=placesResponse.parse(await response.json());return {ok:true as const,places:parsed.places??[]};
 }catch{return {ok:false as const,message:"Consulta indisponível ou limite atingido (2 por hora e 5 em 24 horas). Abra o Google Maps diretamente."};}
}
