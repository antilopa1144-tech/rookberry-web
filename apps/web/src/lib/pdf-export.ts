import {
  formatArea,
  formatLinear,
  formatLiquid,
  formatMm,
  formatVolume,
  formatWeight,
  SITE_CONFIG,
  type AiTakeoffResult,
  type BaseboardTrimResult,
  type ConcreteCalculatorResult,
  type DeckCalculatorResult,
  type DrywallCalculatorResult,
  type FenceCalculatorResult,
  type FramingCalculatorResult,
  type HvacCalculatorResult,
  type InsulationCalculatorResult,
  type LandscapeCalculatorResult,
  type LightingCalculatorResult,
  type LinearCutLayoutResult,
  type MaterialLineItem,
  type PaintCalculatorResult,
  type PanelCutResult,
  type PaperFormat,
  type PaverPatioResult,
  type QuoteResult,
  type RoofingCalculatorResult,
  type Room3DResult,
  type RoomProjectResult,
  type SidingResult,
  type StairCalculatorResult,
  type TileCalculatorResult,
  type UnitSystem,
  type WireGaugeResult,
  type WorkshopPartInput,
  type WorkshopSheetQuoteResult,
} from "@kerfkit/core";
import type { StoredBomItem, StoredQuoteSettings } from "./db";

function toPdfSafeText(text: string): string {
  return text
    .replace(/[Ł]/g, "L")
    .replace(/[ł]/g, "l")
    .replace(/[Ø]/g, "O")
    .replace(/[ø]/g, "o")
    .replace(/[Æ]/g, "AE")
    .replace(/[æ]/g, "ae")
    .replace(/[Œ]/g, "OE")
    .replace(/[œ]/g, "oe")
    .replace(/[Đ]/g, "D")
    .replace(/[đ]/g, "d")
    .replace(/ß/g, "ss")
    .replace(/×/g, "x")
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/[—–]/g, "-")
    .replace(/•/g, "*")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/zł/gi, "PLN ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ");
}

function getPageDimensions(paper: PaperFormat): [number, number] {
  return paper === "letter" ? [612, 792] : [595.28, 841.89];
}

function applyCustomPrices(
  materials: MaterialLineItem[],
  customPrices?: Record<string, number>,
  priceMultiplier = 1,
): MaterialLineItem[] {
  if (!customPrices && priceMultiplier === 1) return materials;
  return materials.map((item) => {
    const overridden = customPrices?.[item.id];
    const base =
      overridden !== undefined && Number.isFinite(overridden) && overridden >= 0
        ? overridden
        : item.defaultUnitPrice;
    return { ...item, defaultUnitPrice: base * priceMultiplier };
  });
}

const BRAND_MARK_URL = "/brand/rookberry-mark-128.png";
let brandMarkBytesPromise: Promise<Uint8Array | null> | null = null;

function loadBrandMarkBytes(): Promise<Uint8Array | null> {
  if (!brandMarkBytesPromise) {
    brandMarkBytesPromise = fetch(BRAND_MARK_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? new Uint8Array(buf) : null))
      .catch(() => null);
  }
  return brandMarkBytesPromise;
}

/**
 * Stamps Rookberry branding onto a finished document and serializes it:
 * - first page: 3D brand mark in the top-right header corner (optional)
 * - every page: hairline footer with brand attribution and page numbers
 */
async function saveBrandedPdf(
  doc: import("pdf-lib").PDFDocument,
  options: { headerMark?: boolean; footerLabel?: string } = {},
): Promise<Uint8Array> {
  const { StandardFonts, rgb } = await import("pdf-lib");
  const headerMark = options.headerMark ?? true;
  const footerLabel = options.footerLabel ?? `${SITE_CONFIG.name} | ${SITE_CONFIG.domain}`;
  const font = await doc.embedFont(StandardFonts.Helvetica);

  let mark: import("pdf-lib").PDFImage | null = null;
  const markBytes = await loadBrandMarkBytes();
  if (markBytes) {
    try {
      mark = await doc.embedPng(markBytes);
    } catch {
      mark = null;
    }
  }

  const pages = doc.getPages();
  const total = pages.length;
  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.5, 0.475, 0.44);
  const hairline = rgb(0.886, 0.867, 0.831);

  pages.forEach((page, index) => {
    const { width, height } = page.getSize();
    const margin = 40;

    if (index === 0 && headerMark && mark) {
      const size = 26;
      page.drawImage(mark, { x: width - margin - size, y: height - 46, width: size, height: size });
    }

    page.drawLine({
      start: { x: margin, y: 32 },
      end: { x: width - margin, y: 32 },
      thickness: 0.5,
      color: hairline,
    });

    let textX = margin;
    if (mark) {
      page.drawImage(mark, { x: margin, y: 17, width: 10, height: 10 });
      textX += 14;
    }
    page.drawText(toPdfSafeText(footerLabel), { x: textX, y: 19.5, size: 7.5, font, color: ink });

    const pageLabel = `Page ${index + 1} of ${total}`;
    const labelW = font.widthOfTextAtSize(pageLabel, 7.5);
    page.drawText(pageLabel, { x: width - margin - labelW, y: 19.5, size: 7.5, font, color: muted });
  });

  return doc.save();
}

function triggerPdfDownload(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadLinearCutPdf(options: {
  result: LinearCutLayoutResult;
  unitSystem: UnitSystem;
  paperFormat: PaperFormat;
  stockLabel: string;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, unitSystem, paperFormat, stockLabel } = options;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;

  const newPage = () => {
    page = doc.addPage([pageW, pageH]);
    y = pageH - 42;
  };

  // Header
  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Linear Cut List & Shop Sheet`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Stock: ${stockLabel} | Kerf: ${formatMm(result.input.sawKerfMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Boards needed: ${result.stockCount} | Waste: ${result.wastePercent}%`,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  // Draw each board diagram
  for (const board of result.stock) {
    if (y < 90) newPage();

    page.drawText(
      toPdfSafeText(
        `Board #${board.index}   Offcut: ${formatMm(board.offcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}${board.reusable ? " (Reusable)" : ""}`,
      ),
      { x: margin, y, size: 10, font: fontBold, color: rgb(0.08, 0.075, 0.067) },
    );
    y -= 10;

    const barH = 24;
    const barY = y - barH;
    page.drawRectangle({
      x: margin,
      y: barY,
      width: contentW,
      height: barH,
      color: rgb(0.965, 0.957, 0.94),
      borderColor: rgb(0.773, 0.741, 0.69),
      borderWidth: 0.75,
    });

    const scale = contentW / result.input.stockLengthMm;
    for (const piece of board.placements) {
      const px = margin + piece.xMm * scale;
      const pw = Math.max(1, piece.lengthMm * scale);
      page.drawRectangle({
        x: px,
        y: barY + 1,
        width: pw,
        height: barH - 2,
        color: rgb(0.918, 0.898, 0.863),
        borderColor: rgb(0.2, 0.19, 0.17),
        borderWidth: 0.6,
      });
      if (pw > 38) {
        const label = toPdfSafeText(
          formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" }),
        );
        page.drawText(label, {
          x: px + 3,
          y: barY + 8,
          size: 7.5,
          font: mono,
          color: rgb(0.08, 0.075, 0.067),
        });
      }
    }

    y = barY - 12;
    const cutsLine = board.placements
      .map(
        (p) =>
          `[ ] ${p.label}: ${formatMm(p.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
      )
      .join("   ");
    page.drawText(toPdfSafeText(cutsLine.slice(0, 105)), {
      x: margin,
      y,
      size: 8,
      font: mono,
      color: rgb(0.44, 0.415, 0.38),
    });
    y -= 18;
  }

  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-cut-list.pdf");
}

export async function downloadDrywallPdf(options: {
  result: DrywallCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;
  const materials = applyCustomPrices(result.materials, customPrices);

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Drywall Takeoff & Shopping List`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Net Area: ${formatArea(result.geometry.netAreaM2, unitSystem)} | Sheet: ${result.sheetPreset.shortLabel} | Scenario: ${result.activeScenario.label}`,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  // Scaled 2D Wall Elevation
  const wallW = result.primarySheetLayout.input.surfaceWidthMm;
  const wallH = result.primarySheetLayout.input.surfaceHeightMm;
  const maxDrawH = 170;
  const scale = Math.min(contentW / wallW, maxDrawH / wallH);
  const drawW = wallW * scale;
  const drawH = wallH * scale;
  const originY = y - drawH;

  page.drawRectangle({
    x: margin,
    y: originY,
    width: drawW,
    height: drawH,
    borderColor: rgb(0.24, 0.225, 0.2),
    borderWidth: 1,
    color: rgb(0.965, 0.957, 0.94),
  });

  const layer1 = result.primarySheetLayout.layers[0]?.placements ?? [];
  for (const p of layer1) {
    const rx = margin + p.xMm * scale;
    const ry = originY + (wallH - p.yMm - p.heightMm) * scale;
    page.drawRectangle({
      x: rx,
      y: ry,
      width: p.widthMm * scale,
      height: p.heightMm * scale,
      color: p.whole ? rgb(0.918, 0.898, 0.863) : rgb(0.961, 0.925, 0.863),
      borderColor: rgb(0.2, 0.19, 0.17),
      borderWidth: 0.6,
    });
  }

  y = originY - 26;
  page.drawText("Store Shopping List (Check off as you load)", {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;

  let grandTotal = 0;
  for (const item of materials) {
    if (y < 60) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
    }
    const lineCost = item.purchaseCount * item.defaultUnitPrice;
    grandTotal += lineCost;
    const line = `[ ] ${item.purchaseCount} ${item.purchaseUnitLabel} - ${item.name} (${item.packSizeLabel})`;
    const price = `${currencySymbol}${lineCost.toFixed(0)}`;
    page.drawText(toPdfSafeText(line.slice(0, 74)), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.13, 0.122, 0.11),
    });
    page.drawText(toPdfSafeText(price), {
      x: pageW - margin - 52,
      y,
      size: 9.5,
      font: mono,
      color: rgb(0.13, 0.122, 0.11),
    });
    y -= 16;
  }

  y -= 6;
  page.drawText(toPdfSafeText(`Estimated Total: ${currencySymbol}${grandTotal.toFixed(0)}`), {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });

  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-drywall-takeoff.pdf");
}

export async function downloadProjectBomPdf(options: {
  projectName: string;
  items: StoredBomItem[];
  paperFormat: PaperFormat;
  currencySymbol: string;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { projectName, items, paperFormat, currencySymbol } = options;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Project Bill of Materials`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(toPdfSafeText(`Project: ${projectName} | Items: ${items.length}`), {
    x: margin,
    y,
    size: 10,
    font,
    color: rgb(0.42, 0.395, 0.36),
  });
  y -= 24;

  let total = 0;
  for (const item of items) {
    if (y < 60) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
    }
    const lineCost = item.purchaseCount * item.unitPrice;
    total += lineCost;
    const mark = item.checked ? "[x]" : "[ ]";
    page.drawText(
      toPdfSafeText(`${mark} ${item.purchaseCount} ${item.purchaseUnitLabel} - ${item.name}`.slice(0, 72)),
      { x: margin, y, size: 9.5, font, color: rgb(0.13, 0.122, 0.11) },
    );
    page.drawText(toPdfSafeText(`${currencySymbol}${lineCost.toFixed(2)}`), {
      x: pageW - margin - 60,
      y,
      size: 9.5,
      font: mono,
      color: rgb(0.13, 0.122, 0.11),
    });
    y -= 16;
  }

  y -= 10;
  page.drawText(toPdfSafeText(`Estimated Total: ${currencySymbol}${total.toFixed(2)}`), {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.604, 0.424, 0.184),
  });

  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-project-bom.pdf");
}

export async function downloadClientQuotePdf(options: {
  projectName: string;
  quote: QuoteResult;
  settings: StoredQuoteSettings;
  taxLabel: string;
  paperFormat: PaperFormat;
  currencySymbol: string;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { projectName, quote, settings, taxLabel, paperFormat, currencySymbol } = options;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  const margin = 42;
  const contentW = pageW - margin * 2;
  let y = pageH - 46;

  const issuer = settings.companyName.trim() || `${SITE_CONFIG.name} Estimate`;
  const client = settings.clientName.trim() || "Valued Client";
  const quoteNum = settings.quoteNumber.trim() || "Q-1001";
  const todayStr = new Date().toISOString().slice(0, 10);

  page.drawText(toPdfSafeText(issuer), {
    x: margin,
    y,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  page.drawText(toPdfSafeText(`PROPOSAL #${quoteNum}`), {
    x: pageW - margin - 130,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.13, 0.122, 0.11),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(`Prepared for: ${client}  |  Project: ${projectName}`),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 14;
  page.drawText(
    toPdfSafeText(`Date: ${todayStr}  |  Valid for ${settings.validDays} days`),
    { x: margin, y, size: 9, font, color: rgb(0.5, 0.475, 0.44) },
  );
  y -= 24;

  // Table header
  page.drawRectangle({
    x: margin,
    y: y - 4,
    width: contentW,
    height: 18,
    color: rgb(0.933, 0.918, 0.886),
  });
  page.drawText("Description", { x: margin + 6, y: y + 1, size: 9, font: fontBold, color: rgb(0.08, 0.075, 0.067) });
  page.drawText("Qty", { x: pageW - margin - 175, y: y + 1, size: 9, font: fontBold, color: rgb(0.08, 0.075, 0.067) });
  page.drawText("Unit", { x: pageW - margin - 120, y: y + 1, size: 9, font: fontBold, color: rgb(0.08, 0.075, 0.067) });
  page.drawText("Amount", { x: pageW - margin - 56, y: y + 1, size: 9, font: fontBold, color: rgb(0.08, 0.075, 0.067) });
  y -= 20;

  for (const line of quote.lines) {
    if (y < 110) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 46;
    }
    page.drawText(toPdfSafeText(line.name.slice(0, 54)), {
      x: margin + 6,
      y,
      size: 9,
      font,
      color: rgb(0.13, 0.122, 0.11),
    });
    page.drawText(toPdfSafeText(`${line.quantity} ${line.unitLabel}`.slice(0, 12)), {
      x: pageW - margin - 175,
      y,
      size: 9,
      font: mono,
      color: rgb(0.39, 0.365, 0.333),
    });
    page.drawText(toPdfSafeText(`${currencySymbol}${line.clientUnitPrice.toFixed(2)}`), {
      x: pageW - margin - 120,
      y,
      size: 9,
      font: mono,
      color: rgb(0.39, 0.365, 0.333),
    });
    page.drawText(toPdfSafeText(`${currencySymbol}${line.clientLineTotal.toFixed(2)}`), {
      x: pageW - margin - 62,
      y,
      size: 9,
      font: mono,
      color: rgb(0.08, 0.075, 0.067),
    });
    y -= 15;
  }

  if (quote.laborTotal > 0) {
    if (y < 110) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 46;
    }
    const laborDesc =
      quote.input.laborHours > 0 && quote.input.laborFlatFee > 0
        ? `Installation Labor (${quote.input.laborHours} hrs @ ${currencySymbol}${quote.input.laborRate}/hr + ${currencySymbol}${quote.input.laborFlatFee} flat)`
        : quote.input.laborHours > 0
          ? `Installation Labor (${quote.input.laborHours} hrs @ ${currencySymbol}${quote.input.laborRate}/hr)`
          : "Installation & Project Labor (Flat Fee)";
    page.drawText(toPdfSafeText(laborDesc.slice(0, 62)), {
      x: margin + 6,
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.13, 0.122, 0.11),
    });
    page.drawText(toPdfSafeText(`${currencySymbol}${quote.laborTotal.toFixed(2)}`), {
      x: pageW - margin - 62,
      y,
      size: 9,
      font: mono,
      color: rgb(0.08, 0.075, 0.067),
    });
    y -= 18;
  }

  // Totals block
  y -= 8;
  page.drawLine({
    start: { x: pageW - margin - 220, y: y + 6 },
    end: { x: pageW - margin, y: y + 6 },
    thickness: 0.8,
    color: rgb(0.773, 0.741, 0.69),
  });

  const totalsX = pageW - margin - 210;
  const valX = pageW - margin - 68;

  page.drawText("Subtotal:", { x: totalsX, y: y - 8, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) });
  page.drawText(toPdfSafeText(`${currencySymbol}${quote.preTaxSubtotal.toFixed(2)}`), {
    x: valX,
    y: y - 8,
    size: 9.5,
    font: mono,
    color: rgb(0.13, 0.122, 0.11),
  });

  page.drawText(toPdfSafeText(`${taxLabel} (${quote.input.taxPercent}%):`), {
    x: totalsX,
    y: y - 24,
    size: 9.5,
    font,
    color: rgb(0.39, 0.365, 0.333),
  });
  page.drawText(toPdfSafeText(`${currencySymbol}${quote.taxAmount.toFixed(2)}`), {
    x: valX,
    y: y - 24,
    size: 9.5,
    font: mono,
    color: rgb(0.13, 0.122, 0.11),
  });

  page.drawText("Total Estimate:", {
    x: totalsX,
    y: y - 44,
    size: 12,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  page.drawText(toPdfSafeText(`${currencySymbol}${quote.grandTotal.toFixed(2)}`), {
    x: valX,
    y: y - 44,
    size: 12,
    font: fontBold,
    color: rgb(0.604, 0.424, 0.184),
  });

  y -= 74;
  if (settings.notes.trim() && y > 80) {
    page.drawText("Scope & Terms:", { x: margin, y, size: 9.5, font: fontBold, color: rgb(0.18, 0.17, 0.15) });
    y -= 13;
    page.drawText(toPdfSafeText(settings.notes.trim().slice(0, 180)), {
      x: margin,
      y,
      size: 8.5,
      font,
      color: rgb(0.42, 0.395, 0.36),
    });
    y -= 28;
  }

  if (y > 60) {
    page.drawText("Client Acceptance Signature: ___________________________    Date: _______________", {
      x: margin,
      y: Math.max(46, y),
      size: 9,
      font,
      color: rgb(0.39, 0.365, 0.333),
    });
  }

  const bytes = await saveBrandedPdf(doc, {
    headerMark: false,
    footerLabel: `Estimate prepared with ${SITE_CONFIG.name} | ${SITE_CONFIG.domain}`,
  });
  triggerPdfDownload(bytes, "rookberry-client-quote.pdf");
}

async function appendMaterialChecklistToPdf(
  doc: import("pdf-lib").PDFDocument,
  startPage: import("pdf-lib").PDFPage,
  startY: number,
  pageSize: [number, number],
  margin: number,
  materials: MaterialLineItem[],
  currencySymbol: string,
  font: import("pdf-lib").PDFFont,
  fontBold: import("pdf-lib").PDFFont,
  mono: import("pdf-lib").PDFFont,
  rgb: typeof import("pdf-lib").rgb,
) {
  const [pageW, pageH] = pageSize;
  let page = startPage;
  let y = startY;

  page.drawText("Store Shopping List", {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;

  for (const item of materials) {
    if (y < 60) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
    }
    const line = `[ ] ${item.purchaseCount} ${item.purchaseUnitLabel} - ${item.name} (${item.packSizeLabel})`;
    const price = `${currencySymbol}${(item.purchaseCount * item.defaultUnitPrice).toFixed(0)}`;
    page.drawText(toPdfSafeText(line.slice(0, 72)), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.13, 0.122, 0.11),
    });
    page.drawText(toPdfSafeText(price), {
      x: pageW - margin - 50,
      y,
      size: 9.5,
      font: mono,
      color: rgb(0.13, 0.122, 0.11),
    });
    y -= 16;
  }

  if (materials.length === 0) {
    page.drawText("Out of standard catalog range - engineered selection required (no items scheduled).", {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.604, 0.424, 0.184),
    });
  }
}

export async function downloadConcretePdf(options: {
  result: ConcreteCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Concrete Volume & Materials Sheet`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Shape: ${result.input.shape.toUpperCase()} | Net: ${formatVolume(result.exactVolumeM3, unitSystem)} | Order: ${result.activeScenario.orderDisplay} (${result.activeScenario.label})`,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-concrete-takeoff.pdf");
}

export async function downloadDeckPdf(options: {
  result: DeckCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Deck Board Layout & Framing Plan`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Area: ${formatArea(result.deckAreaM2, unitSystem)} | Boards: ${result.activeScenario.purchaseBoards} (${result.wastePercent}% cut waste) | Joists: ${result.joistCount}`,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  // Scaled deck board layout
  const maxDrawH = 180;
  const scale = Math.min(contentW / result.runLengthMm, maxDrawH / result.crossWidthMm);
  const drawW = result.runLengthMm * scale;
  const drawH = result.crossWidthMm * scale;
  const originY = y - drawH;

  page.drawRectangle({
    x: margin,
    y: originY,
    width: drawW,
    height: drawH,
    borderColor: rgb(0.24, 0.225, 0.2),
    borderWidth: 1,
    color: rgb(0.965, 0.957, 0.94),
  });

  for (const p of result.placements.slice(0, 600)) {
    page.drawRectangle({
      x: margin + p.xMm * scale,
      y: originY + (result.crossWidthMm - p.yMm - p.widthMm) * scale,
      width: p.lengthMm * scale,
      height: p.widthMm * scale,
      color: p.cut ? rgb(0.961, 0.925, 0.863) : rgb(0.918, 0.898, 0.863),
      borderColor: rgb(0.2, 0.19, 0.17),
      borderWidth: 0.4,
    });
  }

  y = originY - 26;
  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-deck-plan.pdf");
}

export async function downloadTilePdf(options: {
  result: TileCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Tile Layout & Materials Sheet`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Area: ${formatArea(result.roomAreaM2, unitSystem)} | Boxes: ${result.activeScenario.purchaseBoxes} (${result.activeScenario.purchaseTiles} tiles) | Pattern: ${result.input.pattern}`,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  if (result.previewCells.length > 0) {
    const maxDrawH = 180;
    const scale = Math.min(contentW / result.input.roomLengthMm, maxDrawH / result.input.roomWidthMm);
    const drawW = result.input.roomLengthMm * scale;
    const drawH = result.input.roomWidthMm * scale;
    const originY = y - drawH;

    page.drawRectangle({
      x: margin,
      y: originY,
      width: drawW,
      height: drawH,
      borderColor: rgb(0.24, 0.225, 0.2),
      borderWidth: 1,
      color: rgb(0.965, 0.957, 0.94),
    });

    for (const c of result.previewCells.slice(0, 600)) {
      page.drawRectangle({
        x: margin + c.xMm * scale,
        y: originY + (result.input.roomWidthMm - c.yMm - c.heightMm) * scale,
        width: c.widthMm * scale,
        height: c.heightMm * scale,
        color: c.whole ? rgb(0.918, 0.898, 0.863) : rgb(0.961, 0.925, 0.863),
        borderColor: rgb(0.2, 0.19, 0.17),
        borderWidth: 0.4,
      });
    }
    y = originY - 26;
  }

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-tile-layout.pdf");
}

export async function downloadStairsPdf(options: {
  result: StairCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Stair Stringer Blueprint & Cut Sheet`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Risers: ${result.riserCount} @ ${formatMm(result.actualRiserMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Treads: ${result.treadCount} @ ${formatMm(result.input.treadRunMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Throat: ${formatMm(result.throatDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
    ),
    { x: margin, y, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-stair-stringer.pdf");
}

export async function downloadRoofingPdf(options: {
  result: RoofingCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Roofing Pitch & Materials Takeoff`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Area: ${formatArea(result.roofAreaM2, unitSystem)} (${result.roofSquares} sq) | Pitch: ${result.input.pitchRisePer12}:12 (${result.pitchAngleDeg} deg) | Order: ${formatArea(result.activeScenario.areaM2, unitSystem)}`,
    ),
    { x: margin, y, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-roofing-takeoff.pdf");
}

export async function downloadLandscapePdf(options: {
  result: LandscapeCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - ${result.materialSpec.label} Takeoff`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Footprint: ${formatArea(result.totalAreaM2, unitSystem)} | Order: ${result.activeScenario.orderDisplay} (${formatWeight(result.activeScenario.weightKg, result.input.marketStandard)})`,
    ),
    { x: margin, y, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-landscape-takeoff.pdf");
}

export async function downloadRoom3dPdf(options: {
  result: Room3DResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
  priceMultiplier?: number;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices, priceMultiplier = 1 } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - 3D Room & Finish Schedule`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Room: ${formatMm(result.input.roomLengthMm, unitSystem)} x ${formatMm(result.input.roomWidthMm, unitSystem)} x ${formatMm(result.input.ceilingHeightMm, unitSystem)} | Floor: ${formatArea(result.floorAreaM2, unitSystem)} | Net Walls: ${formatArea(result.netWallAreaM2, unitSystem)}`,
    ),
    { x: margin, y, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    applyCustomPrices(result.materials, customPrices, priceMultiplier),
    currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-room-3d-schedule.pdf");
}

async function downloadSimpleChecklistPdf(options: {
  title: string;
  subtitle: string;
  filename: string;
  materials: MaterialLineItem[];
  paperFormat: PaperFormat;
  currencySymbol: string;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pageSize = getPageDimensions(options.paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - ${options.title}`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(toPdfSafeText(options.subtitle), {
    x: margin,
    y,
    size: 9.5,
    font,
    color: rgb(0.39, 0.365, 0.333),
  });
  y -= 28;

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    pageSize,
    margin,
    options.materials,
    options.currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
  );
  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, options.filename);
}

export async function downloadFramingPdf(options: {
  result: FramingCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Wall Framing & Board Feet Sheet",
    subtitle: `Wall: ${formatMm(result.input.wallLengthMm, result.input.unitSystem)} x ${formatMm(result.input.wallHeightMm, result.input.unitSystem)} | Studs: ${result.totalStudSticks} | Volume: ${result.totalBoardFeet} BF`,
    filename: "rookberry-wall-framing.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadPaintPdf(options: {
  result: PaintCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Paint & Primer Shopping Sheet",
    subtitle: `Net Walls: ${formatArea(result.netWallAreaM2, result.input.unitSystem)} | Paint: ${formatLiquid(result.wallPaintLiters, result.input.marketStandard)} (${result.wallPaintPlan.displayName})`,
    filename: "rookberry-paint-takeoff.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadFencePdf(options: {
  result: FenceCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Fence Post, Picket & Concrete Sheet",
    subtitle: `Run: ${formatLinear(result.totalRunMm / 1000, result.input.unitSystem)} | Posts: ${result.postCount} | Pickets: ${result.picketCount} | Concrete: ${result.concreteBags} bags`,
    filename: "rookberry-fence-takeoff.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadLightingPdf(options: {
  result: LightingCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Recessed Lighting Ceiling Plan",
    subtitle: `Room: ${formatArea(result.roomAreaM2, result.input.unitSystem)} | Fixtures: ${result.actualCount} (${result.columns}x${result.rows}) | Output: ${result.achievedLux} lx (${result.achievedFootCandles} fc)`,
    filename: "rookberry-lighting-plan.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadWireGaugePdf(options: {
  result: WireGaugeResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Wire Gauge & Voltage Drop Sheet",
    subtitle: `Circuit: ${result.input.loadAmps}A @ ${result.input.voltage}V (${result.input.phase}) | Wire: ${result.recommendedSize?.shortLabel ?? "Exceeds table"} | Drop: ${result.voltageDropPercent}% (${result.deliveredVoltage}V) | Breaker: ${result.breakerRatingAmps}A`,
    filename: "rookberry-wire-gauge.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadInsulationPdf(options: {
  result: InsulationCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Insulation R-Value & Takeoff Sheet",
    subtitle: `Effective Area: ${formatArea(result.effectiveAreaM2, result.input.unitSystem)} | Spec: ${result.spec.shortLabel} (R-${result.rValueUs} / U=${result.uValueWm2K}) | Order: ${result.activeScenario.purchasePacks} packs`,
    filename: "rookberry-insulation-takeoff.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadPaverPatioPdf(options: {
  result: PaverPatioResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Paver Patio, Base & Edging Takeoff",
    subtitle: `Area: ${formatArea(result.areaM2, result.input.unitSystem)} | Pavers: ${result.activeScenario.purchasePavers} (${result.activeScenario.purchasePacks} packs) | Base: ${formatVolume(result.gravelBaseVolumeM3, result.input.unitSystem)}`,
    filename: "rookberry-paver-patio.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadHvacPdf(options: {
  result: HvacCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "HVAC BTU & Mini-Split Sizing Sheet",
    subtitle: `Area: ${formatArea(result.areaM2, result.input.unitSystem)} | Peak Load: ${result.adjustedBtuPerHr} BTU/h (${result.adjustedKw} kW) | Recommended Unit: ${result.activeScenario.equipmentLabel}`,
    filename: "rookberry-hvac-sizing.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadAiTakeoffPdf(options: {
  result: AiTakeoffResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Multi-Trade Project Takeoff Summary",
    subtitle: `Trades: ${result.modules.map((m) => m.title).join(", ")} | Total Lines: ${result.combinedMaterials.length}`,
    filename: "rookberry-project-takeoff.pdf",
    materials: applyCustomPrices(result.combinedMaterials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadRoomProjectPdf(options: {
  result: RoomProjectResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  const activeTradeNames = result.trades.filter((t) => t.enabled).map((t) => t.title);
  await downloadSimpleChecklistPdf({
    title: `${result.input.roomName || "Room"} — Multi-Trade Takeoff`,
    subtitle: `Floor: ${formatArea(result.geometry.floorAreaM2, result.input.unitSystem)} | Net Walls: ${formatArea(result.geometry.netWallAreaM2, result.input.unitSystem)} | Trades: ${activeTradeNames.join(", ")}`,
    filename: "rookberry-room-multi-trade-takeoff.pdf",
    materials: applyCustomPrices(result.combinedMaterials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadPanelCutPdf(options: {
  result: PanelCutResult;
  stockLabel: string;
  unitSystem: UnitSystem;
  paperFormat: PaperFormat;
  currencySymbol: string;
  unitPrice: number;
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { result, stockLabel, unitSystem, paperFormat, currencySymbol, unitPrice } = options;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);
  const margin = 38;
  const contentW = pageW - margin * 2;

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - 2D Plywood & Sheet Cut Plan`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(
      `Sheet: ${stockLabel} | Kerf: ${formatMm(result.input.kerfMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Total Sheets: ${result.totalSheets} (${currencySymbol}${(result.totalSheets * unitPrice).toFixed(0)}) | Waste: ${result.wastePercent}%`,
    ),
    { x: margin, y, size: 9.5, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  const stockW = result.input.stockWidthMm;
  const stockH = result.input.stockHeightMm;
  const maxDrawW = contentW * 0.65;
  const maxDrawH = 220;

  for (const sheet of result.sheets) {
    const scale = Math.min(maxDrawW / stockW, maxDrawH / stockH);
    const drawW = stockW * scale;
    const drawH = stockH * scale;
    const neededH = drawH + 54;

    if (y - neededH < 48) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
    }

    page.drawText(
      toPdfSafeText(
        `Sheet #${sheet.index} - ${sheet.placements.length} pieces | Used: ${sheet.usedAreaM2} m2 | Waste: ${sheet.wastePercent}%`,
      ),
      { x: margin, y, size: 10.5, font: fontBold, color: rgb(0.08, 0.075, 0.067) },
    );
    y -= 12;

    const originY = y - drawH;
    page.drawRectangle({
      x: margin,
      y: originY,
      width: drawW,
      height: drawH,
      color: rgb(0.965, 0.957, 0.94),
      borderColor: rgb(0.3, 0.28, 0.255),
      borderWidth: 1,
    });

    for (const offcut of sheet.offcuts) {
      if (!offcut.reusable) continue;
      const ox = margin + offcut.xMm * scale;
      const oy = originY + (stockH - offcut.yMm - offcut.heightMm) * scale;
      page.drawRectangle({
        x: ox,
        y: oy,
        width: offcut.widthMm * scale,
        height: offcut.heightMm * scale,
        color: rgb(0.89, 0.98, 0.92),
        borderColor: rgb(0.1, 0.55, 0.3),
        borderWidth: 0.5,
      });
    }

    for (const piece of sheet.placements) {
      const px = margin + piece.xMm * scale;
      const py = originY + (stockH - piece.yMm - piece.heightMm) * scale;
      const pw = piece.widthMm * scale;
      const ph = piece.heightMm * scale;

      page.drawRectangle({
        x: px,
        y: py,
        width: pw,
        height: ph,
        color: rgb(0.918, 0.898, 0.863),
        borderColor: rgb(0.2, 0.19, 0.17),
        borderWidth: 0.8,
      });

      if (pw > 38 && ph > 18) {
        const labelText = toPdfSafeText(
          `${piece.label.slice(0, 12)}${piece.rotated ? " (R)" : ""}`,
        );
        page.drawText(labelText, {
          x: px + 4,
          y: py + ph - 11,
          size: 7,
          font: fontBold,
          color: rgb(0.08, 0.075, 0.067),
        });
        const dimText = toPdfSafeText(
          `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}x${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
        );
        if (ph > 26) {
          page.drawText(dimText, {
            x: px + 4,
            y: py + ph - 20,
            size: 6.5,
            font: mono,
            color: rgb(0.3, 0.28, 0.255),
          });
        }
      }
    }

    // Side checklist beside diagram, continuing seamlessly across columns/pages
    const listX = margin + drawW + 16;
    let listY = y - 10;
    page.drawText(`Cut Checklist (${sheet.placements.length}):`, {
      x: listX,
      y: listY,
      size: 8.5,
      font: fontBold,
      color: rgb(0.18, 0.17, 0.15),
    });
    listY -= 12;

    let placedInSide = 0;
    for (let i = 0; i < sheet.placements.length; i++) {
      if (listY < originY + 8) break;
      const piece = sheet.placements[i]!;
      const dim = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} x ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
      page.drawText(
        toPdfSafeText(`#${i + 1} [ ] ${piece.label.slice(0, 13)} (${dim})${piece.rotated ? " R" : ""}`),
        { x: listX, y: listY, size: 7.5, font: mono, color: rgb(0.24, 0.225, 0.2) },
      );
      listY -= 10.5;
      placedInSide = i + 1;
    }

    y = originY - 22;

    // Paginate any remaining pieces in a full-width 2-column checklist below the sheet diagram
    if (placedInSide < sheet.placements.length) {
      if (y < 76) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 42;
      }
      page.drawText(
        toPdfSafeText(`Sheet #${sheet.index} Checklist Continued (#${placedInSide + 1}-#${sheet.placements.length}):`),
        { x: margin, y, size: 8.5, font: fontBold, color: rgb(0.18, 0.17, 0.15) },
      );
      y -= 13;

      const colW = contentW / 2;
      for (let i = placedInSide; i < sheet.placements.length; i += 2) {
        if (y < 54) {
          page = doc.addPage([pageW, pageH]);
          y = pageH - 42;
        }
        for (let col = 0; col < 2; col++) {
          const idx = i + col;
          if (idx >= sheet.placements.length) break;
          const piece = sheet.placements[idx]!;
          const dim = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} x ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
          page.drawText(
            toPdfSafeText(`#${idx + 1} [ ] ${piece.label.slice(0, 20)} (${dim})${piece.rotated ? " R" : ""}`),
            { x: margin + col * colW, y, size: 7.5, font: mono, color: rgb(0.24, 0.225, 0.2) },
          );
        }
        y -= 11;
      }
      y -= 10;
    }
  }

  const bytes = await saveBrandedPdf(doc);
  triggerPdfDownload(bytes, "rookberry-sheet-cut-plan.pdf");
}

export async function downloadSidingPdf(options: {
  result: SidingResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Siding, Cladding & Exterior Trim Takeoff",
    subtitle: `Net Area: ${formatArea(result.netAreaM2, result.input.unitSystem)} (${result.squaresUs} sq) | Wall: ${formatArea(result.wallAreaM2, result.input.unitSystem)} | Gable: ${formatArea(result.gableAreaM2, result.input.unitSystem)}`,
    filename: "rookberry-siding-takeoff.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadBaseboardTrimPdf(options: {
  result: BaseboardTrimResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Baseboard, Crown & Trim Cut List",
    subtitle: `Net Run: ${formatLinear(result.netLinearM, result.input.unitSystem)} | Corners: ${result.insideCorners} in / ${result.outsideCorners} out | Exact Sticks: ${result.cutList.stockCount}`,
    filename: "rookberry-baseboard-trim.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadWorkshopClientQuotePdf(options: {
  projectTitle?: string;
  stockLabel: string;
  unitSystem: UnitSystem;
  paperFormat: PaperFormat;
  currencySymbol: string;
  quote: WorkshopSheetQuoteResult;
  parts: WorkshopPartInput[];
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { stockLabel, unitSystem, paperFormat, currencySymbol, quote, parts } = options;
  const projectTitle = options.projectTitle?.trim() || "Custom Panel Cutting & Edge Banding";

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.39, 0.365, 0.333);
  const rule = rgb(0.86, 0.84, 0.8);
  const brass = rgb(0.65, 0.41, 0.14);

  const fmtMoney = (v: number) => toPdfSafeText(`${currencySymbol}${v.toFixed(2)}`);
  const edgeLabel = (p: WorkshopPartInput["edgeBanding"]) =>
    p === "all_four" ? "4 sides" : p === "two_long" ? "2 long" : "None";

  page.drawText(toPdfSafeText(`${SITE_CONFIG.name} - Client Cutting Quote`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: ink,
  });
  y -= 18;
  page.drawText(
    toPdfSafeText(`Project: ${projectTitle} | Stock: ${stockLabel} | Date: ${new Date().toISOString().slice(0, 10)}`),
    { x: margin, y, size: 9.5, font, color: muted },
  );
  y -= 24;

  // Pricing summary box (client-facing: never exposes internal shop markup %)
  const summaryRows: Array<[string, string]> = [
    [
      `Sheet Material (${quote.sheetsCount} ${quote.sheetsCount === 1 ? "sheet" : "sheets"} — ${stockLabel})`,
      fmtMoney(quote.sheetsCost),
    ],
  ];
  if (quote.edgeBandingMeters > 0) {
    summaryRows.push([
      `Edge Banding (${formatLinear(quote.edgeBandingMeters, unitSystem)})`,
      fmtMoney(quote.edgeBandingCost),
    ]);
  }
  if (quote.setupFee > 0) {
    summaryRows.push(["Machine Setup & CNC / Panel Saw Prep", fmtMoney(quote.setupFee)]);
  }
  if (quote.markupAmount > 0 && !quote.minimumApplied) {
    summaryRows.push(["Fabrication & Handling", fmtMoney(quote.markupAmount)]);
  }
  if (quote.minimumApplied) {
    summaryRows.push([`Minimum Shop Order Adjustment`, fmtMoney(quote.minimumOrder)]);
  }
  if (quote.taxAmount > 0) {
    summaryRows.push(["Estimated Tax", fmtMoney(quote.taxAmount)]);
  }

  page.drawText("QUOTE SUMMARY", { x: margin, y, size: 9, font: fontBold, color: muted });
  y -= 14;
  for (const [label, amount] of summaryRows) {
    page.drawText(toPdfSafeText(label), { x: margin, y, size: 9.5, font, color: ink });
    const amtW = mono.widthOfTextAtSize(amount, 9.5);
    page.drawText(amount, { x: margin + contentW - amtW, y, size: 9.5, font: mono, color: ink });
    y -= 14;
  }

  page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: margin + contentW, y: y + 4 }, thickness: 0.75, color: rule });
  y -= 10;
  const totalText = fmtMoney(quote.grandTotal);
  page.drawText("TOTAL CLIENT ESTIMATE", { x: margin, y, size: 11, font: fontBold, color: ink });
  const totW = fontBold.widthOfTextAtSize(totalText, 12);
  page.drawText(totalText, { x: margin + contentW - totW, y, size: 12, font: fontBold, color: brass });
  y -= 28;

  // Part schedule
  page.drawText("PANEL SCHEDULE", { x: margin, y, size: 9, font: fontBold, color: muted });
  y -= 14;

  const drawHeader = () => {
    page.drawText("Part", { x: margin, y, size: 8.5, font: fontBold, color: muted });
    page.drawText("Dimensions", { x: margin + 210, y, size: 8.5, font: fontBold, color: muted });
    page.drawText("Qty", { x: margin + 355, y, size: 8.5, font: fontBold, color: muted });
    page.drawText("Edge Banding", { x: margin + 405, y, size: 8.5, font: fontBold, color: muted });
    y -= 6;
    page.drawLine({ start: { x: margin, y }, end: { x: margin + contentW, y }, thickness: 0.5, color: rule });
    y -= 12;
  };
  drawHeader();

  for (const p of parts) {
    if (y < 70) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
      drawHeader();
    }
    const dim = `${formatMm(p.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} x ${formatMm(p.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
    page.drawText(toPdfSafeText(p.label.slice(0, 34)), { x: margin, y, size: 8.5, font, color: ink });
    page.drawText(toPdfSafeText(dim), { x: margin + 210, y, size: 8.5, font: mono, color: ink });
    page.drawText(String(p.quantity), { x: margin + 355, y, size: 8.5, font: mono, color: ink });
    page.drawText(edgeLabel(p.edgeBanding), { x: margin + 405, y, size: 8.5, font, color: muted });
    y -= 13;
  }

  y -= 18;
  if (y < 70) {
    page = doc.addPage([pageW, pageH]);
    y = pageH - 42;
  }
  page.drawText(
    "Client Approval: _________________________________    Date: _______________",
    { x: margin, y, size: 8.5, font, color: muted },
  );

  const bytes = await saveBrandedPdf(doc, { headerMark: true });
  triggerPdfDownload(bytes, "rookberry-client-cut-quote.pdf");
}
