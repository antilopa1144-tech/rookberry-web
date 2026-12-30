import type { PanelCutResult } from "../layouts/panel-cut";
import { MM_PER_INCH } from "../units/dimension";

export interface PanelCutDxfOptions {
  /** Output drawing units: "mm" (metric) or "in" (US imperial). Default "mm". */
  units?: "mm" | "in";
  /** Include reusable offcut rectangles on REUSABLE_OFFCUTS layer. Default true. */
  includeOffcuts?: boolean;
  /** Include part labels on PART_LABELS layer. Default true. */
  includeLabels?: boolean;
  /** Horizontal gap between multi-sheet layouts in mm. Default 150 mm. */
  sheetGapMm?: number;
  /** Rectangular openings in unrotated part coordinates, measured from the upper left. */
  openings?: readonly {partId:string;back:number;along:number;depth:number;width:number}[];
}

function fmtCoord(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : "0.000";
}

function sanitizeDxfText(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function emitClosedRectPolyline(
  lines: string[],
  layer: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const x2 = x + w;
  const y2 = y + h;
  lines.push(
    "0",
    "POLYLINE",
    "8",
    layer,
    "66",
    "1",
    "70",
    "1", // Closed polyline flag
  );
  const corners: Array<[number, number]> = [
    [x, y],
    [x2, y],
    [x2, y2],
    [x, y2],
  ];
  for (const [cx, cy] of corners) {
    lines.push("0", "VERTEX", "8", layer, "10", fmtCoord(cx), "20", fmtCoord(cy), "30", "0.000");
  }
  lines.push("0", "SEQEND", "8", layer);
}

function emitText(
  lines: string[],
  layer: string,
  x: number,
  y: number,
  height: number,
  text: string,
): void {
  const clean = sanitizeDxfText(text);
  if (!clean) return;
  lines.push(
    "0",
    "TEXT",
    "8",
    layer,
    "10",
    fmtCoord(x),
    "20",
    fmtCoord(y),
    "30",
    "0.000",
    "40",
    fmtCoord(height),
    "1",
    clean,
  );
}

/**
 * Generates an AutoCAD R12 (AC1009) ASCII DXF compatible with Fusion 360,
 * Vectric VCarve/Aspire, Carbide Create, Easel, SheetCAM, LibreCAD, and AutoCAD.
 *
 * Layers:
 * - STOCK_SHEET: sheet perimeter rectangles (color 8, gray)
 * - CUT_PARTS: closed part perimeter polylines (color 7, white/black)
 * - REUSABLE_OFFCUTS: reusable scrap rectangles (color 3, green)
 * - PART_LABELS: text identifiers & dimensions (color 1, red)
 */
export function generatePanelCutDxf(
  result: PanelCutResult,
  options: PanelCutDxfOptions = {},
): string {
  const units = options.units ?? "mm";
  const includeOffcuts = options.includeOffcuts ?? true;
  const includeLabels = options.includeLabels ?? true;
  const sheetGapMm = options.sheetGapMm ?? 150;
  const scale = units === "in" ? 1 / MM_PER_INCH : 1;

  const stockW = result.input.stockWidthMm * scale;
  const stockH = result.input.stockHeightMm * scale;
  const gap = sheetGapMm * scale;

  const lines: string[] = [
    // HEADER
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$ACADVER",
    "1",
    "AC1009",
    "9",
    "$MEASUREMENT",
    "70",
    units === "in" ? "0" : "1",
    "9",
    "$INSUNITS",
    "70",
    units === "in" ? "1" : "4",
    "0",
    "ENDSEC",

    // TABLES (Layers)
    "0",
    "SECTION",
    "2",
    "TABLES",
    "0",
    "TABLE",
    "2",
    "LAYER",
    "70",
    options.openings?.length ? "5" : "4",
  ];

  const layerDefs: Array<{ name: string; color: string }> = [
    { name: "STOCK_SHEET", color: "8" },
    { name: "CUT_PARTS", color: "7" },
    { name: "REUSABLE_OFFCUTS", color: "3" },
    { name: "PART_LABELS", color: "1" },
  ];

  if(options.openings?.length)layerDefs.push({name:"OPENINGS",color:"5"});
  for (const l of layerDefs) {
    lines.push(
      "0",
      "LAYER",
      "2",
      l.name,
      "70",
      "0",
      "62",
      l.color,
      "6",
      "CONTINUOUS",
    );
  }

  lines.push("0", "ENDTAB", "0", "ENDSEC");

  // ENTITIES
  lines.push("0", "SECTION", "2", "ENTITIES");

  for (const sheet of result.sheets) {
    const offsetX = (sheet.index - 1) * (stockW + gap);

    // Sheet outer boundary
    emitClosedRectPolyline(lines, "STOCK_SHEET", offsetX, 0, stockW, stockH);

    if (includeLabels) {
      const sheetHeaderH = Math.max(units === "in" ? 0.9 : 22, stockH * 0.016);
      emitText(
        lines,
        "PART_LABELS",
        offsetX,
        stockH + sheetHeaderH * 0.8,
        sheetHeaderH,
        `SHEET #${sheet.index} (${sheet.placements.length} pcs, ${sheet.wastePercent}% waste)`,
      );
    }

    // Reusable offcuts
    if (includeOffcuts) {
      for (const off of sheet.offcuts) {
        if (!off.reusable) continue;
        const ox = offsetX + off.xMm * scale;
        // Convert top-down UI Y to standard CAD bottom-up Y
        const oy = (result.input.stockHeightMm - off.yMm - off.heightMm) * scale;
        emitClosedRectPolyline(
          lines,
          "REUSABLE_OFFCUTS",
          ox,
          oy,
          off.widthMm * scale,
          off.heightMm * scale,
        );
      }
    }

    // Nested parts
    sheet.placements.forEach((p, idx) => {
      const px = offsetX + p.xMm * scale;
      const py = (result.input.stockHeightMm - p.yMm - p.heightMm) * scale;
      const pw = p.widthMm * scale;
      const ph = p.heightMm * scale;

      emitClosedRectPolyline(lines, "CUT_PARTS", px, py, pw, ph);

      for(const hole of options.openings??[]){
        if(hole.partId!==p.partId)continue;
        if(p.rotated || hole.back<0 || hole.along<0 || hole.back+hole.depth>p.widthMm+1e-6 || hole.along+hole.width>p.heightMm+1e-6)
          throw new RangeError("Opening outside unrotated panel");
        emitClosedRectPolyline(lines,"OPENINGS",px+hole.back*scale,py+ph-(hole.along+hole.width)*scale,hole.depth*scale,hole.width*scale);
      }

      if (includeLabels) {
        const minSide = Math.min(pw, ph);
        const textH = Math.min(units === "in" ? 0.75 : 18, Math.max(units === "in" ? 0.2 : 5, minSide * 0.14));
        const dimLabel =
          units === "in"
            ? `${(p.widthMm / MM_PER_INCH).toFixed(2)}x${(p.heightMm / MM_PER_INCH).toFixed(2)}in`
            : `${Math.round(p.widthMm)}x${Math.round(p.heightMm)}mm`;
        const fullLabel = `#${idx + 1} ${p.label} (${dimLabel})${p.rotated ? " [R]" : ""}`;
        emitText(lines, "PART_LABELS", px + textH * 0.5, py + ph * 0.5 - textH * 0.4, textH, fullLabel);
      }
    });
  }

  lines.push("0", "ENDSEC", "0", "EOF", "");
  return lines.join("\r\n");
}
