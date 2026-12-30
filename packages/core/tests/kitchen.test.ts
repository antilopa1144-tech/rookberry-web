import {describe,it,expect} from "vitest";
import {generatePanelCutDxf,defaultKitchen,planKitchen} from "../src";
describe("kitchen runs",()=>{
  for(const shape of ["Straight","L left","L right","U"] as const)it(shape+" preserves panel identities and butt seams",()=>{
    const k=defaultKitchen("eu");k.shape=shape;
    const p=planKitchen(k);
    expect(p.problems).toEqual([]);
    const n=shape==="U"?2:shape==="Straight"?0:1;
    expect(p.items.filter(m=>m.blind)).toHaveLength(n);
    expect(p.width).toBe(1950+n*1050);
    expect(p.tops.reduce((a,t)=>a+t.length,0)).toBe(p.width+(p.left?1085:0)+(p.right?1235:0));
    for(const g of p.groups){
      const cuts=g.layout.sheets.flatMap(s=>s.placements);
      for(const part of g.layout.input.parts)expect(cuts.filter(c=>c.partId===part.id)).toHaveLength(part.quantity);
    }
    expect(p.hardware.tracks).toBe(1);
    expect(p.groups.find(g=>g.name==="Fronts")!.layout.input.parts.filter(a=>a.id.endsWith("blank"))).toHaveLength(n);
  });
  it("divides long tops at a cabinet boundary",()=>{
    const k=defaultKitchen("us");k.stock=2000;
    const p=planKitchen(k);
    expect(p.tops.every(a=>a.length<=2000)).toBe(true);
    expect(p.tops[0]!.length).toBeCloseTo(1066.8+609.6);
    expect(p.problems).toEqual([]);
  });
  it("flags oversized upper rows and insufficient blind access",()=>{
    const k=defaultKitchen("eu");k.corner=900;k.rows.Back.pop();
    expect(planKitchen(k).problems.length).toBeGreaterThanOrEqual(2);
  });
});
describe("counter openings",()=>{
  const base=()=>defaultKitchen("eu");
  const hole={kind:"Sink" as const,width:480,depth:400,start:60,back:100};
  it("measures each return opening from the butt seam and tracks changed depths",()=>{
    const k=base();k.returnOverhang=65;k.material="Oak";k.rows.Left[0]!.opening=hole;
    const p=planKitchen(k);
    expect(p.problems).toEqual([]);
    expect(p.holes[0]).toMatchObject({along:95,valid:true});
    expect(p.gross-p.net).toBeCloseTo(.192);
    expect(p.tops.at(-1)?.depth).toBe(665);
    expect(p.items.find(m=>m.key==="Left 1")!.unit.shelves).toBe(0);
    const g=p.groups.find(g=>g.name==="Counters")!;
    expect(generatePanelCutDxf(g.layout,{openings:p.holes})).toContain("OPENINGS");
    k.overhang=55;
    expect(planKitchen(k).holes[0]!.along).toBe(80);
  });
  it("recalculates from a split piece and rejects side, rail and seam conflicts",()=>{
    const k=base();k.stock=1700;k.rows.Back[1]!.opening=hole;
    const p=planKitchen(k);
    expect(p.holes[0]).toMatchObject({along:60,valid:true});
    k.rows.Back[1]!.opening={...hole,start:600,back:210,width:900};
    expect(planKitchen(k).problems.join()).toMatch(/side panel.*rail.*seam/);
  });
  it("preserves gross purchases and rejects undersized blanks",()=>{
    const k=base();k.stockDepth=620;
    expect(planKitchen(k).problems.join()).toMatch(/Counters/);
    k.stockDepth=650;
    const before=planKitchen(k);
    k.rows.Back[0]!.opening=hole;
    k.rows.Back[1]!.opening={...hole,kind:"Cooktop"};
    const p=planKitchen(k);
    expect(p.gross).toBe(before.gross);
    expect(p.net).toBeCloseTo(p.gross-.384);
    expect(p.groups.at(-1)!.layout.totalSheets).toEqual(before.groups.at(-1)!.layout.totalSheets);
  });
});
