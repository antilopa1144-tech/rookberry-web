<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { mountStudioThree, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type PaintTone = "warm_plaster" | "sage_mist" | "slate_blue" | "terracotta";

  let {
    roomLengthMm = 4000,
    roomWidthMm = 3200,
    wallHeightMm = 2400,
    includeCeiling = true,
    accentWall = false,
    doorCount = 1,
    windowCount = 1,
  }: {
    roomLengthMm?: number;
    roomWidthMm?: number;
    wallHeightMm?: number;
    includeCeiling?: boolean;
    accentWall?: boolean;
    doorCount?: number;
    windowCount?: number;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let paintTone = $state<PaintTone>("sage_mist");

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getPaintHex(): string {
    if (paintTone === "warm_plaster") return "#ece3d3";
    if (paintTone === "slate_blue") return "#5e748a";
    if (paintTone === "terracotta") return "#b86b52";
    return "#98ad9b";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const L = Math.min(6.4, Math.max(2.2, roomLengthMm / 1000));
    const W = Math.min(5.2, Math.max(2.0, roomWidthMm / 1000));
    const H = Math.min(3.5, Math.max(1.9, wallHeightMm / 1000));
    const wallThick = 0.11;

    const floorMat = new T.MeshStandardMaterial({ color: "#caa574", roughness: 0.72, metalness: 0.02 });
    const mainWallMat = new T.MeshStandardMaterial({ color: getPaintHex(), roughness: 0.78, metalness: 0.02 });
    const accentMat = new T.MeshStandardMaterial({ color: "#3d4652", roughness: 0.72, metalness: 0.04 });
    const ceilMat = new T.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.9, metalness: 0.0 });
    const trimMat = new T.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.45, metalness: 0.05 });
    const doorMat = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.04 });
    const glassMat = new T.MeshStandardMaterial({ color: "#93c5fd", roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.65 });

    // Timber floor platform
    const floor = new T.Mesh(new T.BoxGeometry(L + wallThick * 2, 0.08, W + wallThick * 2), floorMat);
    floor.position.set(0, -0.04, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // Back North Wall (accent wall when accentWall is enabled!)
    const north = new T.Mesh(
      new T.BoxGeometry(L + wallThick * 2, H, wallThick),
      accentWall ? accentMat : mainWallMat,
    );
    north.position.set(0, H / 2, -W / 2 - wallThick / 2);
    north.castShadow = true;
    north.receiveShadow = true;
    root.add(north);

    // Left West Wall
    const west = new T.Mesh(new T.BoxGeometry(wallThick, H, W), mainWallMat);
    west.position.set(-L / 2 - wallThick / 2, H / 2, 0);
    west.castShadow = true;
    west.receiveShadow = true;
    root.add(west);

    // Right East Wall (stepped down to waist-cut height in cutaway mode for dollhouse visibility)
    const eastH = cutawayEnabled ? H * 0.46 : H;
    const east = new T.Mesh(new T.BoxGeometry(wallThick, eastH, W), mainWallMat);
    east.position.set(L / 2 + wallThick / 2, eastH / 2, 0);
    east.castShadow = true;
    east.receiveShadow = true;
    root.add(east);

    // Front South Wall (waist-cut dollhouse lip when cutaway ON)
    if (cutawayEnabled) {
      const south = new T.Mesh(new T.BoxGeometry(L + wallThick * 2, 0.24, wallThick), mainWallMat);
      south.position.set(0, 0.12, W / 2 + wallThick / 2);
      south.castShadow = true;
      root.add(south);
    } else {
      const south = new T.Mesh(new T.BoxGeometry(L + wallThick * 2, H, wallThick), mainWallMat);
      south.position.set(0, H / 2, W / 2 + wallThick / 2);
      south.castShadow = true;
      root.add(south);
    }

    // Optional Partial Ceiling Band (over back half in cutaway mode)
    if (includeCeiling) {
      const ceilD = cutawayEnabled ? W * 0.38 : W;
      const ceil = new T.Mesh(new T.BoxGeometry(L, 0.04, ceilD), ceilMat);
      ceil.position.set(0, H + 0.02, -W / 2 + ceilD / 2);
      ceil.castShadow = true;
      root.add(ceil);
    }

    // Crisp Baseboard Skirting on North & West walls
    const baseN = new T.Mesh(new T.BoxGeometry(L, 0.1, 0.018), trimMat);
    baseN.position.set(0, 0.05, -W / 2 + 0.009);
    root.add(baseN);

    const baseW = new T.Mesh(new T.BoxGeometry(0.018, 0.1, W), trimMat);
    baseW.position.set(-L / 2 + 0.009, 0.05, 0);
    root.add(baseW);

    // Doors on West Wall
    if (doorCount > 0) {
      const dw = 0.84;
      const dh = Math.min(H * 0.84, 2.02);
      const dFrame = new T.Mesh(new T.BoxGeometry(0.036, dh + 0.05, dw + 0.09), trimMat);
      dFrame.position.set(-L / 2 + 0.018, dh / 2, -W * 0.12);
      root.add(dFrame);

      const dLeaf = new T.Mesh(new T.BoxGeometry(0.024, dh, dw), doorMat);
      dLeaf.position.set(-L / 2 + 0.022, dh / 2, -W * 0.12);
      root.add(dLeaf);
    }

    // Windows on North Wall
    if (windowCount > 0) {
      const ww = Math.min(L * 0.38, 1.2);
      const wh = Math.min(H * 0.44, 1.05);
      const wy = H * 0.56;
      const wFrame = new T.Mesh(new T.BoxGeometry(ww + 0.09, wh + 0.09, 0.032), trimMat);
      wFrame.position.set(L * 0.16, wy, -W / 2 + 0.016);
      root.add(wFrame);

      const wGlass = new T.Mesh(new T.BoxGeometry(ww, wh, 0.02), glassMat);
      wGlass.position.set(L * 0.16, wy, -W / 2 + 0.024);
      root.add(wGlass);
    }
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const span = Math.max(roomLengthMm, roomWidthMm, 2600) / 1000;
    const endTarget = new T.Vector3(0, (wallHeightMm / 1000) * 0.36, 0);
    const endPos =
      preset === "top"
        ? new T.Vector3(0, span * 1.95, 0.05)
        : new T.Vector3(span * 0.92, span * 0.85, span * 1.15);
    flyTo(endPos, endTarget, preset === "top" ? 26 : 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.6, maxDistance: 13 });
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
    void roomLengthMm;
    void roomWidthMm;
    void wallHeightMm;
    void includeCeiling;
    void accentWall;
    void doorCount;
    void windowCount;
    void cutawayEnabled;
    void paintTone;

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
      { id: "top", label: "Top Plan", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "top")}
    swatches={[
      { id: "sage_mist", label: "Sage Mist", bg: "#98ad9b" },
      { id: "warm_plaster", label: "Warm Plaster", bg: "#ece3d3" },
      { id: "slate_blue", label: "Architectural Slate", bg: "#5e748a" },
      { id: "terracotta", label: "Terracotta Clay", bg: "#b86b52" },
    ]}
    activeSwatch={paintTone}
    onSwatch={(id) => (paintTone = id as PaintTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle dollhouse wall cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D room paint surface and accent wall preview"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D painted room…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getPaintHex()}`}></span>
          Main Walls
        </span>
        {#if accentWall}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#3d4652]"></span>
            Accent Wall
          </span>
        {/if}
        {#if includeCeiling}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-black/15 bg-[#f8fafc]"></span>
            Ceiling
          </span>
        {/if}
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
