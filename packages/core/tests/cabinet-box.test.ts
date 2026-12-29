import { decodeShareState } from "../src/share/codec";
import { describe, expect, it } from "vitest";
import { cabinetFrontGeometry, compareCabinetBatch, CABINET_BOX_PRESETS, computeCabinetBox, createDefaultCabinetBoxInput, MM_PER_INCH } from "../src";

describe("computeCabinetBox (Cabinet & Bookshelf Cut-List Generator)", () => {
  it("computes accurate butt-joint US bookshelf carcass, shelves, toe-kick & rabbet back", () => {
    const input = createDefaultCabinetBoxInput("us", "imperial_frac");
    const res = computeCabinetBox(input);

    const sides = res.carcassParts.find((p) => p.id === "cab-sides")!;
    const bottom = res.carcassParts.find((p) => p.id === "cab-bottom")!;
    const shelves = res.carcassParts.find((p) => p.id === "cab-shelves")!;
    const back = res.backParts.find((p) => p.id === "cab-back")!;

    expect(sides.quantity).toBe(2);
    expect(sides.heightMm).toBeCloseTo(72 * MM_PER_INCH, 0);
    // Bottom width = W - 2*t
    expect(bottom.widthMm).toBeCloseTo(36 * MM_PER_INCH - 2 * 18.2, 0);
    expect(shelves.quantity).toBe(4);
    expect(back.quantity).toBe(1);
    expect(res.carcassNesting.totalSheets).toBeGreaterThanOrEqual(1);
    expect(res.sheetOptimizerHref).toMatch(/^\/tools\/sheet-cut-optimizer\?s=/);
  });

  it("adds dado depth to horizontal panels and generates top stretchers + overlay doors for base cabinets", () => {
    const input = {
      ...createDefaultCabinetBoxInput("eu", "metric"),
      style: "base_cabinet" as const,
      widthMm: 800,
      heightMm: 850,
      depthMm: 560,
      materialThicknessMm: 18,
      joinery: "dado" as const,
      dadoDepthMm: 6,
      shelfCount: 1,
      dividerCount: 0,
      toeKickHeightMm: 100,
      includeDoors: true,
      doorCount: 2,
      doorRevealMm: 3,
    };

    const res = computeCabinetBox(input);

    const bottom = res.carcassParts.find((p) => p.id === "cab-bottom")!;
    const stretchers = res.carcassParts.find((p) => p.id === "cab-stretchers")!;
    const doors = res.carcassParts.find((p) => p.id === "cab-doors")!;

    // 800 - 2*18 + 2*6 = 776 mm
    expect(bottom.widthMm).toBe(776);
    expect(stretchers.quantity).toBe(2);
    expect(res.carcassParts.find((p) => p.id === "cab-top")).toBeUndefined();
    // 2 doors across 800 mm with 3*3mm = 9mm reveals -> 395.5 mm each
    expect(doors.quantity).toBe(2);
    expect(doors.widthMm).toBeCloseTo(395.5, 1);
    expect(doors.edgeBanding).toBe("all_four");
    expect(doors.canRotate).toBe(false);
    expect(res.totalEdgeBandingMeters).toBeGreaterThan(5);
    expect(res.hardware.euroHinges).toBe(4);
    expect(res.hardware.hingesPerDoor).toBe(2);
    expect(res.hardware.doorPulls).toBe(2);
    expect(res.hardware.shelfPins).toBe(4);
    expect(res.hardware.edgeBandingRolls).toBeGreaterThanOrEqual(1);
    expect(res.hardwareMaterials.some((m) => m.id === "cab-euro-hinges")).toBe(true);
  });

  it("scales hinges per door to 3 or 4 for tall pantry/wardrobe doors", () => {
    const tall = computeCabinetBox({
      ...createDefaultCabinetBoxInput("eu", "metric"),
      heightMm: 2100,
      toeKickHeightMm: 100,
      includeDoors: true,
      doorCount: 2,
      shelfCount: 5,
    });
    expect(tall.hardware.hingesPerDoor).toBe(4);
    expect(tall.hardware.euroHinges).toBe(8);
    expect(tall.hardware.shelfPins).toBe(20);
  });
});

it("sends a 30-inch base cabinet and its back to separate optimizer jobs", () => {
  const input = { ...createDefaultCabinetBoxInput("us", "imperial_frac"),
    ...CABINET_BOX_PRESETS.us.find(p => p.id === "us-base-30")!.patch };
  const res = computeCabinetBox(input);
  for (const [href, parts] of [[res.sheetOptimizerHref, res.carcassParts], [res.backOptimizerHref, res.backParts]] as const) {
    const token = new URL(href!, "https://example.com").searchParams.get("s")!;
    expect(decodeShareState(token)).toEqual(expect.objectContaining({
      market: "us", v: 1, parts: parts.map(({ id, label, widthMm, heightMm, quantity, canRotate, edgeBanding }) =>
        ({ id, label, widthMm, heightMm, quantity, canRotate, edgeBanding })),
    }));
  }
  expect(computeCabinetBox({ ...input, backStyle: "none" }).backOptimizerHref).toBeNull();
});

describe("combined cabinet cut lists", () => {
  it.each([1, 2, 3, 4] as const)("hands off %i matching units with separate backs", (n) => {
    const box = computeCabinetBox(createDefaultCabinetBoxInput("us", "imperial_frac"));
    const batch = compareCabinetBatch(box, n);
    expect(batch.incomplete).toBe(false);
    expect(batch.separate).toBe(box.carcassNesting.totalSheets * n);
    expect(batch.bandingM).toBeCloseTo(box.totalEdgeBandingMeters * n);
    expect(batch.rolls).toBe(Math.ceil(batch.bandingM * 1.15 / 7.62));
    for (const [url, original] of [[batch.mainHref, box.carcassParts], [batch.backHref!, box.backParts]] as const) {
      const decoded = decodeShareState<{ parts: typeof box.carcassParts }>(url.split("?s=")[1]!)!;
      expect(decoded.parts).toHaveLength(original.length);
      original.forEach((p, i) => expect(decoded.parts[i]).toMatchObject({
        id: p.id, quantity: p.quantity * n, canRotate: p.canRotate, edgeBanding: p.edgeBanding,
      }));
    }
  });
  it("omits a back group for open cabinets", () => {
    const box = computeCabinetBox({ ...createDefaultCabinetBoxInput("us", "imperial_frac"), backStyle: "none" });
    expect(compareCabinetBatch(box, 2)).toMatchObject({ backSheets: 0, backHref: null });
  });
});

describe("kitchen fronts and sheet diagrams", () => {
  const input = { ...createDefaultCabinetBoxInput("eu","metric"), widthMm: 900, heightMm: 800, depthMm: 560,
    toeKickHeightMm: 100, doorRevealMm: 3, includeDoors: true, doorCount: 4, frontMode: "sliding" as const,
    overlapMm: 26, trackDeductionMm: 14 };
  it("uses the same two overlapping leaves in the renderer, optimizer and hardware list", () => {
    const b = computeCabinetBox(input);
    expect(cabinetFrontGeometry(b.input)).toMatchObject({width:460,height:680,count:2,travel:434,span:894});
    expect(b.carcassParts.find(p=>p.id==="cab-doors")).toMatchObject({quantity:2,widthMm:460,heightMm:680});
    expect(b.carcassNesting.sheets.flatMap(s=>s.placements).filter(p=>p.partId==="cab-doors")).toHaveLength(2);
    expect(b.hardware).toMatchObject({euroHinges:0,doorPulls:2});
    expect(b.hardwareMaterials.find(m=>m.id==="cab-bypass")?.purchaseCount).toBe(1);
    expect(compareCabinetBatch(b,1).back?.sheets[0]?.placements[0]?.partId).toBe("cab-back");
  });
  it("drops bypass hardware and deductions for a hinged pair or open case", () => {
    const hinged = computeCabinetBox({...input,frontMode:"hinged",doorCount:2});
    expect(cabinetFrontGeometry(hinged.input)).toMatchObject({width:445.5,height:694,travel:0});
    expect(hinged.hardware.euroHinges).toBe(4);
    const open = computeCabinetBox({...input,includeDoors:false});
    expect(open.hardwareMaterials.some(m=>["cab-pulls","cab-bypass","cab-euro-hinges"].includes(m.id))).toBe(false);
  });
  it("normalizes fractional counts before drawing arrays", () => {
    const b = computeCabinetBox({...input,dividerCount:1.6,shelfCount:1.1});
    expect(b.input).toMatchObject({dividerCount:2,shelfCount:1});
    expect(b.hardware.shelfPins).toBe(12);
  });
});
