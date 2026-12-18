import { it, expect } from "vitest";
import { calculatePanelCutLayout, calculateLinearCutLayout, computeWorkshopSheetQuote, computePlanTakeoff, type PlanTrace } from "../src";

const part = { id:"x", label:"X", quantity:2, lengthMm:498.5 };
const linear = { stockLengthMm:1000, sawKerfMm:2, miterKerfExtraMm:1, reusableOffcutMm:50, parts:[part] };
it("distinguishes an exact fit from 0.002 mm excess and does not apply the miter allowance twice",()=>{
  const fit=calculateLinearCutLayout(linear);
  expect(fit.stockCount).toBe(1);
  expect(calculateLinearCutLayout(fit.input).stockCount).toBe(1);
  expect(calculateLinearCutLayout({...linear,parts:[{...part,lengthMm:498.501}]}).stockCount).toBe(2);
  expect(calculateLinearCutLayout({...linear,parts:[{...part,lengthMm:998,quantity:1}]}).stock[0]?.offcutMm).toBe(0);
  const tooMany=calculateLinearCutLayout({...linear,parts:[{...part,quantity:501}]});
  expect(tooMany.errors.length).toBeGreaterThan(0);
  expect(tooMany.stockCount).toBe(0);
});

const panel = { stockWidthMm:1000,stockHeightMm:2000,kerfMm:3,edgeTrimMm:5,minReusableOffcutMm:100,allowRotation:false };
const sheet = { id:"x", label:"sheet", widthMm:990,heightMm:1990,quantity:1 };
it("counts the four actual trim passes and preserves over-limit parts",()=>{
  const r=calculatePanelCutLayout({...panel,parts:[sheet]});
  expect(r.totalCutLengthMm).toBe(5980);
  const over=calculatePanelCutLayout({...panel,parts:[{...sheet,widthMm:990.01}]});
  expect(over.totalPieces).toBe(0);
  expect(over.unplacedParts[0]?.quantity).toBe(1);
  const large=calculatePanelCutLayout({...panel,parts:[{...sheet,widthMm:30,heightMm:30,quantity:415}]});
  expect(large.totalPieces+large.unplacedParts.reduce((a,b)=>a+b.quantity,0)).toBe(415);
});
it("prices banding by actual length before rounding money",()=>{
  const q=computeWorkshopSheetQuote({sheetsCount:1,sheetUnitPrice:0,parts:[{...sheet,widthMm:500,heightMm:501,edgeBanding:"two_long"}],
    edgeBandingRatePerM:100,setupFee:0,minimumOrder:0});
  expect(q.edgeBandingCost).toBe(100.2);
});
const calibration={p1:{x:0,y:0},p2:{x:100,y:0},realLengthMm:1000};
const plan={marketStandard:"eu",unitSystem:"metric",calibration,wallHeightMm:2500,slabThicknessMm:100} as const;
function rect(id:string,width:number,wastePercent:number,isDeduction=false,room="Kitchen"):PlanTrace {
  return {id,label:id,room,kind:"area",trade:"flooring",isDeduction,wastePercent,
    points:[{x:0,y:0},{x:width,y:0},{x:width,y:100},{x:0,y:100}]};
}
it("weights individual waste allowances and keeps room deductions separate",()=>{
  const traces=[rect("1",1000,0),rect("2",1000,50),rect("3",100,0,true),rect("4",300,0,true,"Other")];
  for(const rows of [traces,[...traces].reverse()]){
    const r=computePlanTakeoff({...plan,traces:rows});
    expect(r.netAreaM2).toBe(19);
    expect(r.materials[0]?.purchaseCount).toBe(Math.ceil(19*1.25/2.13));
  }
  expect(computePlanTakeoff({...plan,traces,calibration:{...calibration,p2:calibration.p1}}).materials).toEqual([]);
});
