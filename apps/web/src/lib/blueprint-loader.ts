import type { MarketStandard } from "@kerfkit/core";

export interface LoadedBlueprint {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  sourceName: string;
  pageCount: number;
  currentPage: number;
  pdfData?: Uint8Array;
}

/** Renders a clean sample vector floorplan matched to the preset coordinates in PLAN_BLUEPRINT_PRESETS (960x600). */
export function createSampleBlueprintCanvas(market: MarketStandard): LoadedBlueprint {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext("2d")!;

  // Crisp blueprint drafting sheet
  ctx.fillStyle = "#f9f7f2";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle architectural grid
  ctx.strokeStyle = "#eae5dc";
  ctx.lineWidth = 1;
  for (let x = 20; x < 960; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 20);
    ctx.lineTo(x, 580);
    ctx.stroke();
  }
  for (let y = 20; y < 600; y += 30) {
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(940, y);
    ctx.stroke();
  }

  // Outer floorplan perimeter walls (110,100 -> 830,460)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(110, 100, 720, 360);

  // Wall thickness outlines
  ctx.strokeStyle = "#1f2428";
  ctx.lineWidth = 6;
  ctx.strokeRect(110, 100, 720, 360);

  // Partition walls: Bath at x=560..830, y=100..340; Hallway below y=340..460
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(560, 100);
  ctx.lineTo(560, 460);
  ctx.moveTo(560, 340);
  ctx.lineTo(830, 340);
  ctx.stroke();

  // Door swing arcs
  ctx.strokeStyle = "#6b7280";
  ctx.lineWidth = 1.5;
  // Bath door at x=560, y=220
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(556, 195, 8, 50);
  ctx.beginPath();
  ctx.arc(560, 195, 45, 0, Math.PI / 2);
  ctx.stroke();
  // Suite entry door at y=460, x=695
  ctx.fillRect(665, 455, 55, 10);
  ctx.beginPath();
  ctx.arc(665, 460, 50, -Math.PI / 2, 0);
  ctx.stroke();

  // Fixtures in Bath (vanity & tub)
  ctx.strokeStyle = "#9ca3af";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(755, 112, 65, 215);
  ctx.strokeRect(762, 120, 51, 199);
  ctx.strokeRect(575, 112, 120, 46);
  ctx.beginPath();
  ctx.arc(635, 135, 16, 0, Math.PI * 2);
  ctx.stroke();

  // Room labels
  ctx.fillStyle = "#374151";
  ctx.font = "600 18px 'Instrument Sans', system-ui, sans-serif";
  ctx.textAlign = "center";
  const isUs = market === "us";
  ctx.fillText(isUs ? "BEDROOM SUITE (15' × 12')" : "LIVING / BEDROOM (4.50 × 3.60 m)", 335, 275);
  ctx.font = "600 15px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(isUs ? "EN-SUITE BATH (9' × 8')" : "BATHROOM (2.70 × 2.40 m)", 695, 225);
  ctx.font = "500 13px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillStyle = "#6b7280";
  ctx.fillText(isUs ? "HALL / ENTRY (9' × 4')" : "HALL / ENTRY (2.70 × 1.20 m)", 695, 405);

  // Dimension reference bar along bottom (110 -> 830 at y=500)
  ctx.strokeStyle = "#c2410c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 500);
  ctx.lineTo(830, 500);
  ctx.moveTo(110, 488);
  ctx.lineTo(110, 512);
  ctx.moveTo(830, 488);
  ctx.lineTo(830, 512);
  ctx.stroke();
  ctx.fillStyle = "#c2410c";
  ctx.font = "600 14px 'IBM Plex Mono', monospace";
  ctx.fillText(isUs ? "CALIBRATION SPAN: 24'-0\" (288 in)" : "CALIBRATION SPAN: 7,200 mm (7.20 m)", 470, 526);

  // Architectural title block
  ctx.fillStyle = "#6b7280";
  ctx.font = "500 11px 'IBM Plex Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText("SHEET A-101 · FLOOR PLAN TAKEOFF SAMPLE", 110, 74);

  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    sourceName: isUs ? "Sample_US_Suite_Plan.vec" : "Sample_Metric_Floorplan.vec",
    pageCount: 1,
    currentPage: 1,
  };
}

export async function loadBlueprintFromFile(file: File, pageNumber = 1): Promise<LoadedBlueprint> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    return renderPdfPageToBlueprint(bytes, file.name, pageNumber);
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image file."));
    });
    const maxDim = 2200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(100, Math.round(img.naturalWidth * scale));
    const h = Math.max(100, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    return {
      canvas,
      width: w,
      height: h,
      sourceName: file.name,
      pageCount: 1,
      currentPage: 1,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderPdfPageToBlueprint(
  pdfBytes: Uint8Array,
  sourceName: string,
  pageNumber = 1,
): Promise<LoadedBlueprint> {
  const pdfjs = await import("pdfjs-dist");
  const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const loadingTask = pdfjs.getDocument({ data: pdfBytes.slice() });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const safePage = Math.max(1, Math.min(pageCount, pageNumber));
  const page = await pdf.getPage(safePage);

  const baseViewport = page.getViewport({ scale: 1 });
  const targetMaxPx = 1800;
  const scale = Math.max(1.2, Math.min(2.6, targetMaxPx / Math.max(baseViewport.width, baseViewport.height)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, canvas, viewport }).promise;

  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    sourceName,
    pageCount,
    currentPage: safePage,
    pdfData: pdfBytes,
  };
}
