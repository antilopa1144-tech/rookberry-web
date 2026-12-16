<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { LandscapeMaterialId } from "@kerfkit/core";
  import { mountStudioThree, seededRand, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type BedTone = "mulch" | "gravel" | "topsoil";

  let {
    materialId = "mulch",
    avgDepthMm = 75,
    includeFabric = true,
    includeEdging = false,
  }: {
    materialId?: LandscapeMaterialId;
    avgDepthMm?: number;
    includeFabric?: boolean;
    includeEdging?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let bedTone = $state<BedTone>("mulch");
  let lastMatSynced = $state<LandscapeMaterialId | null>(null);

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getFillHex(): string {
    if (bedTone === "gravel") return "#9ca3af";
    if (bedTone === "topsoil") return "#4a3829";
    return "#5c3b28";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const L = 3.6;
    const W = 2.4;
    const soilH = 0.24;
    const fabricH = includeFabric ? 0.014 : 0;
    const fillH = Math.min(0.28, Math.max(0.05, avgDepthMm / 650));

    const soilMat = new T.MeshStandardMaterial({ color: "#6b5744", roughness: 0.96, metalness: 0.0 });
    const fabricMat = new T.MeshStandardMaterial({ color: "#1f2429", roughness: 0.9, metalness: 0.04 });
    const fillMat = new T.MeshStandardMaterial({ color: getFillHex(), roughness: bedTone === "gravel" ? 0.92 : 0.95, metalness: 0.02 });
    const edgingMat = new T.MeshStandardMaterial({ color: "#27272a", roughness: 0.55, metalness: 0.25 });

    // Compacted Subgrade Soil Base
    const soil = new T.Mesh(new T.BoxGeometry(L + 0.3, soilH, W + 0.3), soilMat);
    soil.position.set(0, soilH / 2, 0);
    soil.receiveShadow = true;
    root.add(soil);

    // Optional Geotextile Weed Barrier Fabric (stepped cutaway at right-front)
    let curY = soilH;
    if (includeFabric) {
      const fabW = cutawayEnabled ? L * 0.84 : L;
      const fab = new T.Mesh(new T.BoxGeometry(fabW, fabricH, W), fabricMat);
      fab.position.set(-L / 2 + fabW / 2, curY + fabricH / 2, 0);
      fab.receiveShadow = true;
      root.add(fab);
      curY += fabricH;
    }

    // Main Mulch / Gravel / Topsoil Bed (stepped back at 68% width when cutaway active)
    const fillW = cutawayEnabled ? L * 0.68 : L;
    const fillBox = new T.Mesh(new T.BoxGeometry(fillW, fillH, W), fillMat);
    fillBox.position.set(-L / 2 + fillW / 2, curY + fillH / 2, 0);
    fillBox.castShadow = true;
    fillBox.receiveShadow = true;
    root.add(fillBox);

    // Decorative Aggregate / Bark Chips on top surface (InstancedMesh)
    const chipGeo =
      bedTone === "gravel"
        ? new T.DodecahedronGeometry(0.026, 0)
        : new T.BoxGeometry(0.065, 0.015, 0.032);
    const chipMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const baseCol = new T.Color(getFillHex());
    const count = 240;
    const inst = new T.InstancedMesh(chipGeo, chipMat, count);
    inst.castShadow = true;
    const dummy = new T.Object3D();
    const col = new T.Color();
    for (let i = 0; i < count; i++) {
      const rx = -L / 2 + 0.08 + seededRand(i * 11) * (fillW - 0.16);
      const rz = -W / 2 + 0.08 + seededRand(i * 17) * (W - 0.16);
      dummy.position.set(rx, curY + fillH + 0.008, rz);
      dummy.rotation.set(seededRand(i * 3) * 0.5, seededRand(i * 5) * Math.PI, seededRand(i * 7) * 0.4);
      dummy.scale.setScalar(0.8 + seededRand(i * 19) * 0.5);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      col.copy(baseCol).multiplyScalar(0.82 + seededRand(i * 23) * 0.34);
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);

    // Optional Perimeter Edging Strip
    if (includeEdging) {
      const edgeH = fillH + 0.06;
      const backE = new T.Mesh(new T.BoxGeometry(L, edgeH, 0.025), edgingMat);
      backE.position.set(0, soilH + edgeH / 2 - 0.02, -W / 2 - 0.012);
      root.add(backE);

      const leftE = new T.Mesh(new T.BoxGeometry(0.025, edgeH, W), edgingMat);
      leftE.position.set(-L / 2 - 0.012, soilH + edgeH / 2 - 0.02, 0);
      root.add(leftE);

      const frontEdgeLen = cutawayEnabled ? L * 0.68 : L;
      const frontE = new T.Mesh(new T.BoxGeometry(frontEdgeLen, edgeH, 0.025), edgingMat);
      frontE.position.set(-L / 2 + frontEdgeLen / 2, soilH + edgeH / 2 - 0.02, W / 2 + 0.012);
      root.add(frontE);
    }
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const endTarget = new T.Vector3(0, 0.2, 0);
    const endPos =
      preset === "top"
        ? new T.Vector3(0, 5.2, 0.04)
        : new T.Vector3(3.1, 2.45, 3.3);
    flyTo(endPos, endTarget, preset === "top" ? 26 : 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.4, maxDistance: 10 });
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
    if (lastMatSynced !== materialId) {
      lastMatSynced = materialId;
      bedTone =
        materialId === "gravel" || materialId === "river-rock" || materialId === "sand"
          ? "gravel"
          : materialId === "topsoil" || materialId === "compost"
            ? "topsoil"
            : "mulch";
    }
  });

  $effect(() => {
    void materialId;
    void avgDepthMm;
    void includeFabric;
    void includeEdging;
    void cutawayEnabled;
    void bedTone;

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
      { id: "top", label: "Top View", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "top")}
    swatches={[
      { id: "mulch", label: "Bark Mulch", bg: "#5c3b28" },
      { id: "gravel", label: "Crushed Stone", bg: "#9ca3af" },
      { id: "topsoil", label: "Rich Topsoil", bg: "#4a3829" },
    ]}
    activeSwatch={bedTone}
    onSwatch={(id) => (bedTone = id as BedTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle subgrade & weed fabric cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D landscape bed, weed barrier fabric, and edging cutaway"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D bed layers…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getFillHex()}`}></span>
          Fill Layer
        </span>
        {#if includeFabric}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-white/20 bg-[#1f2429]"></span>
            Weed Fabric
          </span>
        {/if}
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#6b5744]"></span>
          Subgrade
        </span>
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
