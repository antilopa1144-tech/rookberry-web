import Dexie, { type Table } from "dexie";
import { REGION_PRESETS, type MarketStandard } from "@kerfkit/core";

export interface StoredQuoteSettings {
  companyName: string;
  companyLogoDataUrl?: string;
  clientName: string;
  quoteNumber: string;
  validDays: number;
  markupPercent: number;
  laborHours: number;
  laborRate: number;
  laborFlatFee: number;
  taxPercent: number;
  taxLabor: boolean;
  notes: string;
  whiteLabelPdf?: boolean;
  publishedQuoteId?: string;
  publishedQuoteUrl?: string;
  publishedQuoteEditToken?: string;
  depositPercent?: number;
  paymentLinkUrl?: string;
  paymentInstructions?: string;
  companyLicense?: string;
  companyPhone?: string;
  companyEmail?: string;
  notifyWebhookUrl?: string;
}

export interface StoredProject {
  id: string;
  name: string;
  marketStandard: MarketStandard;
  quoteSettings?: StoredQuoteSettings;
  createdAt: number;
  updatedAt: number;
}

export type BomSourceTool =
  | "linear-cut"
  | "sheet-cut"
  | "drywall"
  | "concrete"
  | "deck"
  | "tile"
  | "stairs"
  | "roofing"
  | "landscape"
  | "room-3d"
  | "room-takeoff"
  | "framing"
  | "paint"
  | "fence"
  | "lighting"
  | "wire-gauge"
  | "insulation"
  | "paver-patio"
  | "hvac"
  | "siding"
  | "baseboard-trim"
  | "board-foot"
  | "cabinet-box"
  | "flooring"
  | "wallpaper"
  | "countertop"
  | "masonry"
  | "asphalt"
  | "gutter"
  | "plan-takeoff"
  | "ai-takeoff"
  | "custom";

export interface StoredBomItem {
  id: string;
  projectId: string;
  sourceTool: BomSourceTool;
  room?: string;
  name: string;
  category: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  exactLabel: string;
  unitPrice: number;
  marketStandard?: MarketStandard;
  currencyCode?: string;
  priceUpdatedAt?: number;
  checked: boolean;
  createdAt: number;
}

export interface StoredCutProgress {
  id: string;
  checkedIds: string[];
  updatedAt: number;
}

export interface StoredCutRevision {
  id: string;
  revNumber: number;
  label: string;
  createdAt: number;
  stockPresetId: string;
  stockWidthMm: number;
  stockHeightMm: number;
  kerfMm: number;
  edgeTrimMm: number;
  minReusableOffcutMm: number;
  allowRotation: boolean;
  sheetUnitPrice: number;
  edgeBandingRatePerM: number;
  setupFee: number;
  minimumOrder: number;
  taxPercent: number;
  parts: Array<{
    id: string;
    label: string;
    widthMm: number;
    heightMm: number;
    quantity: number;
    canRotate?: boolean;
    edgeBanding?: "none" | "two_long" | "all_four";
  }>;
  snapshotSummary: {
    sheetsCount: number;
    edgeBandingMeters: number;
    grandTotal: number;
    minimumApplied: boolean;
  };
}

export interface StoredPriceBookEntry {
  id: string;
  marketStandard: MarketStandard;
  normalizedName: string;
  name: string;
  unitPrice: number;
  unitLabel: string;
  currencyCode: string;
  updatedAt: number;
}

export interface StoredQuoteRevision {
  id: string;
  projectId: string;
  revNumber: number;
  quoteNumber: string;
  createdAt: number;
  marketStandard: MarketStandard;
  currencyCode: string;
  grandTotal: number;
  itemCount: number;
  settings: StoredQuoteSettings;
  lines: Array<{
    room?: string;
    name: string;
    quantity: number;
    unitLabel: string;
    clientUnitPrice: number;
    clientLineTotal: number;
  }>;
}

class RookberryDatabase extends Dexie {
  projects!: Table<StoredProject, string>;
  bomItems!: Table<StoredBomItem, string>;
  cutProgress!: Table<StoredCutProgress, string>;
  cutRevisions!: Table<StoredCutRevision, string>;
  priceBook!: Table<StoredPriceBookEntry, string>;
  quoteRevisions!: Table<StoredQuoteRevision, string>;

  constructor() {
    super("rookberry_v1");
    this.version(1).stores({
      projects: "id, name, marketStandard, createdAt, updatedAt",
      bomItems: "id, projectId, sourceTool, category, checked, createdAt",
      cutProgress: "id, updatedAt",
    });
    this.version(2).stores({
      projects: "id, name, marketStandard, createdAt, updatedAt",
      bomItems: "id, projectId, sourceTool, category, checked, createdAt",
      cutProgress: "id, updatedAt",
      cutRevisions: "id, revNumber, createdAt",
    });
    this.version(3).stores({
      projects: "id, name, marketStandard, createdAt, updatedAt",
      bomItems: "id, projectId, sourceTool, category, checked, createdAt",
      cutProgress: "id, updatedAt",
      cutRevisions: "id, revNumber, createdAt",
      priceBook: "id, marketStandard, normalizedName, updatedAt",
      quoteRevisions: "id, projectId, revNumber, createdAt",
    });
  }
}

export function normalizeMaterialKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function savePriceBookEntry(params: {
  marketStandard: MarketStandard;
  name: string;
  unitPrice: number;
  unitLabel: string;
}): Promise<void> {
  const db = getDb();
  if (!db) return;
  const normalizedName = normalizeMaterialKey(params.name);
  if (!normalizedName || !Number.isFinite(params.unitPrice) || params.unitPrice < 0) return;
  try {
    await db.priceBook.put({
      id: `${params.marketStandard}:${normalizedName}`,
      marketStandard: params.marketStandard,
      normalizedName,
      name: params.name.trim(),
      unitPrice: params.unitPrice,
      unitLabel: params.unitLabel,
      currencyCode: REGION_PRESETS[params.marketStandard].currency,
      updatedAt: Date.now(),
    });
  } catch {
    // Ignore storage errors
  }
}

export async function listPriceBookEntries(
  marketStandard: MarketStandard,
): Promise<StoredPriceBookEntry[]> {
  const db = getDb();
  if (!db) return [];
  try {
    return await db.priceBook.where("marketStandard").equals(marketStandard).reverse().sortBy("updatedAt");
  } catch {
    return [];
  }
}

export async function deletePriceBookEntry(id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.priceBook.delete(id);
  } catch {
    // Ignore storage errors
  }
}

export async function exportPriceBookCsv(marketStandard: MarketStandard): Promise<string> {
  const entries = await listPriceBookEntries(marketStandard);
  const header = "Name,UnitPrice,UnitLabel,Currency";
  const rows = entries.map((e) => [
    `"${e.name.replace(/"/g, '""')}"`,
    e.unitPrice.toFixed(2),
    `"${e.unitLabel.replace(/"/g, '""')}"`,
    e.currencyCode,
  ].join(","));
  return [header, ...rows].join("\n");
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function importPriceBookCsv(
  marketStandard: MarketStandard,
  csvText: string,
): Promise<{ imported: number }> {
  const db = getDb();
  if (!db) return { imported: 0 };
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let imported = 0;
  for (let i = 0; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]!);
    if (i === 0 && cols[0]?.toLowerCase() === "name") continue;
    const name = cols[0] ?? "";
    const price = Number(String(cols[1] ?? "").replace(/[^0-9.-]/g, ""));
    const unitLabel = cols[2] || "unit";
    if (!name || !Number.isFinite(price) || price < 0) continue;
    await savePriceBookEntry({
      marketStandard,
      name,
      unitPrice: price,
      unitLabel,
    });
    imported += 1;
  }
  return { imported };
}

let dbInstance: RookberryDatabase | null = null;
let dbUnavailable = false;

export function getDb(): RookberryDatabase | null {
  if (typeof window === "undefined" || dbUnavailable) return null;
  try {
    if (!dbInstance) {
      dbInstance = new RookberryDatabase();
    }
    return dbInstance;
  } catch {
    dbUnavailable = true;
    return null;
  }
}

const ACTIVE_PROJECT_KEY = "rookberry_active_project_id_v1";

export function getStoredActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(projectId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export async function ensureActiveProject(marketStandard: MarketStandard): Promise<StoredProject> {
  const fallback: StoredProject = {
    id: "default-project",
    name: "Main Remodel Project",
    marketStandard,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const db = getDb();
  if (!db) return fallback;

  try {
    const storedId = getStoredActiveProjectId();
    if (storedId) {
      const selected = await db.projects.get(storedId);
      if (selected) return selected;
    }

    const existing = await db.projects.orderBy("updatedAt").reverse().first();
    if (existing) {
      setActiveProjectId(existing.id);
      return existing;
    }
    await db.projects.put(fallback);
    setActiveProjectId(fallback.id);
    return fallback;
  } catch {
    dbUnavailable = true;
    return fallback;
  }
}

export async function addItemsToActiveProject(
  marketStandard: MarketStandard,
  sourceTool: BomSourceTool,
  items: Array<
    Omit<
      StoredBomItem,
      "id" | "projectId" | "sourceTool" | "checked" | "createdAt" | "marketStandard" | "currencyCode" | "priceUpdatedAt"
    >
  >,
): Promise<{ project: StoredProject; totalCount: number; persisted: boolean; switchedProject?: boolean }> {
  let project = await ensureActiveProject(marketStandard);
  const db = getDb();
  if (!db) return { project, totalCount: 0, persisted: false };

  let switchedProject = false;
  try {
    const now = Date.now();
    // P0.3: Never mix items priced in one market/currency into a project locked to another currency.
    if (project.marketStandard !== marketStandard) {
      const sameMarketProject = await db.projects
        .where("marketStandard")
        .equals(marketStandard)
        .reverse()
        .sortBy("updatedAt")
        .then((list) => list[0]);

      if (sameMarketProject) {
        project = sameMarketProject;
      } else {
        const cfg = REGION_PRESETS[marketStandard];
        const newProj: StoredProject = {
          id: `proj-${marketStandard}-${now}`,
          name: `${marketStandard.toUpperCase()} Project (${cfg.currency})`,
          marketStandard,
          createdAt: now,
          updatedAt: now,
        };
        await db.projects.put(newProj);
        project = newProj;
      }
      setActiveProjectId(project.id);
      switchedProject = true;
    }

    const currencyCode = REGION_PRESETS[marketStandard].currency;
    // Apply saved contractor Price Book overrides for this market automatically
    const savedPrices = new Map<string, number>();
    try {
      const entries = await db.priceBook.where("marketStandard").equals(marketStandard).toArray();
      for (const entry of entries) {
        savedPrices.set(entry.normalizedName, entry.unitPrice);
      }
    } catch {
      // Ignore if priceBook not yet initialized
    }

    const rows: StoredBomItem[] = items.map((item, idx) => {
      const remembered = savedPrices.get(normalizeMaterialKey(item.name));
      return {
        ...item,
        unitPrice: remembered !== undefined ? remembered : item.unitPrice,
        id: `${sourceTool}-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: project.id,
        sourceTool,
        marketStandard,
        currencyCode,
        priceUpdatedAt: now,
        checked: false,
        createdAt: now + idx,
      };
    });

    await db.bomItems.bulkPut(rows);
    await db.projects.update(project.id, { updatedAt: now });
    const totalCount = await db.bomItems.where("projectId").equals(project.id).count();
    return { project, totalCount, persisted: true, switchedProject };
  } catch {
    dbUnavailable = true;
    return { project, totalCount: 0, persisted: false };
  }
}

export async function getActiveBomCount(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  try {
    const storedId = getStoredActiveProjectId();
    const project = storedId
      ? ((await db.projects.get(storedId)) ?? (await db.projects.orderBy("updatedAt").reverse().first()))
      : await db.projects.orderBy("updatedAt").reverse().first();
    if (!project) return 0;
    return await db.bomItems.where("projectId").equals(project.id).count();
  } catch {
    return 0;
  }
}

export interface RookberryBackupPayload {
  format: "rookberry-backup";
  version: 1;
  exportedAt: string;
  projects: StoredProject[];
  bomItems: StoredBomItem[];
  cutRevisions: StoredCutRevision[];
  priceBook?: StoredPriceBookEntry[];
  quoteRevisions?: StoredQuoteRevision[];
}

export async function exportWorkspaceBackupJson(): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  try {
    const [projects, bomItems, cutRevisions, priceBook, quoteRevisions] = await Promise.all([
      db.projects.toArray(),
      db.bomItems.toArray(),
      db.cutRevisions.toArray(),
      db.priceBook.toArray().catch(() => []),
      db.quoteRevisions.toArray().catch(() => []),
    ]);
    const payload: RookberryBackupPayload = {
      format: "rookberry-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      projects,
      bomItems,
      cutRevisions,
      priceBook,
      quoteRevisions,
    };
    return JSON.stringify(payload, null, 2);
  } catch {
    return null;
  }
}

export async function importWorkspaceBackupJson(rawText: string): Promise<
  | { ok: true; projectsRestored: number; itemsRestored: number; revisionsRestored: number }
  | { ok: false; error: string }
> {
  const db = getDb();
  if (!db) return { ok: false, error: "Browser storage is unavailable." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as RookberryBackupPayload).format !== "rookberry-backup" ||
    (parsed as RookberryBackupPayload).version !== 1
  ) {
    return { ok: false, error: "Unrecognized backup format. Expected a .rookberry.json file." };
  }
  const data = parsed as RookberryBackupPayload;
  const projects = Array.isArray(data.projects) ? data.projects : [];
  const bomItems = Array.isArray(data.bomItems) ? data.bomItems : [];
  const cutRevisions = Array.isArray(data.cutRevisions) ? data.cutRevisions : [];
  const priceBook = Array.isArray(data.priceBook) ? data.priceBook : [];
  const quoteRevisions = Array.isArray(data.quoteRevisions) ? data.quoteRevisions : [];
  try {
    if (projects.length > 0) await db.projects.bulkPut(projects);
    if (bomItems.length > 0) await db.bomItems.bulkPut(bomItems);
    if (cutRevisions.length > 0) await db.cutRevisions.bulkPut(cutRevisions);
    if (priceBook.length > 0) await db.priceBook.bulkPut(priceBook);
    if (quoteRevisions.length > 0) await db.quoteRevisions.bulkPut(quoteRevisions);
    if (projects[0]?.id) setActiveProjectId(projects[0].id);
    return {
      ok: true,
      projectsRestored: projects.length,
      itemsRestored: bomItems.length,
      revisionsRestored: cutRevisions.length,
    };
  } catch {
    return { ok: false, error: "Could not save imported backup to browser storage." };
  }
}
