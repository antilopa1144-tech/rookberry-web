import Dexie, { type Table } from "dexie";
import type { MarketStandard } from "@kerfkit/core";

export interface StoredQuoteSettings {
  companyName: string;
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
  | "ai-takeoff"
  | "custom";

export interface StoredBomItem {
  id: string;
  projectId: string;
  sourceTool: BomSourceTool;
  name: string;
  category: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  exactLabel: string;
  unitPrice: number;
  checked: boolean;
  createdAt: number;
}

export interface StoredCutProgress {
  id: string;
  checkedIds: string[];
  updatedAt: number;
}

class RookberryDatabase extends Dexie {
  projects!: Table<StoredProject, string>;
  bomItems!: Table<StoredBomItem, string>;
  cutProgress!: Table<StoredCutProgress, string>;

  constructor() {
    super("rookberry_v1");
    this.version(1).stores({
      projects: "id, name, marketStandard, createdAt, updatedAt",
      bomItems: "id, projectId, sourceTool, category, checked, createdAt",
      cutProgress: "id, updatedAt",
    });
  }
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
  items: Array<Omit<StoredBomItem, "id" | "projectId" | "sourceTool" | "checked" | "createdAt">>,
): Promise<{ project: StoredProject; totalCount: number; persisted: boolean }> {
  const project = await ensureActiveProject(marketStandard);
  const db = getDb();
  if (!db) return { project, totalCount: 0, persisted: false };

  try {
    const now = Date.now();
    const rows: StoredBomItem[] = items.map((item, idx) => ({
      ...item,
      id: `${sourceTool}-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: project.id,
      sourceTool,
      checked: false,
      createdAt: now + idx,
    }));

    await db.bomItems.bulkPut(rows);
    await db.projects.update(project.id, { updatedAt: now });
    const totalCount = await db.bomItems.where("projectId").equals(project.id).count();
    return { project, totalCount, persisted: true };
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
