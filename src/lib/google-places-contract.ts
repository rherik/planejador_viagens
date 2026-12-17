import { z } from "zod";
export const placesInput=z.object({query:z.string().trim().min(3).max(150),fuel:z.boolean().default(false)});
const money=z.object({currencyCode:z.string(),units:z.string().optional(),nanos:z.number().int().optional()});
const price=z.object({type:z.string(),price:money,updateTime:z.string().optional()});
const place=z.object({id:z.string(),displayName:z.object({text:z.string()}).optional(),formattedAddress:z.string().optional(),rating:z.number().min(1).max(5).optional(),userRatingCount:z.number().int().nonnegative().optional(),googleMapsUri:z.string().optional(),attributions:z.array(z.object({provider:z.string().optional(),providerUri:z.string().optional()})).optional(),fuelOptions:z.object({fuelPrices:z.array(price).optional()}).optional()});
export const placesResponse=z.object({places:z.array(place).max(5).optional()});
export type GooglePlace=z.infer<typeof place>;
export function fuelPriceBRL(price:z.infer<typeof money>){if(price.currencyCode!=="BRL")return null;const v=Number(price.units??"0")+(price.nanos??0)/1e9;return Number.isFinite(v)&&v>0?v:null;}
export function safeGoogleLink(raw:string|undefined){try{const u=new URL(raw??"");return u.protocol==="https:"&&(u.hostname==="maps.google.com"||u.hostname==="www.google.com"||u.hostname==="maps.app.goo.gl")?u.href:null;}catch{return null;}}
