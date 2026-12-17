import {it,expect} from "vitest";
import * as c from "../src";

it("shares measured openings and L-shaped ceilings across trades without duplicate primer or studs",()=>{
  const r=c.createDefaultRoomProjectInput("uk","metric");
  const out=c.computeRoomProject({...r,roomLengthMm:6000,roomWidthMm:4000,ceilingHeightMm:2500,
    roomShape:"l-shape",cutoutLengthMm:2000,cutoutWidthMm:2000,doorCount:1,doorWidthMm:1200,doorHeightMm:2000,
    windowCount:1,windowWidthMm:2000,windowHeightMm:1500,paintIncludePrimer:true,paintIncludeCeiling:true,
    drywallIncludeCeiling:true,drywallIncludeFraming:true,trades:{...r.trades,framing:true,lighting:true}});
  const decode=(id:string)=>c.decodeShareState<{input:any}>(new URL("https://rookberry.com"+out.trades.find(t=>t.id===id)!.deepLinkHref).searchParams.get("s")!)!.input;
  const paint=c.computePaint(decode("paint"));
  const drywall=c.computeDrywall(decode("drywall"));
  expect(paint.netWallAreaM2).toBeCloseTo(44.6);
  expect(paint.ceilingAreaM2).toBe(20);
  expect(drywall.geometry.totalCoverageAreaM2).toBeCloseTo(64.6);
  expect(drywall.input.includeFraming).toBe(false);
  expect(out.combinedMaterials.filter(x=>x.id.endsWith("-primer"))).toHaveLength(1);
});

it("double board layers do not double the exposed painted area",()=>{
  const input={...c.createDefaultDrywallInput("us"),includeFinishing:true};
  const count=(layers:1|2)=>c.computeDrywall({...input,layers}).materials.find(m=>m.id==="drywall-primer")?.purchaseCount;
  expect(count(2)).toBe(count(1));
});

it("never counts a short wallpaper roll as one usable drop",()=>{
  const r=c.computeWallpaper({...c.createDefaultWallpaperInput("uk","metric"),wallHeightMm:3000,rollLengthMm:2500});
  expect(r.dropsPerRoll).toBe(0);
  expect(r.rollsToOrder).toBe(0);
  expect(r.materials).toEqual([]);
});

it("packs doubled header cuts separately when two do not fit in a stick",()=>{
  const r=c.computeFraming({...c.createDefaultFramingInput("eu"),wallLengthMm:6400,
    openings:[300,3500].map(offsetMm=>({id:String(offsetMm),kind:"window" as const,offsetMm,widthMm:1200,heightMm:1100,sillHeightMm:600}))});
  expect(r.materials.find(m=>m.id==="frame-headers")?.purchaseCount).toBe(4);
});
