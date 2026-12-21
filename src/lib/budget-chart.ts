import type { TripBudget } from "./trip-budget.ts";
export type ChartPoint = {x:number;y:number};
export function budgetSlices(budget:TripBudget) {
  const rows=budget.rows.filter(row=>typeof row.amount==="number"&&Number.isFinite(row.amount)&&row.amount>0);
  const total=rows.reduce((sum,row)=>sum+row.amount!,0);
  let angle=-Math.PI/2;
  return rows.map((row,index)=>{ const start=angle; const fraction=row.amount!/total; angle=index===rows.length-1?3*Math.PI/2:angle+fraction*2*Math.PI; return {...row,fraction,start,end:angle}; });
}
export function sectorPolygon(cx:number,cy:number,r:number,start:number,end:number):ChartPoint[] {
  const steps=Math.max(2,Math.ceil((end-start)/(Math.PI/90)));
  return [{x:cx,y:cy},...Array.from({length:steps+1},(_,i)=>{const a=start+(end-start)*i/steps;return {x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)};})];
}
