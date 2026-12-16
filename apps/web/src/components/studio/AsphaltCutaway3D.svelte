<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { mountStudioThree, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type RoadTone = "fresh_black" | "aged_charcoal" | "stone_curb";

  let {
    wearingThicknessMm = 64,
    binderThicknessMm = 0,
    gravelBaseThicknessMm = 150,
    includeGeotextile = true,
  }: {
    wearingThicknessMm?: number;
    binderThicknessMm?: number;
    gravelBaseThicknessMm?: number;
    includeGeotextile?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let roadTone = $state<RoadTone>("fresh_black");

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getAsphaltHex(): string {
    if (roadTone === "aged_charcoal") return "#3f444c";
    if (roadTone === "stone_curb") return "#2b2f36";
    return "#1f2228";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const L = 3.6;
    const W = 2.6;
    const soilH = 0.22;
    const geoH = includeGeotextile ? 0.014 : 0;
    const gravelH = gravelBaseThicknessMm > 0 ? Math.min(0.28, Math.max(0.06, gravelBaseThicknessMm / 700)) : 0;
    const binderH = binderThicknessMm > 0 ? Math.min(0.14, Math.max(0.04, binderThicknessMm / 600)) : 0;
    const wearH = Math.min(0.14, Math.max(0.045, wearingThicknessMm / 600));

    const soilMat = new T.MeshStandardMaterial({ color: "#685440", roughness: 0.96 });
    const geoMat = new T.MeshStandardMaterial({ color: "#111827", roughness: 0.9 });
    const gravelMat = new T.MeshStandardMaterial({ color: "#8c929c", roughness: 0.92 });
    const binderMat = new T.MeshStandardMaterial({ color: "#4b5563", roughness: 0.85 });
    const wearMat = new T.MeshStandardMaterial({ color: getAsphaltHex(), roughness: 0.72, metalness: 0.05 });
    const curbMat = new T.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.84 });

    // 1. Clay Subgrade Soil Base
    const soil = new T.Mesh(new T.BoxGeometry(L, soilH, W), soilMat);
    soil.position.set(0, soilH / 2, 0);
    soil.receiveShadow = true;
    root.add(soil);

    let y = soilH;

    // 2. Geotextile Separation Fabric
    if (includeGeotextile) {
      const gw = cutawayEnabled ? L * 0.9 : L;
      const geo = new T.Mesh(new T.BoxGeometry(gw, geoH, W), geoMat);
      geo.position.set(-L / 2 + gw / 2, y + geoH / 2, 0);
      root.add(geo);
      y += geoH;
    }

    // 3. Compacted Crushed Stone Sub-Base
    if (gravelH > 0) {
      const sw = cutawayEnabled ? L * 0.8 : L;
      const sub = new T.Mesh(new T.BoxGeometry(sw, gravelH, W), gravelMat);
      sub.position.set(-L / 2 + sw / 2, y + gravelH / 2, 0);
      sub.castShadow = true;
      sub.receiveShadow = true;
      root.add(sub);
      y += gravelH;
    }

    // 4. Optional Asphalt Binder Lift
    if (binderH > 0) {
      const bw = cutawayEnabled ? L * 0.7 : L;
      const bin = new T.Mesh(new T.BoxGeometry(bw, binderH, W), binderMat);
      bin.position.set(-L / 2 + bw / 2, y + binderH / 2, 0);
      bin.castShadow = true;
      bin.receiveShadow = true;
      root.add(bin);
      y += binderH;
    }

    // 5. Smooth Top Hot-Mix Wearing Surface + Precast Concrete Curb
    const ww = cutawayEnabled ? L * 0.6 : L;
    const wear = new T.Mesh(new T.BoxGeometry(ww, wearH, W), wearMat);
    wear.position.set(-L / 2 + ww / 2, y + wearH / 2, 0);
    wear.castShadow = true;
    wear.receiveShadow = true;
    root.add(wear);

    // Concrete edging curb along back edge
    const curb = new T.Mesh(new T.BoxGeometry(L, wearH + binderH + 0.08, 0.14), curbMat);
    curb.position.set(0, y + wearH / 2 + 0.02, -W / 2 - 0.07);
    curb.castShadow = true;
    root.add(curb);
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const endTarget = new T.Vector3(0, 0.22, 0);
    const endPos =
      preset === "top"
        ? new T.Vector3(0, 5.2, 0.04)
        : new T.Vector3(3.2, 2.35, 3.2);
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
    void wearingThicknessMm;
    void binderThicknessMm;
    void gravelBaseThicknessMm;
    void includeGeotextile;
    void cutawayEnabled;
    void roadTone;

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
      { id: "fresh_black", label: "Fresh Sealcoat", bg: "#1f2228" },
      { id: "aged_charcoal", label: "Matte Asphalt", bg: "#3f444c" },
      { id: "stone_curb", label: "Heavy Bitumen", bg: "#2b2f36" },
    ]}
    activeSwatch={roadTone}
    onSwatch={(id) => (roadTone = id as RoadTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle 5-layer roadway cutaway"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D asphalt driveway wearing lift, binder, gravel base, geotextile, and subgrade cutaway"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D pavement layers…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getAsphaltHex()}`}></span>
          Hot-Mix Lift
        </span>
        {#if gravelBaseThicknessMm > 0}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#8c929c]"></span>
            Stone Base
          </span>
        {/if}
        {#if includeGeotextile}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-white/20 bg-[#111827]"></span>
            Geotextile
          </span>
        {/if}
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
