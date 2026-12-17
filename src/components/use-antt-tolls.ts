import { useEffect,useState } from "react";
import { checkAnttTolls } from "@/lib/antt-tolls-lookup";
import type { AnttResult } from "@/lib/antt-tolls";
import type { RouteResult } from "@/lib/trip-app-helpers";
import type { TollVehicleClass } from "@/data/tolls";
export function useAnttTolls(route:RouteResult|null,vehicle:TollVehicleClass){
 const [state,setState]=useState<{route:RouteResult;vehicle:TollVehicleClass;result:AnttResult|null;message:string|null}|null>(null);
 useEffect(()=>{if(!route)return;let canceled=false;const timer=setTimeout(()=>{void checkAnttTolls({data:{geometry:route.geometry,vehicle}}).then(r=>{if(!canceled)setState({route,vehicle,result:r.ok?r.result:null,message:r.ok?null:r.message});}).catch(()=>{if(!canceled)setState({route,vehicle,result:null,message:"Consulta ANTT indisponível; informe o valor manualmente."});});},350);return()=>{canceled=true;clearTimeout(timer);};},[route,vehicle]);
 const current=state?.route===route&&state.vehicle===vehicle?state:null;
 return {result:current?.result??null,message:current?.message??null,loading:!!route&&!current};
}
