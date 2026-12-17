import { createServerFn } from "@tanstack/react-start";
import { placesInput } from "./google-places-contract.ts";
export const searchGooglePlaces=createServerFn({method:"POST"}).validator((raw:unknown)=>placesInput.parse(raw)).handler(async({data})=>{const {queryGooglePlaces}=await import("./google-places.server.ts");return queryGooglePlaces(data);});
