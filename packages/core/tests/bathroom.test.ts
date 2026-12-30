import {describe,it,expect} from "vitest";
import {fixture,fixtureBounds,checkFixtures,furnishedBath,defaultBath,planBath} from "../src";
describe("bathroom tile takeoff",()=>{
  it("balances all four walls, deductions and niche returns",()=>{
    const b=defaultBath(false),p=planBath(b);
    expect(p.faces).toHaveLength(10);
    expect(p.totals[0]!.area).toBeCloseTo(7.2);
    expect(p.totals[1]!.area).toBeCloseTo(2*(3+2.4)*2.5-.8*2.05-.9*.75+2*.14*(.65+.35));
    expect(p.errors).toEqual([]);
  });
  it("counts a tile around an internal window once",()=>{
    const b=defaultBath(false);
    b.wall={...b.wall,w:3000,h:2500,center:false,offset:0};
    b.openings=[{kind:"Window",wall:"Back",x:500,y:500,w:500,h:500,depth:0}];
    const a=planBath(b).faces[1]!;
    expect(a.cells).toHaveLength(1);
    expect(a.cells[0]!.whole).toBe(false);
    expect(a.cells[0]!.parts.reduce((s,p)=>s+p.w*p.h,0)).toBe(7250000);
  });
  it("does not double deduct intersecting or out of bounds openings",()=>{
    const b=defaultBath(false);
    b.openings.push({...b.openings[0]!},{...b.openings[1]!,x:b.depth});
    expect(planBath(b).errors).toHaveLength(2);
    expect(planBath(b).valid).toHaveLength(3);
  });
  it("rounds boxes only after the spare allowance",()=>{
    const b=defaultBath(false);b.floor.gap=0;
    const floor=planBath(b).totals[0]!;
    expect(floor.whole).toBe(20);
    expect(floor.scenarios.map(s=>s.boxes)).toEqual([5,6,6]);
  });
  it("conserves net area at zero joint in all patterns",()=>{
    const b=defaultBath(true);b.wall.gap=0;b.floor.gap=0;
    for(const n of [0,2,3] as const){
      b.wall.offset=n;
      for(const f of planBath(b).faces)expect(f.cells.flatMap(c=>c.parts).reduce((a,r)=>a+r.w*r.h,0)/1e6).toBeCloseTo(f.area,8);
    }
  });
});
describe("bathroom fixtures",()=>{
  it("fits both starter layouts without changing tile counts",()=>{
    for(const us of [true,false]){
      const room=furnishedBath(us);
      expect(checkFixtures(room)).toEqual([]);
      const before=planBath(room).totals;
      room.fixtures=[];
      expect(planBath(room).totals).toEqual(before);
    }
  });
  it("accounts for rotation, elevation, openings and room bounds",()=>{
    const room=defaultBath(false);
    const tub=fixture("Tub",0,0,1);
    expect(fixtureBounds(tub)).toMatchObject({w:740,h:1650});
    room.fixtures=[tub,fixture("Mirror")];
    expect(checkFixtures(room)).toHaveLength(0);
    room.fixtures[1]!.lift=0;
    expect(checkFixtures(room).join()).toContain("overlaps");
    tub.z=900;
    tub.x=2100;
    expect(checkFixtures(room).join()).toContain("outside");
    expect(checkFixtures(room).join()).toContain("Front door");
  });
});
