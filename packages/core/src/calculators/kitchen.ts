import { computeCabinetBox, createDefaultCabinetBoxInput, cabinetFrontGeometry } from "./cabinet-box";
import { calculatePanelCutLayout, PANEL_STOCK_PRESETS, type PanelCutPartInput } from "../layouts/panel-cut";
import type { MarketStandard } from "../types/region";

export type KitchenRow = "Back" | "Left" | "Right" | "Upper";
export const worktops = {
  Laminate:{thickness:38, color:0xbba48a},
  Quartz:{thickness:30, color:0xeeeae0},
  Granite:{thickness:30, color:0x454549},
  Oak:{thickness:40, color:0xc38c54},
  "Solid surface":{thickness:20, color:0xc4cdcc}
};
export type Opening = {kind:"Sink"|"Cooktop"|"Custom";width:number;depth:number;back:number;start:number};
export type KitchenUnit = { opening?:Opening; width:number; shelves:number; face:"Open"|"Single"|"Pair"|"Sliding" };
export type Kitchen = {
  market:MarketStandard; shape:"Straight"|"L left"|"L right"|"U";
  rows:Record<KitchenRow,KitchenUnit[]>; depth:number; height:number; corner:number;
  material?:keyof typeof worktops; stockDepth?:number; returnOverhang?:number;
  upperHeight:number; gap:number; top:number; overhang:number; stock:number; kerf:number;
};
export function defaultKitchen(market:MarketStandard):Kitchen {
  const us=market==="us";
  const unit=(width:number,face:KitchenUnit["face"],shelves=1)=>({width,face,shelves});
  const w=us?609.6:600;
  return {market,shape:"L left",depth:w,height:us?876.3:870,corner:us?1066.8:1050,
    upperHeight:us?762:720,gap:us?457.2:460,top:us?38.1:38,overhang:us?38.1:40,
    stock:us?3048:3050,kerf:PANEL_STOCK_PRESETS[market][0]!.kerfMm,
    rows:{Back:[unit(w,"Pair"),unit(w*1.5,"Sliding"),unit(w*.75,"Single")],
      Left:[unit(w,"Pair"),unit(w*.75,"Single")],Right:[unit(w,"Pair"),unit(w,"Open",2)],
      Upper:[unit(w,"Pair",2),unit(w*1.5,"Open",2),unit(w*.75,"Single",2)]}};
}
export function planKitchen(k:Kitchen) {
  const defaults=createDefaultCabinetBoxInput(k.market);
  const stock=PANEL_STOCK_PRESETS[k.market][0]!;
  const t=defaults.materialThicknessMm, r=defaults.doorRevealMm;
  const left=k.shape==="L left"||k.shape==="U", right=k.shape==="L right"||k.shape==="U";
  const sum=(row:KitchenRow)=>k.rows[row].reduce((n,u)=>n+u.width,0);
  const span=sum("Back"), start=left?k.corner:0, width=start+span+(right?k.corner:0);
  const offset=k.depth+(k.market==="us"?76.2:75);
  const topDepth=k.depth+k.overhang;
  const returnDepth=k.depth+(k.returnOverhang??k.overhang);
  const material=k.material??"Quartz";
  const stockDepth=k.stockDepth??Math.max(topDepth,left||right?returnDepth:0);
  const length=Math.max(k.depth,left?offset+sum("Left"):0,right?offset+sum("Right"):0);
  const problems:string[]=[];
  if ((left||right)&&k.corner-offset<250) problems.push("Increase the blind corner width to leave at least 250 mm for the door.");
  if (sum("Upper")>span+1e-6) problems.push("Upper cabinets extend beyond the straight back run. Shorten the upper row.");
  if (left&&right&&width-2*returnDepth<900) problems.push("Less than 900 mm between counters. Check aisle and opening clearances.");
  const parts:Record<string,PanelCutPartInput[]>={Case:[],Fronts:[],Backs:[],Counters:[]};
  const items:{key:string;row:KitchenRow;index:number;x:number;y:number;depth:number;height:number;unit:KitchenUnit;blind:string;door:number;doorHeight:number;count:number}[]=[];
  const tops:{row:KitchenRow;x:number;length:number;key:string;depth:number}[]=[];
  const holes:(Opening & {module:string;partId:string;along:number;valid:boolean})[]=[];
  const hardware={hinges:0,pulls:0,tracks:0,pins:0};
  function add(row:KitchenRow,index:number,x:number,unit:KitchenUnit,blind="") {
    const upper=row==="Upper";
    if(unit.opening)unit={...unit,shelves:0};
    const key=blind?"Corner "+blind:row+" "+(index+1);
    const depth=upper?Math.min(k.depth,k.market==="us"?304.8:320):k.depth;
    const height=upper?k.upperHeight:k.height;
    const b=computeCabinetBox({...defaults,style:upper?"wall_cabinet":"base_cabinet",widthMm:unit.width,
      heightMm:height,depthMm:depth,toeKickHeightMm:upper?0:defaults.toeKickHeightMm,
      shelfCount:unit.shelves,includeDoors:unit.face!=="Open",doorCount:unit.face==="Single"?1:2,
      frontMode:unit.face==="Sliding"?"sliding":"hinged"});
    const f=cabinetFrontGeometry(b.input);
    const door=blind?unit.width-offset-2*r:f.width;
    for(const p of b.allParts){
      const group=p.id==="cab-doors"?"Fronts":p.thicknessGroup==="back"?"Backs":"Case";
      parts[group]!.push({...p,id:key+"-"+p.id,label:key+" / "+(unit.opening&&p.id==="cab-stretchers"?"Vertical top rail":p.label),widthMm:group==="Fronts"?door:p.widthMm,
        heightMm:group==="Fronts"?f.height:p.heightMm});
    }
    if(blind) {
      parts.Fronts!.push({id:key+"-blank",label:key+" / Fixed blind",widthMm:offset-r,heightMm:f.height,quantity:1,canRotate:false});
      parts.Fronts!.push({id:key+"-filler",label:key+" / Return filler",widthMm:offset-k.depth-t,heightMm:f.height,quantity:1,canRotate:false});
    }
    hardware.hinges+=b.hardware.euroHinges;
    hardware.pulls+=b.hardware.doorPulls;
    hardware.tracks+=Number(f.sliding);
    hardware.pins+=b.hardware.shelfPins;
    items.push({key,row,index,x,y:upper?k.height+k.top+k.gap:0,depth,height,unit,blind,door,doorHeight:f.height,count:f.count});
  }
  function run(row:KitchenRow,x:number){
    k.rows[row].forEach((unit,i)=>{add(row,i,x,unit);x+=unit.width;});
  }
  const corner:KitchenUnit={width:k.corner,shelves:1,face:"Single"};
  if(left) add("Back",-1,0,corner,"Left");
  run("Back",start);
  if(right) add("Back",-1,start+span,corner,"Right");
  run("Upper",start);
  if(left)run("Left",offset);
  if(right)run("Right",offset);
  for(const row of ["Back","Left","Right"] as const){
    const units=items.filter(m=>m.row===row);
    const depth=row==="Back"?topDepth:returnDepth;
    let from=row==="Back"?0:topDepth, end=from;
    function segment(){
      const key=row+" top "+(tops.length+1);
      tops.push({key,row,x:from,length:end-from,depth});
      parts.Counters!.push({id:key,label:key+" / "+material,widthMm:depth,heightMm:end-from,quantity:1,canRotate:false});
      from=end;
    }
    for(const u of units){
      if(u.x+u.unit.width-from>k.stock+1e-6 && end>from)segment();
      end=u.x+u.unit.width;
    }
    if(end>from)segment();
  }
  for(const item of items) {
    const cut=item.unit.opening;
    if(!cut)continue;
    const top=tops.find(a=>a.row===item.row&&item.x>=a.x-1e-6&&item.x<a.x+a.length-1e-6);
    if(!top) {problems.push(item.key+": no worktop segment.");continue;}
    const along=item.x+cut.start-top.x;
    const errors:string[]=[];
    if(cut.start<t || cut.start+cut.width>item.unit.width-t) errors.push("side panel conflict");
    if(cut.back<t || cut.back+cut.depth>k.depth-t) errors.push("vertical rail conflict");
    if(along<0||along+cut.width>top.length||cut.back<0||cut.back+cut.depth>top.depth)errors.push("crosses seam or edge");
    if(errors.length)problems.push(item.key+" / "+cut.kind+": "+errors.join(", ")+". Resize or reposition the opening.");
    holes.push({...cut,module:item.key,partId:top.key,along,valid:!errors.length});
  }
  const gross=tops.reduce((a,b)=>a+b.length*b.depth,0)/1e6;
  const net=gross-holes.filter(h=>h.valid).reduce((a,b)=>a+b.width*b.depth,0)/1e6;
  const groups=Object.entries(parts).filter(([,p])=>p.length).map(([name,p])=>{
    const counter=name==="Counters";
    const layout=calculatePanelCutLayout({parts:p,stockWidthMm:counter?stockDepth:stock.widthMm,
      stockHeightMm:counter?k.stock:stock.heightMm,kerfMm:k.kerf,edgeTrimMm:0,
      minReusableOffcutMm:stock.minReusableOffcutMm,allowRotation:!counter});
    if(layout.unplacedParts.length)problems.push(name+" do not fit. Check "+layout.unplacedParts[0]!.label+" and stock size.");
    return {name,layout,thickness:counter?k.top:name==="Backs"?defaults.backThicknessMm:t};
  });
  return {material,holes,gross,net,returnDepth,stockDepth,items,tops,groups,width,length,left,right,start,span,topDepth,offset,problems,hardware,t,r,
    kick:defaults.toeKickHeightMm,totalHeight:k.rows.Upper.length?k.height+k.top+k.gap+k.upperHeight:k.height+k.top,
    pieces:groups.reduce((n,g)=>n+g.layout.input.parts.reduce((a,p)=>a+p.quantity,0),0)};
}
export type KitchenPlan=ReturnType<typeof planKitchen>;
