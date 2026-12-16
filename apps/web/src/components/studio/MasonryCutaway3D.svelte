<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { MasonryBondPattern, MasonryUnitId } from "@kerfkit/core";
  import { mountStudioThree, seededRand, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type BrickTone = "red_clay" | "buff_sand" | "charcoal_cmu";

  let {
    unitId = "us-modular-brick",
    bondPattern = "running",
    doubleWythe = false,
    openingCount = 1,
    includeFooting = true,
    includeWallTies = true,
  }: {
    unitId?: MasonryUnitId;
    bondPattern?: MasonryBondPattern;
    doubleWythe?: boolean;
    openingCount?: number;
    includeFooting?: boolean;
    includeWallTies?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "elevation">("cutaway");
  let cutawayEnabled = $state(true);
  let brickTone = $state<BrickTone>("red_clay");
  let lastUnitSynced = $state<MasonryUnitId | null>(null);

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getUnitHex(): string {
    if (brickTone === "buff_sand") return "#cbb18a";
    if (brickTone === "charcoal_cmu") return "#6b7280";
    return "#a64d3b";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const isBlock = unitId === "us-cmu-8in" || unitId === "eu-poroton-block";
    const wallW = 3.6;
    const wallH = 2.15;
    const uLen = isBlock ? 0.39 : 0.215;
    const uHgt = isBlock ? 0.19 : 0.068;
    const uDep = isBlock ? 0.19 : 0.1;
    const joint = 0.012;
    const wythes = doubleWythe ? 2 : 1;

    const unitBase = new T.Color(getUnitHex());
    const mortarMat = new T.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.92 });
    const concMat = new T.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.88 });
    const steelMat = new T.MeshStandardMaterial({ color: "#334155", roughness: 0.45, metalness: 0.7 });
    const glassMat = new T.MeshStandardMaterial({ color: "#64748b", roughness: 0.2, metalness: 0.3, transparent: true, opacity: 0.6 });

    // Concrete Strip Footing
    if (includeFooting) {
      const foot = new T.Mesh(new T.BoxGeometry(wallW + 0.3, 0.26, uDep * wythes + 0.28), concMat);
      foot.position.set(0, -0.13, 0);
      foot.receiveShadow = true;
      foot.castShadow = true;
      root.add(foot);
    } else {
      const pad = new T.Mesh(new T.BoxGeometry(wallW + 0.3, 0.06, 0.7), mortarMat);
      pad.position.set(0, -0.03, 0);
      pad.receiveShadow = true;
      root.add(pad);
    }

    // Window Opening Bounds
    const hasWin = openingCount > 0;
    const winCx = -0.35;
    const winW = 0.95;
    const winY0 = 0.72;
    const winY1 = 1.68;

    // Mortar Core Backing Plane (slightly recessed, stops at cutaway 86% width)
    const coreW = cutawayEnabled ? wallW * 0.82 : wallW - 0.04;
    const coreH = wallH - 0.04;
    const core = new T.Mesh(new T.BoxGeometry(coreW, coreH, 0.02), mortarMat);
    core.position.set(-wallW / 2 + coreW / 2 + 0.02, coreH / 2, -(uDep * wythes) / 2 + 0.03);
    root.add(core);

    if (hasWin) {
      const glass = new T.Mesh(new T.BoxGeometry(winW - 0.04, winY1 - winY0 - 0.04, 0.02), glassMat);
      glass.position.set(winCx, (winY0 + winY1) / 2, 0);
      root.add(glass);

      const lintel = new T.Mesh(new T.BoxGeometry(winW + 0.3, 0.075, uDep * wythes + 0.015), steelMat);
      lintel.position.set(winCx, winY1 + 0.04, 0);
      lintel.castShadow = true;
      root.add(lintel);
    }

    // Optional Galvanized Wall Ties / Joint Wire
    if (includeWallTies) {
      const tieRows = [wallH * 0.25, wallH * 0.52, wallH * 0.78];
      tieRows.forEach((ty) => {
        for (let tx = -wallW / 2 + 0.35; tx < (cutawayEnabled ? wallW * 0.42 : wallW / 2 - 0.2); tx += 0.6) {
          if (hasWin && Math.abs(tx - winCx) < winW / 2 + 0.05 && ty > winY0 && ty < winY1) continue;
          const tie = new T.Mesh(new T.BoxGeometry(0.035, 0.008, uDep * wythes + 0.06), steelMat);
          tie.position.set(tx, ty, 0);
          root.add(tie);
        }
      });
    }

    // Bricks / CMU Blocks via InstancedMesh
    interface BrickPos {
      x: number;
      y: number;
      z: number;
      w: number;
      seed: number;
    }
    const items: BrickPos[] = [];
    const courses = Math.floor(wallH / (uHgt + joint));

    for (let wIdx = 0; wIdx < wythes; wIdx++) {
      const wz = -(uDep * wythes) / 2 + uDep / 2 + wIdx * (uDep + 0.012);
      for (let r = 0; r < courses; r++) {
        const y = r * (uHgt + joint) + uHgt / 2 + 0.01;
        // Step back right edge progressively to reveal mortar bed, wall ties, and footing!
        const rowFrac = cutawayEnabled ? Math.max(0.54, 0.94 - (r / Math.max(1, courses)) * 0.36) : 1.0;
        const maxRowX = -wallW / 2 + wallW * rowFrac;
        const stagger = r % 2 === 1 ? (uLen + joint) * 0.5 : 0;

        for (let x = -wallW / 2 - stagger; x < maxRowX; x += uLen + joint) {
          const bw = bondPattern === "flemish" && r % 2 === 1 ? uLen * 0.58 : uLen;
          const x0 = Math.max(-wallW / 2, x);
          const x1 = Math.min(maxRowX, x + bw);
          const actualW = x1 - x0;
          if (actualW < 0.035) continue;

          const cx = (x0 + x1) / 2;
          if (hasWin && cx > winCx - winW / 2 - 0.02 && cx < winCx + winW / 2 + 0.02 && y > winY0 && y < winY1) {
            continue;
          }
          if (items.length < 2200) {
            items.push({ x: cx, y, z: wz, w: actualW - 0.004, seed: items.length + 1 });
          }
        }
      }
    }

    if (items.length > 0) {
      const geo = new T.BoxGeometry(1, uHgt, uDep);
      const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
      const inst = new T.InstancedMesh(geo, mat, items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      const dummy = new T.Object3D();
      const col = new T.Color();

      items.forEach((b, idx) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        col.copy(unitBase).multiplyScalar(0.86 + seededRand(b.seed * 7) * 0.24);
        inst.setColorAt(idx, col);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
    }
  }

  function flyToPreset(preset: "cutaway" | "elevation", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const endTarget = new T.Vector3(0, 0.95, 0);
    const endPos =
      preset === "elevation"
        ? new T.Vector3(0, 1.0, 5.2)
        : new T.Vector3(3.1, 1.85, 3.8);
    flyTo(endPos, endTarget, 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.5, maxDistance: 11 });
      if (disposed) {
        handle.destroy();
        handle = null;
        return;
      }
      buildDiorama();
      flyToPreset("cutaway", true);
      loading = false;
    } catch (err) {
      loading = false;
      webglError = err instanceof Error ? err.message : "Could not initialize WebGL.";
    }
  });

  $effect(() => {
    if (lastUnitSynced !== unitId) {
      lastUnitSynced = unitId;
      brickTone =
        unitId === "us-cmu-8in"
          ? "charcoal_cmu"
          : unitId === "eu-poroton-block"
            ? "buff_sand"
            : "red_clay";
    }
  });

  $effect(() => {
    void unitId;
    void bondPattern;
    void doubleWythe;
    void openingCount;
    void includeFooting;
    void includeWallTies;
    void cutawayEnabled;
    void brickTone;

    if (handle && !disposed) {
      buildDiorama();
      flyToPreset(cameraPreset, true);
    }
  });

  onDestroy(() => {
    disposed = true;
    handle?.destroy();
    handle = null;
  });
</script>

<div class="overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[#f4f5f7] dark:bg-[#181614]">
  <CutawayHudBar
    presets={[
      { id: "cutaway", label: "Iso 3D", icon: "box" },
      { id: "elevation", label: "Elevation", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "elevation")}
    swatches={[
      { id: "red_clay", label: "Red Clay Brick", bg: "#a64d3b" },
      { id: "buff_sand", label: "Buff Sandstone", bg: "#cbb18a" },
      { id: "charcoal_cmu", label: "CMU Concrete Gray", bg: "#6b7280" },
    ]}
    activeSwatch={brickTone}
    onSwatch={(id) => (brickTone = id as BrickTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle stepped brick/mortar/footing cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D brick and CMU masonry wall cutaway"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D masonry courses…</span>
      </div>
    {/if}

    {#if webglError}
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--bg-surface)] p-6 text-center">
        <p class="text-sm font-semibold text-[var(--text-primary)]">3D WebGL preview unavailable</p>
        <p class="max-w-sm text-xs text-[var(--text-secondary)]">{webglError}</p>
      </div>
    {/if}

    <div class="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div class="pointer-events-auto inline-flex flex-wrap items-center gap-2.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/92 px-3 py-1 text-[var(--text-primary)] backdrop-blur-xs">
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getUnitHex()}`}></span>
          {unitId.includes("brick") ? "Clay Brick" : "Masonry Block"}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#cbd5e1]"></span>
          Mortar Core
        </span>
        {#if includeFooting}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#94a3b8]"></span>
            Strip Footing
          </span>
        {/if}
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
