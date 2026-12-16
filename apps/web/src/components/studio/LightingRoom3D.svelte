<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { LightFixturePoint } from "@kerfkit/core";
  import { mountStudioThree, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type KelvinTone = "2700k" | "3000k" | "4000k";

  let {
    roomLengthMm = 4500,
    roomWidthMm = 3600,
    ceilingHeightMm = 2600,
    beamAngleDeg = 100,
    points = [],
    showBeamCones = true,
  }: {
    roomLengthMm?: number;
    roomWidthMm?: number;
    ceilingHeightMm?: number;
    beamAngleDeg?: number;
    points?: LightFixturePoint[];
    showBeamCones?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let kelvinTone = $state<KelvinTone>("3000k");

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getConeHex(): string {
    if (kelvinTone === "2700k") return "#f5b85c";
    if (kelvinTone === "4000k") return "#dbeafe";
    return "#fde68a";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const L = Math.min(7.2, Math.max(2.0, roomLengthMm / 1000));
    const W = Math.min(6.0, Math.max(1.8, roomWidthMm / 1000));
    const H = Math.min(4.0, Math.max(2.0, ceilingHeightMm / 1000));
    const scaleX = L / Math.max(roomLengthMm, 1);
    const scaleZ = W / Math.max(roomWidthMm, 1);
    const wallT = 0.1;

    const floorMat = new T.MeshStandardMaterial({ color: "#b68e5c", roughness: 0.72, metalness: 0.02 });
    const wallMat = new T.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.86, metalness: 0.02 });
    const ceilFrameMat = new T.MeshStandardMaterial({ color: "#64748b", roughness: 0.6, metalness: 0.1 });
    const waferMat = new T.MeshStandardMaterial({ color: "#f8fafc", emissive: getConeHex(), emissiveIntensity: 0.65, roughness: 0.25 });
    const coneMat = new T.MeshBasicMaterial({
      color: getConeHex(),
      transparent: true,
      opacity: 0.16,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const poolMat = new T.MeshBasicMaterial({
      color: getConeHex(),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    // Timber floor
    const floor = new T.Mesh(new T.BoxGeometry(L + wallT * 2, 0.07, W + wallT * 2), floorMat);
    floor.position.set(0, -0.035, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // Back & Left walls full height; Front & Right cutaway waist height
    const north = new T.Mesh(new T.BoxGeometry(L + wallT * 2, H, wallT), wallMat);
    north.position.set(0, H / 2, -W / 2 - wallT / 2);
    north.castShadow = true;
    north.receiveShadow = true;
    root.add(north);

    const west = new T.Mesh(new T.BoxGeometry(wallT, H, W), wallMat);
    west.position.set(-L / 2 - wallT / 2, H / 2, 0);
    west.castShadow = true;
    west.receiveShadow = true;
    root.add(west);

    const frontH = cutawayEnabled ? 0.35 : H;
    const south = new T.Mesh(new T.BoxGeometry(L + wallT * 2, frontH, wallT), wallMat);
    south.position.set(0, frontH / 2, W / 2 + wallT / 2);
    root.add(south);

    const eastH = cutawayEnabled ? H * 0.48 : H;
    const east = new T.Mesh(new T.BoxGeometry(wallT, eastH, W), wallMat);
    east.position.set(L / 2 + wallT / 2, eastH / 2, 0);
    root.add(east);

    // Translucent ceiling grid rails holding downlights
    const railX = new T.Mesh(new T.BoxGeometry(L, 0.04, 0.04), ceilFrameMat);
    railX.position.set(0, H, -W / 2 + 0.02);
    root.add(railX);
    const railZ = new T.Mesh(new T.BoxGeometry(0.04, 0.04, W), ceilFrameMat);
    railZ.position.set(-L / 2 + 0.02, H, 0);
    root.add(railZ);

    // Downlight Wafers + Beam Cones from exact computed light coordinates
    const workPlaneY = 0.75;
    const coneH = Math.max(0.7, H - workPlaneY);
    const halfRad = (Math.min(130, Math.max(25, beamAngleDeg)) * 0.5 * Math.PI) / 180;
    const baseRadius = Math.min(L * 0.45, coneH * Math.tan(halfRad));

    points.forEach((pt) => {
      const fx = -L / 2 + pt.xMm * scaleX;
      const fz = -W / 2 + pt.yMm * scaleZ;

      const disc = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.024, 16), waferMat);
      disc.position.set(fx, H, fz);
      root.add(disc);

      if (showBeamCones) {
        const cone = new T.Mesh(new T.ConeGeometry(baseRadius, coneH, 24, 1, true), coneMat);
        cone.position.set(fx, H - coneH / 2, fz);
        root.add(cone);

        const pool = new T.Mesh(new T.CircleGeometry(baseRadius * 0.92, 24), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(fx, 0.015, fz);
        root.add(pool);
      }
    });
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const span = Math.max(roomLengthMm, roomWidthMm, 2600) / 1000;
    const endTarget = new T.Vector3(0, (ceilingHeightMm / 1000) * 0.42, 0);
    const endPos =
      preset === "top"
        ? new T.Vector3(0, span * 1.9, 0.05)
        : new T.Vector3(span * 0.95, span * 0.88, span * 1.18);
    flyTo(endPos, endTarget, preset === "top" ? 26 : 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.5, maxDistance: 14 });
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
    void ceilingHeightMm;
    void beamAngleDeg;
    void points;
    void showBeamCones;
    void cutawayEnabled;
    void kelvinTone;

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
      { id: "top", label: "Top Grid", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "top")}
    swatches={[
      { id: "2700k", label: "2700K Warm", bg: "#f5b85c" },
      { id: "3000k", label: "3000K Neutral", bg: "#fde68a" },
      { id: "4000k", label: "4000K Daylight", bg: "#dbeafe" },
    ]}
    activeSwatch={kelvinTone}
    onSwatch={(id) => (kelvinTone = id as KelvinTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle dollhouse wall height cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D lighting fixture spacing and beam cones room model"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D beam simulation…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getConeHex()}`}></span>
          {points.length} Fixtures ({beamAngleDeg}° cone)
        </span>
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
