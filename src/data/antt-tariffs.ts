import { parseAnttCsv,type AnttPlaza,type AnttTariff } from "../lib/antt-tolls.ts";
// Official published Via Cristais locations and SUROD 1.093/2026 tariffs.
export const VIA_CRISTAIS_LOCATION_SOURCE="https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/via-cristais/revisoes-e-reajustes/localizacao-das-pracas-de-pedagio";
const tariffSource="https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/via-cristais/revisoes-e-reajustes/tarifas-de-pedagio";
export const REVIEWED_AT="2026-12-17";
const records=[
 ["P1 – PARACATU","17,65",-17.0983,-47.0262,12.10],
 ["P2 – LAGOA GRANDE","91,295",-17.506,-46.5647,12.20],
 ["P3 – JOÃO PINHEIRO","172,985",-17.9458,-46.0343,12.40],
 ["P4 – SÃO GONÇALO DO ABAETÉ","254,1",-18.1327,-45.4082,12.20],
 ["P5 – FELIXLÂNDIA","328,705",-18.5654,-45.0212,12.30],
 ["P6 – CURVELO","405,353",-19.0793,-44.655,12.50],
 ["P7 – CAPIM BRANCO","487,341",-19.6012,-44.222,16.60],
] as const;
export const ANTT_REVIEWED_PLAZAS=parseAnttCsv("concessionaria;praca_de_pedagio;rodovia;uf;km_m;tipo_de_pista;sentido;situacao;latitude;longitude\n"+records.map(r=>`Via Cristais;${r[0]};BR-040;MG;${r[1]};Principal;Crescente/Decrescente;Ativo;${r[2]};${r[3]}`).join("\n"));
// Additional exact-id entries can be maintained here after manual validation.
export const ANTT_TARIFFS:readonly AnttTariff[]=[];
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
export function tariffsForPlazas(plazas:AnttPlaza[]):AnttTariff[]{
 const known:AnttTariff[]=[];
 for(const p of plazas){
  const owner=normalize(p.concession);
  if(!["viacristais","viacristaissa","concessionariadarodoviabelohorizontecristalinasa","concessionariaviacristais","concessionariaviacristaissa"].includes(owner)||normalize(p.road)!=="br040"||normalize(p.state)!=="mg"||normalize(p.lane)!=="principal")continue;
  const i=ANTT_REVIEWED_PLAZAS.findIndex(ref=>{const n=normalize(p.name),full=normalize(ref.name);const code=full.slice(0,2),name=full.slice(2);return (n===full||n===code||n===name)&&Math.hypot((ref.lat-p.lat)*111.32,(ref.lon-p.lon)*105)<.15;});
  if(i<0)continue;
  known.push({plazaId:p.id,carBRL:records[i][4],motorcycleBRL:0,sourceUrl:tariffSource,verifiedAt:REVIEWED_AT,validUntil:"2027-01-17",bothDirections:true});
 }
 return [...ANTT_TARIFFS,...known];
}
