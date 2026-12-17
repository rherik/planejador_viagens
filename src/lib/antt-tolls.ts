import type { TollEstimate } from "./route-costs.ts";
import type { TollVehicleClass } from "../data/tolls.ts";
export const ANTT_SOURCE="https://dados.antt.gov.br/pt_BR/dataset/praca-de-pedagio";
export const ANTT_CSV="https://dados.antt.gov.br/dataset/a7e1e12d-f8e8-40cd-bc1f-57973a4a4a6d/resource/9aa29243-c54c-4084-bc3d-c44a75c9bd7e/download/dados-dos-praas-de-pedgio.csv";
type Point={lat:number;lon:number};
export type AnttPlaza=Point&{id:string;name:string;concession:string;road:string;state:string;direction:string;lane:string;km:string};
export type AnttTariff={plazaId:string;carBRL:number|null;motorcycleBRL:number|null;sourceUrl:string;verifiedAt:string;validUntil:string;bothDirections:boolean};
export type AnttMatch=AnttPlaza&{routeKm:number;offsetM:number;amountBRL:number|null;tariff:AnttTariff|null};
export type AnttResult={matches:AnttMatch[];known:TollEstimate|null;fetchedAt:string;source:string;partial:true;fallback?:boolean};
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
export function parseDelimited(text:string,delimiter:string):string[][] {
 const rows:string[][]=[];let row:string[]=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===delimiter){row.push(field);field="";}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field="";}else field+=c;}
 if(quoted)throw new Error("CSV incompleto");row.push(field);if(row.some(Boolean))rows.push(row);return rows;
}
export function parseAnttCsv(text:string):AnttPlaza[] {
 const header=text.replace(/^\uFEFF/,"").split(/\r?\n/)[0];const rows=parseDelimited(text.replace(/^\uFEFF/,""),header.includes(";")?";":",");
 const cols=rows.shift()?.map(normalize)??[];const required=["concessionaria","praca_de_pedagio","latitude","longitude","situacao","sentido","rodovia","uf"];
 if(required.some(c=>!cols.includes(c)))throw new Error("Esquema ANTT alterado");
 const unique=new Map<string,AnttPlaza>();
 for(const row of rows){const get=(key:string)=>row[cols.indexOf(key)]?.trim()??"";const lat=Number(get("latitude").replace(",",".")),lon=Number(get("longitude").replace(",","."));
  if(!["ativo","ativa"].includes(normalize(get("situacao")))||!get("latitude")||!get("longitude")||!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -34||lat>6||lon< -75||lon> -32)continue;
  const name=get("praca_de_pedagio"),concession=get("concessionaria"),road=get("rodovia"),state=get("uf"),direction=get("sentido"),lane=get("tipo_de_pista"),km=get("km_m");if(!name||!concession||!road||!state)continue;
  const id=[concession,name,road,state,km,direction,lane].map(normalize).join(":")+`:${lat.toFixed(5)}:${lon.toFixed(5)}`;
  unique.set(id,{id,name,concession,road,state,direction,lane,km,lat,lon});
 }
 if(!unique.size)throw new Error("Nenhuma praça ativa válida na fonte ANTT");return [...unique.values()];
}
function projection(p:Point,a:Point,b:Point){const scale=Math.cos(p.lat*Math.PI/180)*111.32;const ax=(a.lon-p.lon)*scale,ay=(a.lat-p.lat)*111.32,bx=(b.lon-p.lon)*scale,by=(b.lat-p.lat)*111.32;const dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy;const t=d?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/d)):0;return {t,offset:Math.hypot(ax+t*dx,ay+t*dy)};}
function km(a:Point,b:Point){return Math.hypot((b.lat-a.lat)*111.32,(b.lon-a.lon)*111.32*Math.cos((a.lat+b.lat)*Math.PI/360));}
function validTariff(t:AnttTariff,day:string){try{const host=new URL(t.sourceUrl);return host.protocol==="https:"&&host.hostname.endsWith(".gov.br")&&/^\d{4}-\d{2}-\d{2}$/.test(t.verifiedAt)&&/^\d{4}-\d{2}-\d{2}$/.test(t.validUntil)&&t.verifiedAt<=day&&day<=t.validUntil&&t.bothDirections===true;}catch{return false;}}
export function matchAnttTolls(route:Point[],plazas:AnttPlaza[],tariffs:readonly AnttTariff[],vehicle:TollVehicleClass,fetchedAt:string,day=new Date().toISOString().slice(0,10)):AnttResult {
 const cumulative=[0];for(let i=1;i<route.length;i++)cumulative.push(cumulative[i-1]+km(route[i-1],route[i]));
 const matches:AnttMatch[]=[];
 for(const plaza of plazas){let best:{offset:number;routeKm:number}|null=null;let lastNear=-1;const passes:{offset:number;routeKm:number}[]=[];
  for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i];if(Math.min(a.lat,b.lat)-.003>plaza.lat||Math.max(a.lat,b.lat)+.003<plaza.lat||Math.min(a.lon,b.lon)-.004>plaza.lon||Math.max(a.lon,b.lon)+.004<plaza.lon)continue;
   const p=projection(plaza,a,b);if(p.offset>.15)continue;const routeKm=cumulative[i-1]+p.t*(cumulative[i]-cumulative[i-1]);
   if(best&&routeKm-lastNear>1){passes.push(best);best=null;}lastNear=routeKm;if(!best||p.offset<best.offset)best={offset:p.offset,routeKm};
  }if(best)passes.push(best);
  for(const pass of passes){const directions=normalize(plaza.direction);const candidates=tariffs.filter(t=>t.plazaId===plaza.id&&validTariff(t,day));const tariff=candidates.length===1&&directions.split("_").includes("crescente")&&directions.split("_").includes("decrescente")?candidates[0]:null;
   // A directional or ambiguous plaza is only a candidate, never automatically charged.
   const raw=tariff?(vehicle==="car"?tariff.carBRL:tariff.motorcycleBRL):null;const amountBRL=typeof raw==="number"&&Number.isFinite(raw)&&raw>=0?Math.round(raw*100)/100:null;
   matches.push({...plaza,routeKm:Math.round(pass.routeKm*10)/10,offsetM:Math.round(pass.offset*1000),amountBRL,tariff:amountBRL===null?null:tariff});}
 }
 matches.sort((a,b)=>a.routeKm-b.routeKm);
 // Nearby distinct records may be alternate carriageways/old free-flow replacements. Do not double-charge automatically.
 for(let i=0;i<matches.length;i++){const m=matches[i];if(matches.some((o,j)=>j!==i&&Math.abs(o.routeKm-m.routeKm)<.5&&km(o,m)<.5)){m.amountBRL=null;m.tariff=null;}}
 const items=matches.flatMap(m=>m.amountBRL===null||!m.tariff?[]:[{id:`${m.id}:${m.routeKm}`,name:m.name,concession:m.concession,amountBRL:m.amountBRL,exempt:vehicle==="motorcycle"&&m.amountBRL===0,tariffReference:"ANTT — tarifa conferida (estimativa)",tariffSourceUrl:m.tariff.sourceUrl,tariffUpdatedAt:m.tariff.verifiedAt}]);
 return {matches,known:items.length?{items,plazaCount:items.length,chargedPlazaCount:items.filter(i=>i.amountBRL>0).length,totalBRL:Math.round(items.reduce((sum,i)=>sum+i.amountBRL,0)*100)/100}:null,fetchedAt,source:ANTT_SOURCE,partial:true};
}
