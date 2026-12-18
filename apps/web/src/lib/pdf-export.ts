import {
  formatArea,
  formatLinear,
  formatLiquid,
  formatMm,
  formatVolume,
  formatWeight,
  generateQrMatrix,
  getUiStrings,
  SITE_CONFIG,
  type AiTakeoffResult,
  type AsphaltResult,
  type BaseboardTrimResult,
  type ConcreteCalculatorResult,
  type CountertopResult,
  type DeckCalculatorResult,
  type DrywallCalculatorResult,
  type FenceCalculatorResult,
  type FramingCalculatorResult,
  type GutterResult,
  type HvacCalculatorResult,
  type InsulationCalculatorResult,
  type LandscapeCalculatorResult,
  type LightingCalculatorResult,
  type LinearCutLayoutResult,
  type MasonryResult,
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
  type UiLang,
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

function pdfText(text: string, unicode: boolean): string {
  if (unicode) {
    // Preserve full Unicode (Latin-Ext, Cyrillic, €, £, ×, ², ³, —); strip only control chars
    return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");
  }
  return toPdfSafeText(text);
}

function wrapPdfText(
  text: string,
  font: import("pdf-lib").PDFFont,
  size: number,
  maxWidth: number,
  unicode: boolean,
): string[] {
  const clean = pdfText(text, unicode).replace(/\r\n/g, "\n");
  const paragraphs = clean.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i]!;
      }
    }
    lines.push(current);
  }
  return lines;
}

const PDF_FONT_URLS = {
  regular: "/fonts/IBMPlexSans-Regular.ttf",
  bold: "/fonts/IBMPlexSans-Bold.ttf",
  mono: "/fonts/IBMPlexMono-Regular.ttf",
} as const;

interface UnicodeFontBundle {
  regular: Uint8Array;
  bold: Uint8Array;
  mono: Uint8Array;
}

interface EmbeddedPdfFonts {
  font: import("pdf-lib").PDFFont;
  fontBold: import("pdf-lib").PDFFont;
  mono: import("pdf-lib").PDFFont;
  unicode: boolean;
}

let unicodeFontBytesPromise: Promise<UnicodeFontBundle | null> | null = null;

function loadUnicodeFontBytes(): Promise<UnicodeFontBundle | null> {
  if (typeof fetch === "undefined") return Promise.resolve(null);
  if (!unicodeFontBytesPromise) {
    const fetchBytes = (url: string) =>
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? new Uint8Array(buf) : null))
        .catch(() => null);

    unicodeFontBytesPromise = Promise.all([
      fetchBytes(PDF_FONT_URLS.regular),
      fetchBytes(PDF_FONT_URLS.bold),
      fetchBytes(PDF_FONT_URLS.mono),
    ]).then(([regular, bold, mono]) => {
      if (regular && bold && mono) {
        return { regular, bold, mono };
      }
      return null;
    });
  }
  return unicodeFontBytesPromise;
}

async function embedPdfFonts(doc: import("pdf-lib").PDFDocument): Promise<EmbeddedPdfFonts> {
  const { StandardFonts } = await import("pdf-lib");
  const bytes = await loadUnicodeFontBytes();
  if (bytes) {
    try {
      const fontkitMod = await import("@pdf-lib/fontkit");
      const fontkit =
        (fontkitMod as { default?: Parameters<typeof doc.registerFontkit>[0] }).default ??
        (fontkitMod as unknown as Parameters<typeof doc.registerFontkit>[0]);
      doc.registerFontkit(fontkit);
      const [font, fontBold, mono] = await Promise.all([
        doc.embedFont(bytes.regular, { subset: true }),
        doc.embedFont(bytes.bold, { subset: true }),
        doc.embedFont(bytes.mono, { subset: true }),
      ]);
      return { font, fontBold, mono, unicode: true };
    } catch {
      // Fall back silently to StandardFonts if fontkit or TTF embedding fails
    }
  }
  const [font, fontBold, mono] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.Courier),
  ]);
  return { font, fontBold, mono, unicode: false };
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
    return { ...item, defaultUnitPrice: base * priceMultiplier, priceEntered: item.priceEntered || overridden != null };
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
  options: {
    headerMark?: boolean;
    footerLabel?: string;
    pageOfTemplate?: string;
    whiteLabel?: boolean;
    font?: import("pdf-lib").PDFFont;
    unicode?: boolean;
  } = {},
): Promise<Uint8Array> {
  const { StandardFonts, rgb } = await import("pdf-lib");
  const whiteLabel = options.whiteLabel ?? false;
  const headerMark = whiteLabel ? false : (options.headerMark ?? true);
  const footerLabel = whiteLabel
    ? ""
    : (options.footerLabel ?? `${SITE_CONFIG.name} · ${SITE_CONFIG.domain}`);
  const pageOfTemplate = options.pageOfTemplate ?? "Page {n} of {total}";
  const font = options.font ?? (await doc.embedFont(StandardFonts.Helvetica));
  const unicode = options.unicode ?? false;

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
    if (mark && !whiteLabel) {
      page.drawImage(mark, { x: margin, y: 17, width: 10, height: 10 });
      textX += 14;
    }
    if (footerLabel) {
      page.drawText(pdfText(footerLabel, unicode), { x: textX, y: 19.5, size: 7.5, font, color: ink });
    }

    const pageLabel = pdfText(
      pageOfTemplate.replace("{n}", String(index + 1)).replace("{total}", String(total)),
      unicode,
    );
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
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, unitSystem, paperFormat, stockLabel } = options;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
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
  page.drawText(pdfText(`${SITE_CONFIG.name} — Linear Cut List & Shop Sheet`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Stock: ${stockLabel} | Kerf: ${formatMm(result.input.sawKerfMm + (result.input.miterKerfExtraMm ?? 0), unitSystem, { style: "inches-only", metricUnit: "mm" })} | Boards needed: ${result.stockCount} | Waste: ${result.wastePercent}%`,
      unicode,
    ),
    { x: margin, y, size: 10, font, color: rgb(0.39, 0.365, 0.333) },
  );
  y -= 24;

  // Draw each board diagram
  for (const board of result.stock) {
    if (y < 90) newPage();

    page.drawText(
      pdfText(
        `Board #${board.index}   Offcut: ${formatMm(board.offcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}${board.reusable ? " (Reusable)" : ""}`,
        unicode,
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
        const label = pdfText(
          formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" }),
          unicode,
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
    page.drawText(pdfText(cutsLine.slice(0, 105), unicode), {
      x: margin,
      y,
      size: 8,
      font: mono,
      color: rgb(0.44, 0.415, 0.38),
    });
    y -= 18;
  }

  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-cut-list.pdf");
}

export async function downloadDrywallPdf(options: {
  result: DrywallCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;
  const materials = applyCustomPrices(result.materials, customPrices);

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Drywall Takeoff & Shopping List`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Net Area: ${formatArea(result.geometry.netAreaM2, unitSystem)} | Sheet: ${result.sheetPreset.shortLabel} | Scenario: ${result.activeScenario.label}`,
      unicode,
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
    const line = `[ ] ${item.purchaseCount} ${item.purchaseUnitLabel} — ${item.name} (${item.packSizeLabel})`;
    const price = pdfText(item.priceEntered ? `${currencySymbol}${lineCost.toFixed(2)}` : "—", unicode);
    page.drawText(pdfText(line.slice(0, 72), unicode), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.13, 0.122, 0.11),
    });
    const priceW = mono.widthOfTextAtSize(price, 9.5);
    page.drawText(price, {
      x: pageW - margin - priceW,
      y,
      size: 9.5,
      font: mono,
      color: rgb(0.13, 0.122, 0.11),
    });
    y -= 16;
  }

  y -= 6;
  page.drawText(pdfText(materials.some(m => m.priceEntered) ? `Priced subtotal: ${currencySymbol}${grandTotal.toFixed(2)}` : "Quantities only", unicode), {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });

  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-drywall-takeoff.pdf");
}

export async function downloadProjectBomPdf(options: {
  projectName: string;
  items: StoredBomItem[];
  paperFormat: PaperFormat;
  currencySymbol: string;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { projectName, items, paperFormat, currencySymbol } = options;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.42, 0.395, 0.36);
  const paper = rgb(0.957, 0.933, 0.894);
  const sienna = rgb(0.84, 0.34, 0.16);
  const hairline = rgb(0.86, 0.84, 0.8);

  // Field Job Ticket header strip
  const headerH = 54;
  page.drawRectangle({ x: margin, y: y - headerH + 14, width: contentW, height: headerH, color: paper });
  page.drawRectangle({ x: margin, y: y - headerH + 14, width: 3.5, height: headerH, color: sienna });

  page.drawText(pdfText("FIELD BILL OF MATERIALS", unicode), {
    x: margin + 12,
    y: y - 2,
    size: 8,
    font: mono,
    color: sienna,
  });
  page.drawText(pdfText(projectName, unicode), {
    x: margin + 12,
    y: y - 19,
    size: 15,
    font: fontBold,
    color: ink,
  });
  page.drawText(
    pdfText(`${items.length} line items · Generated ${new Date().toISOString().slice(0, 10)}`, unicode),
    { x: margin + 12, y: y - 33, size: 8.5, font, color: muted },
  );
  y -= headerH + 14;

  // Group BOM items by room when multiple rooms or named rooms exist
  const bomRoomMap = new Map<string, { room: string; items: StoredBomItem[]; subtotal: number }>();
  for (const item of items) {
    const r = item.room?.trim() || "General";
    let grp = bomRoomMap.get(r);
    if (!grp) {
      grp = { room: r, items: [], subtotal: 0 };
      bomRoomMap.set(r, grp);
    }
    grp.items.push(item);
    if (item.priceEntered) grp.subtotal += item.purchaseCount * item.unitPrice;
  }
  const bomGroups = Array.from(bomRoomMap.values());
  const showRoomHeaders =
    bomGroups.length > 1 || (bomGroups.length === 1 && bomGroups[0]!.room !== "General");

  let total = 0;
  for (const grp of bomGroups) {
    if (showRoomHeaders) {
      if (y < 82) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 42;
      }
      page.drawRectangle({
        x: margin,
        y: y - 4,
        width: contentW,
        height: 17,
        color: paper,
      });
      page.drawText(pdfText(grp.room.toUpperCase(), unicode), {
        x: margin + 8,
        y: y + 1,
        size: 8.5,
        font: fontBold,
        color: sienna,
      });
      const subStr = pdfText(`Subtotal ${currencySymbol}${grp.subtotal.toFixed(2)}`, unicode);
      page.drawText(subStr, {
        x: pageW - margin - 8 - mono.widthOfTextAtSize(subStr, 8.5),
        y: y + 1,
        size: 8.5,
        font: mono,
        color: ink,
      });
      y -= 20;
    }

    for (const item of grp.items) {
      if (y < 64) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 42;
      }
      const lineCost = item.priceEntered ? item.purchaseCount * item.unitPrice : 0;
      total += lineCost;
      const mark = item.checked ? "[x]" : "[ ]";
      const priceText = pdfText(item.priceEntered ? `${currencySymbol}${lineCost.toFixed(2)}` : "—", unicode);
      page.drawText(
        pdfText(`${mark} ${item.purchaseCount} ${item.purchaseUnitLabel} — ${item.name}`.slice(0, 70), unicode),
        { x: margin, y, size: 9.5, font, color: rgb(0.13, 0.122, 0.11) },
      );
      const priceW = mono.widthOfTextAtSize(priceText, 9.5);
      page.drawText(priceText, {
        x: pageW - margin - priceW,
        y,
        size: 9.5,
        font: mono,
        color: rgb(0.13, 0.122, 0.11),
      });
      y -= 5;
      page.drawLine({ start: { x: margin, y }, end: { x: pageW - margin, y }, thickness: 0.4, color: hairline });
      y -= 13;
    }
    if (showRoomHeaders) y -= 4;
  }

  y -= 8;
  const totalText = pdfText(items.some(i => !i.priceEntered) ? "Draft" : `${currencySymbol}${total.toFixed(2)}`, unicode);
  page.drawText("ESTIMATED MATERIAL TOTAL", {
    x: margin,
    y,
    size: 10.5,
    font: fontBold,
    color: ink,
  });
  const totalW = fontBold.widthOfTextAtSize(totalText, 12.5);
  page.drawText(totalText, {
    x: pageW - margin - totalW,
    y,
    size: 12.5,
    font: fontBold,
    color: sienna,
  });

  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-project-bom.pdf");
}

export async function downloadClientQuotePdf(options: {
  projectName: string;
  quote: QuoteResult;
  settings: StoredQuoteSettings;
  taxLabel: string;
  paperFormat: PaperFormat;
  currencySymbol: string;
  mode?: "client_quote" | "shop_order";
  shareUrl?: string;
  qrUrl?: string;
  whiteLabel?: boolean;
  locale?: UiLang | string;
  photos?: Array<{ caption: string; dataUrl: string }>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const {
    projectName,
    quote,
    settings,
    taxLabel,
    paperFormat,
    currencySymbol,
    mode = "client_quote",
    shareUrl,
    qrUrl,
    whiteLabel = false,
    locale,
    photos = [],
  } = options;
  const t = getUiStrings(locale);
  const isShopOrder = mode === "shop_order";
  const hasUnpricedItems = quote.lines.some((l) => !Number.isFinite(l.baseUnitPrice) && l.quantity > 0);

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  const margin = 42;
  const contentW = pageW - margin * 2;
  let y = pageH - 42;

  const ink = rgb(0.08, 0.075, 0.067);
  const bodyInk = rgb(0.16, 0.15, 0.135);
  const muted = rgb(0.42, 0.395, 0.36);
  const paper = rgb(0.957, 0.933, 0.894);
  const paperSubtle = rgb(0.98, 0.972, 0.957);
  const hairline = rgb(0.86, 0.84, 0.8);
  const sienna = rgb(0.84, 0.34, 0.16);

  const issuer = settings.companyName.trim() || `${SITE_CONFIG.name} Estimate`;
  const client = settings.clientName.trim() || "Valued Client";
  const quoteNum = settings.quoteNumber.trim() || "Q-1001";
  const todayStr = new Date().toISOString().slice(0, 10);
  const fmtMoney = (v: number) => pdfText(`${currencySymbol}${v.toFixed(2)}`, unicode);

  // Field Job Ticket header card (with optional contractor company logo)
  const cardH = 82;
  const cardBottom = y - cardH;
  page.drawRectangle({ x: margin, y: cardBottom, width: contentW, height: cardH, color: paper });
  page.drawRectangle({ x: margin, y: cardBottom, width: 3.5, height: cardH, color: sienna });

  let headerTextX = margin + 14;
  if (settings.companyLogoDataUrl) {
    try {
      const match = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(settings.companyLogoDataUrl.trim());
      if (match) {
        const mime = match[1]!.toLowerCase();
        const binStr = atob(match[2]!);
        const logoBytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) logoBytes[i] = binStr.charCodeAt(i);
        const logoImg =
          mime === "png" ? await doc.embedPng(logoBytes) : await doc.embedJpg(logoBytes);
        const maxBox = 40;
        const scale = Math.min(maxBox / logoImg.width, maxBox / logoImg.height);
        const drawW = logoImg.width * scale;
        const drawH = logoImg.height * scale;
        const logoX = margin + 14;
        const logoY = cardBottom + 32 + (maxBox - drawH) / 2;
        page.drawImage(logoImg, { x: logoX, y: logoY, width: drawW, height: drawH });
        headerTextX = logoX + drawW + 12;
      }
    } catch {
      // Fall back silently if logo bytes cannot be decoded
    }
  }

  page.drawText(
    pdfText(isShopOrder ? t.shopOrderTitle : t.quoteTitle, unicode),
    {
      x: headerTextX,
      y: y - 16,
      size: 8,
      font: mono,
      color: sienna,
    },
  );
  if (!isShopOrder && hasUnpricedItems) {
    page.drawText(pdfText(t.draftUnpriced, unicode), {
      x: headerTextX + 165,
      y: y - 16,
      size: 7.5,
      font: fontBold,
      color: rgb(0.75, 0.22, 0.12),
    });
  }
  page.drawText(pdfText(issuer, unicode), {
    x: headerTextX,
    y: y - 36,
    size: 16.5,
    font: fontBold,
    color: ink,
  });

  const numLabel = pdfText(`${t.proposalLabel}${quoteNum}`, unicode);
  const numW = mono.widthOfTextAtSize(numLabel, 10);
  page.drawText(numLabel, {
    x: pageW - margin - 12 - numW,
    y: y - 20,
    size: 10,
    font: mono,
    color: ink,
  });
  const dateLabel = pdfText(
    `${t.issuedLabel} ${todayStr} · ${t.validLabel.replace("{d}", String(settings.validDays))}`,
    unicode,
  );
  const dateW = font.widthOfTextAtSize(dateLabel, 8.5);
  page.drawText(dateLabel, {
    x: pageW - margin - 12 - dateW,
    y: y - 34,
    size: 8.5,
    font,
    color: muted,
  });

  page.drawLine({
    start: { x: margin + 14, y: cardBottom + 28 },
    end: { x: pageW - margin - 12, y: cardBottom + 28 },
    thickness: 0.5,
    color: hairline,
  });
  page.drawText(
    pdfText(`${t.preparedForLabel}: ${client}   ·   ${t.projectLabel}: ${projectName}`, unicode),
    { x: margin + 14, y: cardBottom + 12, size: 9, font, color: bodyInk },
  );

  y = cardBottom - 20;

  // Table header
  const colQtyRight = pageW - margin - 148;
  const colUnitRight = pageW - margin - 78;
  const colAmtRight = pageW - margin - 6;

  const drawTableHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 5,
      width: contentW,
      height: 20,
      color: rgb(0.933, 0.918, 0.886),
    });
    page.drawText(pdfText(isShopOrder ? `[ ] ${t.descriptionHeader}` : t.descriptionHeader, unicode), {
      x: margin + 8,
      y: y + 1,
      size: 8.5,
      font: fontBold,
      color: ink,
    });
    const qtyH = pdfText(t.qtyHeader, unicode);
    page.drawText(qtyH, {
      x: (isShopOrder ? colAmtRight : colQtyRight) - fontBold.widthOfTextAtSize(qtyH, 8.5),
      y: y + 1,
      size: 8.5,
      font: fontBold,
      color: ink,
    });
    if (!isShopOrder) {
      const unitH = pdfText(t.unitPriceHeader, unicode);
      page.drawText(unitH, {
        x: colUnitRight - fontBold.widthOfTextAtSize(unitH, 8.5),
        y: y + 1,
        size: 8.5,
        font: fontBold,
        color: ink,
      });
      const amtH = pdfText(t.amountHeader, unicode);
      page.drawText(amtH, {
        x: colAmtRight - fontBold.widthOfTextAtSize(amtH, 8.5),
        y: y + 1,
        size: 8.5,
        font: fontBold,
        color: ink,
      });
    }
    y -= 22;
  };
  drawTableHeader();

  const groupsToRender = quote.hasMultipleRooms
    ? quote.roomGroups
    : [{ room: "", itemCount: quote.lines.length, baseSubtotal: quote.rawMaterialCost, clientSubtotal: quote.clientMaterialTotal, lines: quote.lines }];

  let rowIdx = 0;
  for (const grp of groupsToRender) {
    if (grp.room) {
      if (y < 130) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 46;
        drawTableHeader();
      }
      page.drawRectangle({
        x: margin,
        y: y - 4,
        width: contentW,
        height: 17,
        color: paper,
      });
      page.drawText(pdfText(`${t.roomPrefix} ${grp.room.toUpperCase()}`, unicode), {
        x: margin + 8,
        y: y + 1,
        size: 8.5,
        font: fontBold,
        color: sienna,
      });
      const subStr = isShopOrder ? `${grp.lines.length} items` : fmtMoney(grp.clientSubtotal);
      page.drawText(subStr, {
        x: colAmtRight - mono.widthOfTextAtSize(subStr, 8.5),
        y: y + 1,
        size: 8.5,
        font: mono,
        color: ink,
      });
      y -= 19;
    }

    for (const line of grp.lines) {
      if (y < 115) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 46;
        drawTableHeader();
      }
      if (rowIdx % 2 === 1) {
        page.drawRectangle({
          x: margin,
          y: y - 4,
          width: contentW,
          height: 16,
          color: paperSubtle,
        });
      }
      page.drawText(pdfText(`${isShopOrder ? "[ ] " : ""}${line.name}`.slice(0, isShopOrder ? 64 : 52), unicode), {
        x: margin + 8,
        y,
        size: 9,
        font,
        color: bodyInk,
      });
      const qtyStr = pdfText(`${line.quantity} ${line.unitLabel}`.slice(0, 16), unicode);
      page.drawText(qtyStr, {
        x: (isShopOrder ? colAmtRight : colQtyRight) - mono.widthOfTextAtSize(qtyStr, 8.5),
        y,
        size: 8.5,
        font: mono,
        color: isShopOrder ? ink : muted,
      });
      if (!isShopOrder) {
        const unitStr = fmtMoney(line.clientUnitPrice);
        page.drawText(unitStr, {
          x: colUnitRight - mono.widthOfTextAtSize(unitStr, 8.5),
          y,
          size: 8.5,
          font: mono,
          color: muted,
        });
        const amtStr = fmtMoney(line.clientLineTotal);
        page.drawText(amtStr, {
          x: colAmtRight - mono.widthOfTextAtSize(amtStr, 9),
          y,
          size: 9,
          font: mono,
          color: ink,
        });
      }
      y -= 16;
      rowIdx += 1;
    }
  }

  if (!isShopOrder && quote.laborTotal > 0) {
    if (y < 115) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 46;
      drawTableHeader();
    }
    const laborDesc =
      quote.input.laborHours > 0 && quote.input.laborFlatFee > 0
        ? `${t.laborLineLabel} (${quote.input.laborHours} hrs @ ${currencySymbol}${quote.input.laborRate}/hr + ${currencySymbol}${quote.input.laborFlatFee})`
        : quote.input.laborHours > 0
          ? `${t.laborLineLabel} (${quote.input.laborHours} hrs @ ${currencySymbol}${quote.input.laborRate}/hr)`
          : t.laborLineLabel;
    page.drawLine({
      start: { x: margin, y: y + 11 },
      end: { x: pageW - margin, y: y + 11 },
      thickness: 0.4,
      color: hairline,
    });
    page.drawText(pdfText(laborDesc.slice(0, 62), unicode), {
      x: margin + 8,
      y,
      size: 9,
      font: fontBold,
      color: bodyInk,
    });
    const laborStr = fmtMoney(quote.laborTotal);
    page.drawText(laborStr, {
      x: colAmtRight - mono.widthOfTextAtSize(laborStr, 9),
      y,
      size: 9,
      font: mono,
      color: ink,
    });
    y -= 18;
  }

  if (!isShopOrder) {
    // Totals block (right-aligned card)
    if (y < 150) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 46;
    }
    y -= 8;
    const totalsW = 228;
    const totalsLeft = pageW - margin - totalsW;
    page.drawRectangle({
      x: totalsLeft,
      y: y - 58,
      width: totalsW,
      height: 66,
      color: paper,
      borderColor: hairline,
      borderWidth: 0.6,
    });

    const subStr = fmtMoney(quote.preTaxSubtotal);
    page.drawText(pdfText(t.subtotalLabel, unicode), { x: totalsLeft + 12, y: y - 10, size: 9, font, color: muted });
    page.drawText(subStr, {
      x: colAmtRight - mono.widthOfTextAtSize(subStr, 9),
      y: y - 10,
      size: 9,
      font: mono,
      color: bodyInk,
    });

    const taxStr = fmtMoney(quote.taxAmount);
    page.drawText(pdfText(`${taxLabel} (${quote.input.taxPercent}%)`, unicode), {
      x: totalsLeft + 12,
      y: y - 26,
      size: 9,
      font,
      color: muted,
    });
    page.drawText(taxStr, {
      x: colAmtRight - mono.widthOfTextAtSize(taxStr, 9),
      y: y - 26,
      size: 9,
      font: mono,
      color: bodyInk,
    });

    page.drawLine({
      start: { x: totalsLeft + 10, y: y - 35 },
      end: { x: pageW - margin - 6, y: y - 35 },
      thickness: 0.6,
      color: hairline,
    });

    const totalStr = fmtMoney(quote.grandTotal);
    page.drawText(pdfText(t.totalEstimateLabel, unicode), {
      x: totalsLeft + 12,
      y: y - 50,
      size: 10,
      font: fontBold,
      color: ink,
    });
    page.drawText(totalStr, {
      x: colAmtRight - fontBold.widthOfTextAtSize(totalStr, 12.5),
      y: y - 50,
      size: 12.5,
      font: fontBold,
      color: sienna,
    });

    y -= 80;
    if (settings.notes.trim()) {
      const wrappedNotes = wrapPdfText(settings.notes.trim(), font, 8.5, contentW, unicode).slice(0, 8);
      if (y - wrappedNotes.length * 12 < 78) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 46;
      }
      page.drawText(pdfText(t.scopeTermsLabel, unicode), { x: margin, y, size: 9.5, font: fontBold, color: ink });
      y -= 13;
      for (const nLine of wrappedNotes) {
        page.drawText(nLine, { x: margin, y, size: 8.5, font, color: muted });
        y -= 11.5;
      }
      y -= 14;
    }
  } else {
    y -= 16;
  }

  const validPhotos = (photos ?? []).filter(
    (p) => p && typeof p.dataUrl === "string" && /^data:image\/(jpeg|jpg|png);base64,/i.test(p.dataUrl),
  ).slice(0, 4);

  if (validPhotos.length > 0) {
    if (y < 210) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 46;
    }
    page.drawText(pdfText(`Jobsite Photos & Markup (${validPhotos.length})`, unicode), {
      x: margin,
      y,
      size: 10,
      font: fontBold,
      color: ink,
    });
    y -= 14;
    const cardW = (contentW - 14) / 2;
    const cardH = 132;
    for (let i = 0; i < validPhotos.length; i += 2) {
      if (y - cardH - 22 < 56) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 46;
      }
      const pair = validPhotos.slice(i, i + 2);
      for (let j = 0; j < pair.length; j++) {
        const photo = pair[j]!;
        const x = margin + j * (cardW + 14);
        const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(photo.dataUrl.trim());
        if (!m) continue;
        try {
          const isPng = m[1]!.toLowerCase() === "png";
          const bin = atob(m[2]!);
          const bytes = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
          const embedded = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const dims = embedded.scaleToFit(cardW - 8, cardH - 8);
          page.drawRectangle({
            x,
            y: y - cardH,
            width: cardW,
            height: cardH,
            color: paperSubtle,
            borderColor: hairline,
            borderWidth: 0.6,
          });
          page.drawImage(embedded, {
            x: x + (cardW - dims.width) / 2,
            y: y - cardH + (cardH - dims.height) / 2,
            width: dims.width,
            height: dims.height,
          });
          if (photo.caption) {
            page.drawText(pdfText(photo.caption.slice(0, 48), unicode), {
              x: x + 2,
              y: y - cardH - 11,
              size: 7.5,
              font,
              color: muted,
            });
          }
        } catch {
          // Skip malformed photo payload
        }
      }
      y -= cardH + 22;
    }
  }

  if (y < 76) {
    page = doc.addPage([pageW, pageH]);
    y = pageH - 46;
  }
  const linkForQr = qrUrl || shareUrl;
  if (linkForQr && !isShopOrder) {
    try {
      const matrix = generateQrMatrix(linkForQr);
      const qrSizePt = 58;
      const cell = qrSizePt / matrix.length;
      const qrX = pageW - margin - qrSizePt;
      const qrY = Math.max(54, y + 6);
      page.drawRectangle({
        x: qrX - 4,
        y: qrY - 4,
        width: qrSizePt + 8,
        height: qrSizePt + 8,
        color: rgb(1, 1, 1),
        borderColor: hairline,
        borderWidth: 0.5,
      });
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix.length; c++) {
          if (matrix[r]![c]) {
            page.drawRectangle({
              x: qrX + c * cell,
              y: qrY + (matrix.length - 1 - r) * cell,
              width: cell + 0.08,
              height: cell + 0.08,
              color: ink,
            });
          }
        }
      }
      page.drawText(pdfText(t.scanQrCaption, unicode), {
        x: qrX - 6,
        y: qrY - 13,
        size: 6.5,
        font: mono,
        color: muted,
      });
    } catch {
      // Skip QR if URL exceeds encoder length
    }
  }

  if (shareUrl) {
    page.drawText(pdfText(`Interactive quote link: ${shareUrl.slice(0, 74)}`, unicode), {
      x: margin,
      y: Math.max(60, y),
      size: 7.5,
      font: mono,
      color: muted,
    });
    y -= 14;
  }
  page.drawLine({
    start: { x: margin, y: y + 4 },
    end: { x: pageW - margin - (linkForQr && !isShopOrder ? 76 : 0), y: y + 4 },
    thickness: 0.5,
    color: hairline,
  });
  y -= 16;
  page.drawText(
    pdfText(isShopOrder ? t.pickedByLine : t.clientSignatureLine, unicode),
    {
      x: margin,
      y: Math.max(46, y),
      size: 9,
      font,
      color: muted,
    },
  );

  const bytes = await saveBrandedPdf(doc, {
    headerMark: false,
    whiteLabel,
    pageOfTemplate: t.pageOfLabel,
    footerLabel: whiteLabel
      ? ""
      : `${isShopOrder ? t.shopOrderTitle : t.quoteTitle} · ${SITE_CONFIG.name} · ${SITE_CONFIG.domain}`,
    font,
    unicode,
  });
  triggerPdfDownload(bytes, isShopOrder ? "rookberry-shop-order.pdf" : "rookberry-client-quote.pdf");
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
  unicode = false,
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
    const line = `[ ] ${item.purchaseCount} ${item.purchaseUnitLabel} — ${item.name} (${item.packSizeLabel})`;
    const price = pdfText(item.priceEntered ? `${currencySymbol}${(item.purchaseCount * item.defaultUnitPrice).toFixed(2)}` : "—", unicode);
    page.drawText(pdfText(line.slice(0, 72), unicode), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.13, 0.122, 0.11),
    });
    const priceW = mono.widthOfTextAtSize(price, 9.5);
    page.drawText(price, {
      x: pageW - margin - priceW,
      y,
      size: 9.5,
      font: mono,
      color: rgb(0.13, 0.122, 0.11),
    });
    y -= 16;
  }

  if (materials.length === 0) {
    page.drawText("Out of standard catalog range — engineered selection required (no items scheduled).", {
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
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Concrete Volume & Materials Sheet`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Shape: ${result.input.shape.toUpperCase()} | Net: ${formatVolume(result.exactVolumeM3, unitSystem)} | Order: ${result.activeScenario.orderDisplay} (${result.activeScenario.label})`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-concrete-takeoff.pdf");
}

export async function downloadDeckPdf(options: {
  result: DeckCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Deck Board Layout & Framing Plan`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Area: ${formatArea(result.deckAreaM2, unitSystem)} | Boards: ${result.activeScenario.purchaseBoards} (${result.wastePercent}% cut waste) | Joists: ${result.joistCount}`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-deck-plan.pdf");
}

export async function downloadTilePdf(options: {
  result: TileCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Tile Layout & Materials Sheet`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Area: ${formatArea(result.roomAreaM2, unitSystem)} | Boxes: ${result.activeScenario.purchaseBoxes} (${result.activeScenario.purchaseTiles} tiles) | Pattern: ${result.input.pattern}`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-tile-layout.pdf");
}

export async function downloadStairsPdf(options: {
  result: StairCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Stair Stringer Blueprint & Cut Sheet`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Risers: ${result.riserCount} @ ${formatMm(result.actualRiserMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Treads: ${result.treadCount} @ ${formatMm(result.input.treadRunMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Throat: ${formatMm(result.throatDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-stair-stringer.pdf");
}

export async function downloadRoofingPdf(options: {
  result: RoofingCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — Roofing Pitch & Materials Takeoff`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Area: ${formatArea(result.roofAreaM2, unitSystem)} (${result.roofSquares} sq) | Pitch: ${result.input.pitchRisePer12}:12 (${result.pitchAngleDeg}°) | Order: ${formatArea(result.activeScenario.areaM2, unitSystem)}`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-roofing-takeoff.pdf");
}

export async function downloadLandscapePdf(options: {
  result: LandscapeCalculatorResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — ${result.materialSpec.label} Takeoff`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Footprint: ${formatArea(result.totalAreaM2, unitSystem)} | Order: ${result.activeScenario.orderDisplay} (${formatWeight(result.activeScenario.weightKg, result.input.marketStandard)})`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-landscape-takeoff.pdf");
}

export async function downloadRoom3dPdf(options: {
  result: Room3DResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
  priceMultiplier?: number;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices, priceMultiplier = 1 } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — 3D Room & Finish Schedule`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Room: ${formatMm(result.input.roomLengthMm, unitSystem)} × ${formatMm(result.input.roomWidthMm, unitSystem)} × ${formatMm(result.input.ceilingHeightMm, unitSystem)} | Floor: ${formatArea(result.floorAreaM2, unitSystem)} | Net Walls: ${formatArea(result.netWallAreaM2, unitSystem)}`,
      unicode,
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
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
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const pageSize = getPageDimensions(options.paperFormat);
  const [pageW, pageH] = pageSize;
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — ${options.title}`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(pdfText(options.subtitle, unicode), {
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
    unicode,
  );
  const bytes = await saveBrandedPdf(doc, { font, unicode });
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
    subtitle: `Circuit: ${result.input.loadAmps}A @ ${result.input.voltage}V (${result.input.phase}) | Wire: ${result.recommendedSize?.shortLabel ?? "Exceeds table"} | Drop: ${result.voltageDropPercent}% (${result.deliveredVoltage}V) | Breaker: ${result.recommendedSize ? result.breakerRatingAmps + "A" : "—"}`,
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

export async function downloadMasonryPdf(options: {
  result: MasonryResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Brick & CMU Block Masonry Takeoff",
    subtitle: `Net Wall: ${formatArea(result.netAreaM2, result.input.unitSystem)} (${result.courses} courses · ${result.wythes} wythe) | Units: ${result.unitsPurchase} | Mortar: ${result.mortarBags} bags`,
    filename: "rookberry-masonry-takeoff.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadAsphaltPdf(options: {
  result: AsphaltResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Asphalt & Driveway Paving Takeoff",
    subtitle: `Area: ${formatArea(result.areaM2, result.input.unitSystem)} | Asphalt: ${result.input.marketStandard === "us" ? `${result.purchaseShortTonsUs} US tons` : `${result.purchaseTonnesMetric} t`} | Base: ${formatVolume(result.gravelBaseVolumeM3, result.input.unitSystem)}`,
    filename: "rookberry-asphalt-paving.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadGutterPdf(options: {
  result: GutterResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  await downloadSimpleChecklistPdf({
    title: "Gutter & Downspout Drainage Takeoff",
    subtitle: `Eaves Run: ${formatLinear(result.totalGutterRunM, result.input.unitSystem)} | Catchment: ${formatArea(result.catchmentAreaM2, result.input.unitSystem)} | Peak Flow: ${result.peakFlowLps.toFixed(2)} L/s | Downspouts: ${result.recommendedDownspouts}`,
    filename: "rookberry-gutter-drainage.pdf",
    materials: applyCustomPrices(result.materials, customPrices),
    paperFormat: options.paperFormat,
    currencySymbol: options.currencySymbol,
  });
}

export async function downloadCountertopPdf(options: {
  result: CountertopResult;
  paperFormat: PaperFormat;
  currencySymbol: string;
  customPrices?: Record<string, number>;
}) {
  const { result, customPrices } = options;
  const mappedMaterials: MaterialLineItem[] = result.materials.map((m) => ({
    id: m.id,
    category: m.category === "fasteners" ? "fasteners" : m.category === "finishing" ? "finishing" : "sheets",
    name: m.name,
    subtitle: m.packSizeLabel,
    exactQtyLabel: m.exactQtyLabel,
    purchaseCount: m.purchaseCount,
    purchaseUnitLabel: m.purchaseUnitLabel,
    packSizeLabel: m.packSizeLabel,
    defaultUnitPrice: m.defaultUnitPrice,
    affiliateQuery: m.name,
  }));
  await downloadSimpleChecklistPdf({
    title: "Countertop & Slab Fabrication Takeoff",
    subtitle: `Surface Area: ${formatArea(result.totalSurfaceAreaM2, result.input.unitSystem)} | ${result.slabsToOrder} ${result.activeScenario.unitLabel} | Polished Edge: ${formatLinear(result.polishedEdgeM, result.input.unitSystem)}`,
    filename: "rookberry-countertop-takeoff.pdf",
    materials: applyCustomPrices(mappedMaterials, customPrices),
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
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, paperFormat, currencySymbol, customPrices } = options;
  const { unitSystem } = result.input;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);
  const margin = 40;
  const contentW = pageW - margin * 2;
  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;

  const ink = rgb(0.08, 0.075, 0.067);
  const bodyInk = rgb(0.16, 0.15, 0.135);
  const muted = rgb(0.42, 0.395, 0.36);
  const paper = rgb(0.957, 0.933, 0.894);
  const hairline = rgb(0.86, 0.84, 0.8);
  const sienna = rgb(0.84, 0.34, 0.16);

  const roomName = result.input.roomName?.trim() || "Room Remodel";
  const activeTrades = result.trades.filter((t) => t.enabled);
  const dimsText = `${formatMm(result.input.roomLengthMm, unitSystem)} × ${formatMm(result.input.roomWidthMm, unitSystem)} × ${formatMm(result.input.ceilingHeightMm, unitSystem)}`;

  // Field Job Ticket header band
  const cardH = 74;
  const cardBottom = y - cardH;
  page.drawRectangle({ x: margin, y: cardBottom, width: contentW, height: cardH, color: paper });
  page.drawRectangle({ x: margin, y: cardBottom, width: 3.5, height: cardH, color: sienna });

  page.drawText(pdfText("MULTI-TRADE ROOM JOB TICKET", unicode), {
    x: margin + 12,
    y: y - 16,
    size: 8,
    font: mono,
    color: sienna,
  });
  page.drawText(pdfText(roomName, unicode), {
    x: margin + 12,
    y: y - 34,
    size: 16,
    font: fontBold,
    color: ink,
  });

  const dateText = pdfText(new Date().toISOString().slice(0, 10), unicode);
  page.drawText(dateText, {
    x: pageW - margin - 42 - mono.widthOfTextAtSize(dateText, 8.5),
    y: y - 18,
    size: 8.5,
    font: mono,
    color: muted,
  });

  page.drawLine({
    start: { x: margin + 12, y: cardBottom + 26 },
    end: { x: pageW - margin - 12, y: cardBottom + 26 },
    thickness: 0.5,
    color: hairline,
  });
  page.drawText(
    pdfText(
      `Dimensions: ${dimsText}  ·  Floor: ${formatArea(result.geometry.floorAreaM2, unitSystem)}  ·  Net Walls: ${formatArea(result.geometry.netWallAreaM2, unitSystem)}`,
      unicode,
    ),
    { x: margin + 12, y: cardBottom + 10, size: 8.5, font, color: bodyInk },
  );

  y = cardBottom - 20;

  let grandTotal = 0;
  for (const trade of activeTrades) {
    const priced = applyCustomPrices(trade.materials, customPrices);
    if (priced.length === 0) continue;

    if (y < 96) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - 42;
    }

    const tradeTotal = priced.reduce((sum, m) => sum + m.purchaseCount * m.defaultUnitPrice, 0);
    grandTotal += tradeTotal;

    // Trade section bar
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: contentW,
      height: 18,
      color: rgb(0.933, 0.918, 0.886),
    });
    page.drawText(pdfText(`${trade.title.toUpperCase()} — ${trade.headlineMetric}`, unicode), {
      x: margin + 8,
      y: y + 1,
      size: 8.5,
      font: fontBold,
      color: ink,
    });
    const tradeSub = pdfText(priced.some(i => i.priceEntered) ? `${currencySymbol}${tradeTotal.toFixed(2)}` : "—", unicode);
    page.drawText(tradeSub, {
      x: pageW - margin - 8 - mono.widthOfTextAtSize(tradeSub, 8.5),
      y: y + 1,
      size: 8.5,
      font: mono,
      color: sienna,
    });
    y -= 20;

    for (const item of priced) {
      if (y < 64) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 42;
      }
      const lineCost = item.purchaseCount * item.defaultUnitPrice;
      const line = `[ ] ${item.purchaseCount} ${item.purchaseUnitLabel} — ${item.name} (${item.packSizeLabel})`;
      const price = pdfText(item.priceEntered ? `${currencySymbol}${lineCost.toFixed(2)}` : "—", unicode);
      page.drawText(pdfText(line.slice(0, 74), unicode), {
        x: margin + 6,
        y,
        size: 9,
        font,
        color: bodyInk,
      });
      page.drawText(price, {
        x: pageW - margin - 6 - mono.widthOfTextAtSize(price, 9),
        y,
        size: 9,
        font: mono,
        color: ink,
      });
      y -= 15;
    }
    y -= 8;
  }

  if (y < 84) {
    page = doc.addPage([pageW, pageH]);
    y = pageH - 42;
  }

  page.drawLine({
    start: { x: margin, y: y + 4 },
    end: { x: pageW - margin, y: y + 4 },
    thickness: 0.8,
    color: hairline,
  });
  y -= 16;
  const totalLabel = pdfText(grandTotal ? `${currencySymbol}${grandTotal.toFixed(2)}` : "—", unicode);
  page.drawText("PRICED MATERIAL SUBTOTAL", {
    x: margin,
    y,
    size: 10.5,
    font: fontBold,
    color: ink,
  });
  page.drawText(totalLabel, {
    x: pageW - margin - fontBold.widthOfTextAtSize(totalLabel, 13),
    y,
    size: 13,
    font: fontBold,
    color: sienna,
  });

  const bytes = await saveBrandedPdf(doc, { font, unicode });
  triggerPdfDownload(bytes, "rookberry-room-multi-trade-takeoff.pdf");
}

export async function downloadPanelCutPdf(options: {
  result: PanelCutResult;
  stockLabel: string;
  unitSystem: UnitSystem;
  paperFormat: PaperFormat;
  currencySymbol: string;
  unitPrice: number;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, stockLabel, unitSystem, paperFormat, currencySymbol, unitPrice } = options;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);
  const margin = 38;
  const contentW = pageW - margin * 2;

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;

  page.drawText(pdfText(`${SITE_CONFIG.name} — 2D Plywood & Sheet Cut Plan`, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.075, 0.067),
  });
  y -= 18;
  page.drawText(
    pdfText(
      `Sheet: ${stockLabel} | Kerf: ${formatMm(result.input.kerfMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} | Total Sheets: ${result.totalSheets}${unitPrice ? " (" + currencySymbol + (result.totalSheets * unitPrice).toFixed(2) + ")" : ""} | Waste: ${result.wastePercent}%`,
      unicode,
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
      pdfText(
        `Sheet #${sheet.index} — ${sheet.placements.length} pieces | Used: ${sheet.usedAreaM2} m² | Waste: ${sheet.wastePercent}%`,
        unicode,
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
        const labelText = pdfText(
          `${piece.label.slice(0, 12)}${piece.rotated ? " (R)" : ""}`,
          unicode,
        );
        page.drawText(labelText, {
          x: px + 4,
          y: py + ph - 11,
          size: 7,
          font: fontBold,
          color: rgb(0.08, 0.075, 0.067),
        });
        const dimText = pdfText(
          `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}×${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
          unicode,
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
      const dim = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
      page.drawText(
        pdfText(`#${i + 1} [ ] ${piece.label.slice(0, 13)} (${dim})${piece.rotated ? " R" : ""}`, unicode),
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
        pdfText(`Sheet #${sheet.index} Checklist Continued (#${placedInSide + 1}–#${sheet.placements.length}):`, unicode),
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
          const dim = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
          page.drawText(
            pdfText(`#${idx + 1} [ ] ${piece.label.slice(0, 20)} (${dim})${piece.rotated ? " R" : ""}`, unicode),
            { x: margin + col * colW, y, size: 7.5, font: mono, color: rgb(0.24, 0.225, 0.2) },
          );
        }
        y -= 11;
      }
      y -= 10;
    }
  }

  const bytes = await saveBrandedPdf(doc, { font, unicode });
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
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { stockLabel, unitSystem, paperFormat, currencySymbol, quote, parts } = options;
  const projectTitle = options.projectTitle?.trim() || "Custom Panel Cutting & Edge Banding";

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - 42;
  const margin = 40;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.39, 0.365, 0.333);
  const rule = rgb(0.86, 0.84, 0.8);
  const paper = rgb(0.957, 0.933, 0.894);
  const sienna = rgb(0.84, 0.34, 0.16);

  const fmtMoney = (v: number) => pdfText(`${currencySymbol}${v.toFixed(2)}`, unicode);
  const edgeLabel = (p: WorkshopPartInput["edgeBanding"]) =>
    p === "all_four" ? "4 sides" : p === "two_long" ? "2 long" : "None";

  // Field Job Ticket header strip
  const cardH = 58;
  const cardBottom = y - cardH + 10;
  page.drawRectangle({ x: margin, y: cardBottom, width: contentW, height: cardH, color: paper });
  page.drawRectangle({ x: margin, y: cardBottom, width: 3.5, height: cardH, color: sienna });

  page.drawText(pdfText("WORKSHOP CLIENT CUTTING QUOTE", unicode), {
    x: margin + 12,
    y: y - 4,
    size: 8,
    font: mono,
    color: sienna,
  });
  page.drawText(pdfText(projectTitle, unicode), {
    x: margin + 12,
    y: y - 22,
    size: 15,
    font: fontBold,
    color: ink,
  });
  page.drawText(
    pdfText(`Stock: ${stockLabel}  ·  Date: ${new Date().toISOString().slice(0, 10)}`, unicode),
    { x: margin + 12, y: y - 37, size: 8.5, font, color: muted },
  );
  y = cardBottom - 20;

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

  page.drawText("QUOTE SUMMARY", { x: margin, y, size: 8.5, font: fontBold, color: muted });
  y -= 14;
  for (const [label, amount] of summaryRows) {
    page.drawText(pdfText(label, unicode), { x: margin, y, size: 9.5, font, color: ink });
    const amtW = mono.widthOfTextAtSize(amount, 9.5);
    page.drawText(amount, { x: margin + contentW - amtW, y, size: 9.5, font: mono, color: ink });
    y -= 14.5;
  }

  page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: margin + contentW, y: y + 4 }, thickness: 0.75, color: rule });
  y -= 11;
  const totalText = fmtMoney(quote.grandTotal);
  page.drawText("TOTAL CLIENT ESTIMATE", { x: margin, y, size: 11, font: fontBold, color: ink });
  const totW = fontBold.widthOfTextAtSize(totalText, 12.5);
  page.drawText(totalText, { x: margin + contentW - totW, y, size: 12.5, font: fontBold, color: sienna });
  y -= 28;

  // Part schedule
  page.drawText("PANEL SCHEDULE", { x: margin, y, size: 8.5, font: fontBold, color: muted });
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
    const dim = `${formatMm(p.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(p.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`;
    page.drawText(pdfText(p.label.slice(0, 34), unicode), { x: margin, y, size: 8.5, font, color: ink });
    page.drawText(pdfText(dim, unicode), { x: margin + 210, y, size: 8.5, font: mono, color: ink });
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

  const bytes = await saveBrandedPdf(doc, { headerMark: true, font, unicode });
  triggerPdfDownload(bytes, "rookberry-client-cut-quote.pdf");
}

/**
 * Generates a 3x8 (24 labels/page) printable shop part-label sheet (Letter or A4)
 * with sheet/part index, dimensions, rotation badge, and visual edge-banding diagram.
 */
export async function downloadPanelLabelsPdf(options: {
  result: PanelCutResult;
  stockLabel: string;
  unitSystem: UnitSystem;
  paperFormat: PaperFormat;
  edgeBandingByPartId?: Record<string, "none" | "two_long" | "all_four">;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { result, stockLabel, unitSystem, paperFormat, edgeBandingByPartId = {} } = options;

  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(paperFormat);

  const marginX = 32;
  const marginTop = 48;
  const marginBottom = 46;
  const cols = 3;
  const rows = 8;
  const gapX = 10;
  const gapY = 8;
  const cellW = (pageW - marginX * 2 - gapX * (cols - 1)) / cols;
  const cellH = (pageH - marginTop - marginBottom - gapY * (rows - 1)) / rows;
  const perPage = cols * rows;

  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.42, 0.395, 0.36);
  const paper = rgb(0.965, 0.945, 0.915);
  const hairline = rgb(0.82, 0.79, 0.74);
  const sienna = rgb(0.84, 0.34, 0.16);

  const flatLabels: Array<{
    sheetIndex: number;
    seq: number;
    label: string;
    widthMm: number;
    heightMm: number;
    rotated: boolean;
    edge: "none" | "two_long" | "all_four";
  }> = [];

  for (const sheet of result.sheets) {
    sheet.placements.forEach((p, idx) => {
      flatLabels.push({
        sheetIndex: sheet.index,
        seq: idx + 1,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        rotated: p.rotated,
        edge: edgeBandingByPartId[p.partId] ?? "none",
      });
    });
  }

  if (flatLabels.length === 0) return;

  let page = doc.addPage([pageW, pageH]);
  const drawPageTitle = (p: import("pdf-lib").PDFPage) => {
    p.drawText(
      pdfText(`${SITE_CONFIG.name} — Shop Part Labels (${flatLabels.length} pcs · ${stockLabel})`, unicode),
      { x: marginX, y: pageH - 30, size: 10, font: fontBold, color: ink },
    );
  };
  drawPageTitle(page);

  flatLabels.forEach((item, index) => {
    const slot = index % perPage;
    if (index > 0 && slot === 0) {
      page = doc.addPage([pageW, pageH]);
      drawPageTitle(page);
    }

    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cellW + gapX);
    const y = pageH - marginTop - (row + 1) * cellH - row * gapY;

    // Label border & subtle header tint
    page.drawRectangle({
      x,
      y,
      width: cellW,
      height: cellH,
      color: rgb(1, 1, 1),
      borderColor: hairline,
      borderWidth: 0.75,
    });
    page.drawRectangle({
      x,
      y: y + cellH - 16,
      width: cellW,
      height: 16,
      color: paper,
    });
    page.drawRectangle({
      x,
      y: y + cellH - 16,
      width: 3,
      height: 16,
      color: sienna,
    });

    const tagText = pdfText(
      `SH #${item.sheetIndex} · PART #${item.seq}${item.rotated ? " · ROT" : ""}`,
      unicode,
    );
    page.drawText(tagText, {
      x: x + 7,
      y: y + cellH - 11.5,
      size: 6.8,
      font: mono,
      color: sienna,
    });

    // Part name
    page.drawText(pdfText(item.label.slice(0, 22), unicode), {
      x: x + 7,
      y: y + cellH - 30,
      size: 9.5,
      font: fontBold,
      color: ink,
    });

    // Dimensions
    const dimStr = pdfText(
      `${formatMm(item.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(item.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
      unicode,
    );
    page.drawText(dimStr, {
      x: x + 7,
      y: y + cellH - 43,
      size: 8,
      font: mono,
      color: muted,
    });

    // Edge banding text + mini edge graphic on bottom right
    const edgeText =
      item.edge === "all_four" ? "Edge: 4 sides" : item.edge === "two_long" ? "Edge: 2 long" : "Edge: none";
    page.drawText(edgeText, {
      x: x + 7,
      y: y + 8,
      size: 7,
      font,
      color: item.edge === "none" ? muted : sienna,
    });

    // Mini edge-banding box diagram
    const bx = x + cellW - 34;
    const by = y + 7;
    const bw = 26;
    const bh = 16;
    page.drawRectangle({
      x: bx,
      y: by,
      width: bw,
      height: bh,
      borderColor: hairline,
      borderWidth: 0.6,
      color: rgb(0.985, 0.98, 0.97),
    });
    if (item.edge === "two_long" || item.edge === "all_four") {
      // Top & bottom long edges in thick burnt sienna
      page.drawLine({ start: { x: bx, y: by + bh }, end: { x: bx + bw, y: by + bh }, thickness: 2, color: sienna });
      page.drawLine({ start: { x: bx, y: by }, end: { x: bx + bw, y: by }, thickness: 2, color: sienna });
    }
    if (item.edge === "all_four") {
      page.drawLine({ start: { x: bx, y: by }, end: { x: bx, y: by + bh }, thickness: 2, color: sienna });
      page.drawLine({ start: { x: bx + bw, y: by }, end: { x: bx + bw, y: by + bh }, thickness: 2, color: sienna });
    }
  });

  const bytes = await saveBrandedPdf(doc, {
    headerMark: false,
    footerLabel: `${SITE_CONFIG.name} Shop Part Labels · ${SITE_CONFIG.domain}`,
    font,
    unicode,
  });
  triggerPdfDownload(bytes, "rookberry-part-labels.pdf");
}

export async function downloadAnnotatedPlanPdf(options: {
  planTitle: string;
  annotatedImageDataUrl: string;
  mmPerPx: number;
  summaryLine: string;
  materials: Array<MaterialLineItem & { room?: string }>;
  currencySymbol: string;
  paperFormat: PaperFormat;
}) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const { font, fontBold, mono, unicode } = await embedPdfFonts(doc);
  const [pageW, pageH] = getPageDimensions(options.paperFormat);
  const page = doc.addPage([pageW, pageH]);
  const margin = 40;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.08, 0.075, 0.067);
  const muted = rgb(0.42, 0.395, 0.36);
  const sienna = rgb(0.84, 0.34, 0.16);
  const hairline = rgb(0.86, 0.84, 0.8);

  let y = pageH - 42;
  page.drawText(pdfText("ANNOTATED BLUEPRINT TAKEOFF", unicode), {
    x: margin,
    y,
    size: 8.5,
    font: mono,
    color: sienna,
  });
  y -= 18;
  page.drawText(pdfText(options.planTitle, unicode), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: ink,
  });
  y -= 14;
  page.drawText(
    pdfText(`Scale: ${options.mmPerPx.toFixed(2)} mm/px · ${options.summaryLine}`, unicode),
    { x: margin, y, size: 9, font, color: muted },
  );
  y -= 14;

  // Embed Annotated Blueprint PNG
  try {
    const match = /^data:image\/png;base64,(.+)$/i.exec(options.annotatedImageDataUrl.trim());
    if (match) {
      const bin = atob(match[1]!);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const img = await doc.embedPng(bytes);
      const maxH = 310;
      const scale = Math.min(contentW / img.width, maxH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.drawRectangle({
        x: margin,
        y: y - drawH,
        width: drawW,
        height: drawH,
        borderColor: hairline,
        borderWidth: 0.75,
      });
      page.drawImage(img, { x: margin, y: y - drawH, width: drawW, height: drawH });
      y -= drawH + 18;
    }
  } catch {
    // Proceed to checklist even if image embedding fails
  }

  await appendMaterialChecklistToPdf(
    doc,
    page,
    y,
    [pageW, pageH],
    margin,
    options.materials,
    options.currencySymbol,
    font,
    fontBold,
    mono,
    rgb,
    unicode,
  );

  const bytes = await saveBrandedPdf(doc, {
    footerLabel: `${SITE_CONFIG.name} Blueprint Takeoff · ${SITE_CONFIG.domain}`,
    font,
    unicode,
  });
  triggerPdfDownload(bytes, "rookberry-annotated-blueprint.pdf");
}
