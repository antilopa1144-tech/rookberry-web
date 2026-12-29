import { describe, expect, it } from "vitest";
import { wardrobeDefaults, wardrobePlan, wardrobeQuote, type Wardrobe } from "../src/calculators/wardrobe";
import { decodeShareState } from "../src/share/codec";
import type { PanelCutInput } from "../src/layouts/panel-cut";

function valid(w:Wardrobe) {
  const result=wardrobePlan(w,"us");
  if(result.error!==null)throw Error(result.error);
  return result;
}
describe("multi-wall closet",()=>{
  it.each(["Straight","L left","L right","U"] as const)("reserves each inside corner once on both walls for %s",shape=>{
    const w=wardrobeDefaults("us");
    w.shape=shape;
    const plan=valid(w);
    const count=shape==="Straight"?1:shape==="U"?3:2;
    expect(plan.runs).toHaveLength(count);
    expect(plan.back/25.4).toBeCloseTo(72-(count-1)*20);
    for(const run of plan.runs.slice(1))expect(run.input.width/25.4).toBeCloseTo(64);
    expect(plan.groups[0]!.parts.filter(r=>r.id.endsWith("uprights")).reduce((n,r)=>n+r.quantity,0)).toEqual(4+3*(count-1));
  });
  it("rejects overlapping returns and fixed widths beyond the remaining room",()=>{
    const w=wardrobeDefaults("us");
    w.shape="U";
    w.main.width=2*w.main.depth;
    expect(wardrobePlan(w,"us").error).toBeTruthy();
    w.main.width=1700;
    w.main.bays[1]!.width=800;
    expect(wardrobePlan(w,"us").error).toBeTruthy();
  });
  it("includes the stack cap, all three material groups and the slide allowance",()=>{
    const w=wardrobeDefaults("us");
    w.main.bays[1]={kind:"drawers",width:609.6,shelves:2,inserts:3};
    const plan=valid(w),bay=plan.runs[0]!.plan.bays[1]!;
    expect(bay.shelves.length).toBe(3);
    expect(bay.shelves[0]!/25.4).toBeCloseTo(24.75);
    expect(bay.drawer!.box.width/25.4).toBeCloseTo(23);
    expect(plan.drawers).toBe(3);
    expect(plan.groups.map(g=>g.parts.reduce((n,r)=>n+r.quantity,0))).toEqual([16,12,3]);
    for(const g of plan.groups){
      const job=decodeShareState<PanelCutInput>(g.href!.split("?s=")[1]!)!;
      expect(job.parts).toEqual(g.parts);
    }
    w.main.boxDepth=w.main.depth;
    expect(wardrobePlan(w,"us").error).toBeTruthy();
  });
  it("prices sheet groups only when entered and counts basket openings",()=>{
    const w=wardrobeDefaults("us");
    w.main.bays[1]!.kind="baskets";
    const plan=valid(w);
    expect(plan.baskets).toBe(5);
    const q=wardrobeQuote(plan,{"Case & fronts / sheet":30,Basket:11,"Rod socket":2},"us");
    expect(q.complete).toBe(false);
    expect(q.total).toBe(plan.sheets*30+55+12);
    expect(wardrobeQuote(plan,Object.fromEntries(q.lines.map(l=>[l.label,0])),"us").complete).toBe(true);
  });
  it("keeps all wall groups distinct in a U with drawers on every wall",()=>{
    const w=wardrobeDefaults("us");w.shape="U";w.main.width=3048;
    for(const group of [w.left,w.right,w.main.bays])group[0]={kind:"drawers",width:0,shelves:1,inserts:2};
    const plan=valid(w);
    expect(plan.drawers).toBe(6);
    const ids=plan.groups.flatMap(g=>g.parts.map(r=>r.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.fits).toBe(true);
  });
});
