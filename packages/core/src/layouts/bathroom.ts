import { tileAxisSegments } from "./tile";
import { purchaseCeil } from "../engine/packaging";
export const bathWalls=["Back","Right","Front","Left"] as const;
export type BathWall=typeof bathWalls[number];
export type BathRect={x:number;y:number;w:number;h:number};
export type BathOpening=BathRect & {wall:BathWall;kind:"Door"|"Window"|"Niche";depth:number};
export type BathFinish={w:number;h:number;gap:number;offset:0|2|3;center:boolean;box:number;color:string};
export type BathRoom={width:number;depth:number;height:number;floor:BathFinish;wall:BathFinish;openings:BathOpening[]};
export function defaultBath(us:boolean):BathRoom {
  return {width:us?3048:3000,depth:us?2438.4:2400,height:us?2438.4:2500,
    floor:{w:us?609.6:600,h:us?609.6:600,gap:3,offset:0,center:true,box:4,color:"#817a71"},
    wall:{w:us?609.6:600,h:us?304.8:300,gap:2,offset:2,center:true,box:8,color:"#e4ddd0"},
    openings:[
      {kind:"Door",wall:"Front",x:300,y:0,w:800,h:2050,depth:0},
      {kind:"Window",wall:"Left",x:700,y:1220,w:900,h:750,depth:0},
      {kind:"Niche",wall:"Back",x:1210,y:1060,w:650,h:350,depth:140}
    ]};
}
export function subtractBathRect(a:BathRect,b:BathRect){
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),r=Math.min(a.x+a.w,b.x+b.w),t=Math.min(a.y+a.h,b.y+b.h);
  if(r<=x+1e-7||t<=y+1e-7)return [a];
  return [{...a,h:y-a.y},{...a,y:t,h:a.y+a.h-t},{x:a.x,y,w:x-a.x,h:t-y},{x:r,y,w:a.x+a.w-r,h:t-y}].filter(p=>p.w>1e-7&&p.h>1e-7);
}
type Cell={blank:BathRect;id:number;whole:boolean;parts:BathRect[]};
export type BathFace={name:string;wall:BathWall|"Floor";side:"Main"|"Rear"|"Sill"|"Head"|"West"|"East";opening?:BathOpening;w:number;h:number;area:number;cells:Cell[];base:BathRect[]};
export function planBath(b:BathRoom){
  const faces:BathFace[]=[],errors:string[]=[];
  const span=(wall:BathWall)=>wall==="Back"||wall==="Front"?b.width:b.depth;
  const valid:BathOpening[]=[];
  for(const [i,o] of b.openings.entries()){
    if(o.x<0||o.y<0||o.w<=0||o.h<=0||o.x+o.w>span(o.wall)+1e-6||o.y+o.h>b.height+1e-6||o.kind==="Niche"&&o.depth<=0)
      errors.push(o.kind+" "+(i+1)+" extends beyond "+o.wall+".");
    else if(valid.some(a=>a.wall===o.wall&&subtractBathRect(o,a)[0]!==o))errors.push(o.kind+" "+(i+1)+" overlaps another opening.");
    else valid.push(o);
  }
  let serial=0;
  function face(wall:BathFace["wall"],name:string,w:number,h:number,side:BathFace["side"]="Main",opening?:BathOpening){
    const f=wall==="Floor"?b.floor:b.wall;
    if(!(f.w>0&&f.h>0&&f.gap>=0&&f.box>0)||Math.ceil(w/f.w+1)*Math.ceil(h/f.h+1)+serial>24000){
      errors.push("Check tile sizes or use a coarser layout (24,000 tile limit).");return;
    }
    const holes=side==="Main"?valid.filter(o=>o.wall===wall):[];
    const trim=(r:BathRect)=>holes.reduce((parts,a)=>parts.flatMap(p=>subtractBathRect(p,a)),[r]);
    const base=trim({x:0,y:0,w,h});
    const cells:Cell[]=[];
    const start=f.center?"center":"edge";
    tileAxisSegments(h,f.h,f.gap,start).forEach((row,i)=>{
      const shift=f.offset?(i%f.offset)/f.offset:0;
      for(const col of tileAxisSegments(w,f.w,f.gap,start,shift)){
        const rect={x:col.start,y:row.start,w:col.size,h:row.size};
        const parts=trim(rect);
        if(parts.length)cells.push({blank:rect,id:++serial,whole:row.whole&&col.whole&&parts[0]===rect,parts});
      }
    });
    faces.push({wall,name,side,opening,w,h,base,cells,area:base.reduce((s,p)=>s+p.w*p.h,0)/1e6});
  }
  face("Floor","Floor",b.width,b.depth);
  for(const wall of bathWalls)face(wall,wall,span(wall),b.height);
  valid.forEach((o,i)=>{
    if(o.kind!=="Niche")return;
    for(const side of ["Rear","Head","Sill","West","East"] as const){
      const vertical=side==="West"||side==="East";
      face(o.wall,o.wall+" niche "+(i+1)+" "+side,vertical?o.depth:o.w,vertical||side==="Rear"?o.h:o.depth,side,o);
    }
  });
  const totals=[true,false].map(floor=>{
    const f=floor?b.floor:b.wall;
    const set=faces.filter(a=>(a.wall==="Floor")===floor);
    const cells=set.flatMap(a=>a.cells);
    const whole=cells.filter(c=>c.whole).length;
    return {name:floor?"Floor":"Walls & niches",area:set.reduce((s,a)=>s+a.area,0),whole,cut:cells.length-whole,
      scenarios:[0,10,15].map(extra=>({extra,boxes:purchaseCeil(cells.length*(1+extra/100)/f.box)}))};
  });
  return {faces,valid,totals,errors:[...new Set(errors)]};
}
export type BathPlan=ReturnType<typeof planBath>;
