import { ANTT_CSV,parseAnttCsv,matchAnttTolls,type AnttPlaza } from "./antt-tolls.ts";
import { ANTT_REVIEWED_PLAZAS, REVIEWED_AT, VIA_CRISTAIS_LOCATION_SOURCE, tariffsForPlazas } from "../data/antt-tariffs.ts";
import type { TollVehicleClass } from "../data/tolls.ts";
type AnttCache={plazas:AnttPlaza[];fetchedAt:string};
let cache:AnttCache|null=null;
let retryAfter=0;
let pending:Promise<AnttCache>|null=null;
async function load():Promise<AnttCache>{if(cache&&Date.now()-Date.parse(cache.fetchedAt)<86400000)return cache;if(pending)return pending;if(Date.now()<retryAfter){if(cache&&Date.now()-Date.parse(cache.fetchedAt)<7*86400000)return cache;throw new Error("ANTT temporariamente indisponível");}
 pending=(async()=>{const response=await fetch(ANTT_CSV,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw new Error("ANTT indisponível");const bytes=await response.arrayBuffer();if(bytes.byteLength>2_000_000)throw new Error("Arquivo ANTT muito grande");let text=new TextDecoder().decode(bytes);if(text.includes("\uFFFD"))text=new TextDecoder("windows-1252").decode(bytes);const plazas=parseAnttCsv(text);cache={plazas,fetchedAt:new Date().toISOString()};return cache;})().finally(()=>{pending=null;});
 try{return await pending;}catch(error){retryAfter=Date.now()+300000;if(cache&&Date.now()-Date.parse(cache.fetchedAt)<7*86400000)return cache;throw error;}}
export async function verifyAnttRoute(geometry:{lat:number;lon:number}[],vehicle:TollVehicleClass){try {const data=await load();return matchAnttTolls(geometry,data.plazas,tariffsForPlazas(data.plazas),vehicle,data.fetchedAt);}
 catch {const result=matchAnttTolls(geometry,ANTT_REVIEWED_PLAZAS,tariffsForPlazas(ANTT_REVIEWED_PLAZAS),vehicle,`${REVIEWED_AT}T12:00:00Z`);return {...result,source:VIA_CRISTAIS_LOCATION_SOURCE,fallback:true};}}
