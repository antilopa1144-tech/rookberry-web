<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { InsulationApplication, InsulationMethod } from "@kerfkit/core";
  import { mountStudioThree, seededRand, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type InsulTone = "fiberglass" | "mineral_wool" | "rigid_xps";

  let {
    application = "wall",
    method = "batts",
    areaLengthMm = 6000,
    areaWidthMm = 2600,
    cavitySpacingMm = 406,
    cavityDepthMm = 140,
    thicknessMm = 140,
    includeVaporBarrier = true,
    includeBaffles = false,
  }: {
    application?: InsulationApplication;
    method?: InsulationMethod;
    areaLengthMm?: number;
    areaWidthMm?: number;
    cavitySpacingMm?: number;
    cavityDepthMm?: number;
    thicknessMm?: number;
    includeVaporBarrier?: boolean;
    includeBaffles?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "section">("cutaway");
  let cutawayEnabled = $state(true);
  let insulTone = $state<InsulTone>("fiberglass");
  let lastMethodSynced = $state<InsulationMethod | null>(null);

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getToneHex(): string {
    if (insulTone === "mineral_wool") return "#8a7f5d";
    if (insulTone === "rigid_xps") return "#ec8fa6";
    return "#f49ac1";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const isHorizontal = application === "attic_floor" || application === "crawlspace";
    const spanW = Math.min(4.2, Math.max(2.2, areaLengthMm / 2000));
    const spanH = Math.min(2.8, Math.max(1.8, areaWidthMm / 1300));
    const studSpace = Math.min(0.68, Math.max(0.36, cavitySpacingMm / 1000));
    const depth = Math.min(0.28, Math.max(0.09, cavityDepthMm / 1000));
    const insulThick = Math.min(depth + 0.05, Math.max(0.06, thicknessMm / 1000));
    const studW = 0.044;

    const timberMat = new T.MeshStandardMaterial({ color: "#caa26b", roughness: 0.85, metalness: 0.02 });
    const osbMat = new T.MeshStandardMaterial({ color: "#b58d54", roughness: 0.88, metalness: 0.02 });
    const insulBase = new T.Color(getToneHex());
    const baffleMat = new T.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.45, metalness: 0.08, transparent: true, opacity: 0.82 });
    const polyMat = new T.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      side: T.DoubleSide,
    });
    const drywallMat = new T.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.82, metalness: 0.02 });

    const assembly = new T.Group();
    if (isHorizontal) {
      assembly.rotation.x = -Math.PI / 2;
      assembly.position.y = 0.35;
    }
    if (application === "cathedral_ceiling") {
      assembly.rotation.x = -0.52;
      assembly.position.y = 0.75;
    }

    const bayCount = Math.max(3, Math.floor(spanW / studSpace));
    const actualW = bayCount * studSpace + studW;
    const ox = -actualW / 2;

    // Back Sheathing / Roof Decking
    const sheath = new T.Mesh(new T.BoxGeometry(actualW, spanH, 0.018), osbMat);
    sheath.position.set(0, spanH / 2, -0.009);
    sheath.receiveShadow = true;
    assembly.add(sheath);

    // Top & Bottom Plates
    const botPlate = new T.Mesh(new T.BoxGeometry(actualW, 0.042, depth), timberMat);
    botPlate.position.set(0, 0.021, depth / 2);
    botPlate.castShadow = true;
    assembly.add(botPlate);

    const topPlate = new T.Mesh(new T.BoxGeometry(actualW, 0.042, depth), timberMat);
    topPlate.position.set(0, spanH - 0.021, depth / 2);
    topPlate.castShadow = true;
    assembly.add(topPlate);

    // Framing Studs / Joists / Rafters
    for (let i = 0; i <= bayCount; i++) {
      const sx = ox + studW / 2 + i * studSpace;
      const stud = new T.Mesh(new T.BoxGeometry(studW, spanH - 0.084, depth), timberMat);
      stud.position.set(sx, spanH / 2, depth / 2);
      stud.castShadow = true;
      stud.receiveShadow = true;
      assembly.add(stud);
    }

    // Ventilation Baffles (Attic / Cathedral)
    if (includeBaffles && (application === "attic_floor" || application === "cathedral_ceiling")) {
      for (let i = 0; i < bayCount; i++) {
        if (cutawayEnabled && i === bayCount - 1) continue;
        const bx = ox + studW + studSpace / 2 + i * studSpace;
        const chute = new T.Mesh(new T.BoxGeometry(studSpace - studW - 0.01, spanH * 0.65, 0.016), baffleMat);
        chute.position.set(bx, spanH * 0.35, 0.02);
        assembly.add(chute);
      }
    }

    // Insulation Fill inside bays (cutaway leaves rightmost bay partially open!)
    for (let i = 0; i < bayCount; i++) {
      const fillH = cutawayEnabled && i === bayCount - 1 ? spanH * 0.48 : spanH - 0.09;
      const bx = ox + studW + (studSpace - studW) / 2 + i * studSpace;
      const shade = 0.94 + seededRand(i + 1) * 0.1;
      const bayMat = new T.MeshStandardMaterial({
        color: insulBase.clone().multiplyScalar(shade),
        roughness: insulTone === "rigid_xps" ? 0.58 : 0.95,
        metalness: 0.02,
      });
      const bayMesh = new T.Mesh(
        new T.BoxGeometry(studSpace - studW - 0.008, fillH, Math.min(insulThick, depth)),
        bayMat,
      );
      bayMesh.position.set(bx, 0.044 + fillH / 2, Math.min(insulThick, depth) / 2 + 0.008);
      bayMesh.castShadow = true;
      bayMesh.receiveShadow = true;
      assembly.add(bayMesh);
    }

    // Poly Vapor Barrier Membrane (cut back 65% width when cutaway active)
    if (includeVaporBarrier) {
      const polyW = cutawayEnabled ? actualW * 0.68 : actualW;
      const poly = new T.Mesh(new T.PlaneGeometry(polyW, spanH), polyMat);
      poly.position.set(ox + polyW / 2, spanH / 2, depth + 0.006);
      assembly.add(poly);
    }

    // Interior Drywall Sheet Layer (cut back 42% width when cutaway active)
    const dryW = cutawayEnabled ? actualW * 0.42 : actualW;
    const drywall = new T.Mesh(new T.BoxGeometry(dryW, spanH, 0.014), drywallMat);
    drywall.position.set(ox + dryW / 2, spanH / 2, depth + 0.018);
    drywall.castShadow = true;
    drywall.receiveShadow = true;
    assembly.add(drywall);

    root.add(assembly);
  }

  function flyToPreset(preset: "cutaway" | "section", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const isHoriz = application === "attic_floor" || application === "crawlspace";
    const endTarget = isHoriz ? new T.Vector3(0, 0.35, -0.9) : new T.Vector3(0, 1.05, 0);
    const endPos =
      preset === "section"
        ? isHoriz
          ? new T.Vector3(0, 3.6, 0.4)
          : new T.Vector3(0, 1.05, 4.4)
        : isHoriz
          ? new T.Vector3(3.0, 2.75, 2.1)
          : new T.Vector3(2.8, 1.65, 3.6);
    flyTo(endPos, endTarget, 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.4, maxDistance: 11 });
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
    if (lastMethodSynced !== method) {
      lastMethodSynced = method;
      insulTone = method === "rigid_foam" ? "rigid_xps" : method === "blown_cellulose" ? "mineral_wool" : "fiberglass";
    }
  });

  $effect(() => {
    void application;
    void method;
    void areaLengthMm;
    void areaWidthMm;
    void cavitySpacingMm;
    void cavityDepthMm;
    void thicknessMm;
    void includeVaporBarrier;
    void includeBaffles;
    void cutawayEnabled;
    void insulTone;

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
      { id: "section", label: "Section", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "section")}
    swatches={[
      { id: "fiberglass", label: "Fiberglass Batt", bg: "#f49ac1" },
      { id: "mineral_wool", label: "Mineral Wool / Cellulose", bg: "#8a7f5d" },
      { id: "rigid_xps", label: "Rigid XPS / PIR Foam", bg: "#ec8fa6" },
    ]}
    activeSwatch={insulTone}
    onSwatch={(id) => (insulTone = id as InsulTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle vapor retarder & drywall layer cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D insulation cavity, vapor barrier, and drywall cutaway"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D thermal assembly…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getToneHex()}`}></span>
          Insulation Fill
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#caa26b]"></span>
          Framing
        </span>
        {#if includeVaporBarrier}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-black/20 bg-[#cbd5e1]"></span>
            Vapor Membrane
          </span>
        {/if}
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
