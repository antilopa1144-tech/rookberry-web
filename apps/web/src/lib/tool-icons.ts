import {
  Box,
  BrickWall,
  Columns3,
  Fence,
  FileText,
  Frame,
  Grid3x3,
  House,
  LampCeiling,
  Layers,
  LayoutGrid,
  LayoutPanelTop,
  PaintRoller,
  PanelTop,
  Ruler,
  SquareStack,
  Thermometer,
  Trees,
  Wind,
  Zap,
  ArrowUpRight,
} from "@lucide/svelte";

export type LucideIconComponent = typeof Box;

const ICON_MAP: Record<string, LucideIconComponent> = {
  "ai-takeoff": FileText,
  "room-3d": Box,
  "room-takeoff": SquareStack,
  "cut-list": Ruler,
  "board-foot": Layers,
  "sheet-cut": LayoutGrid,
  "cabinet-box": LayoutPanelTop,
  drywall: SquareStack,
  framing: Columns3,
  concrete: Layers,
  deck: LayoutPanelTop,
  tile: Grid3x3,
  flooring: Layers,
  wallpaper: PanelTop,
  countertop: LayoutPanelTop,
  stairs: ArrowUpRight,
  roofing: House,
  landscape: Trees,
  paint: PaintRoller,
  fence: Fence,
  lighting: LampCeiling,
  "wire-gauge": Zap,
  insulation: Thermometer,
  "paver-patio": BrickWall,
  hvac: Wind,
  siding: PanelTop,
  "baseboard-trim": Frame,
};

export function getToolIcon(id: string): LucideIconComponent {
  return ICON_MAP[id] ?? Box;
}
