<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { TrimProfileType } from "@kerfkit/core";
  import { mountStudioThree, type StudioThreeHandle } from "../../lib/three-studio";
  import CutawayHudBar from "./CutawayHudBar.svelte";

  type TrimTone = "crisp_white" | "natural_oak" | "charcoal";

  let {
    profileType = "baseboard",
    includeDoorCasing = true,
    includeShoeMolding = false,
  }: {
    profileType?: TrimProfileType;
    includeDoorCasing?: boolean;
    includeShoeMolding?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "corner">("cutaway");
  let cutawayEnabled = $state(true);
  let trimTone = $state<TrimTone>("crisp_white");

  let handle: StudioThreeHandle | null = null;
  let disposed = false;

  function getTrimHex(): string {
    if (trimTone === "natural_oak") return "#c79b63";
    if (trimTone === "charcoal") return "#333840";
    return "#f8fafc";
  }

  function buildDiorama() {
    if (!handle) return;
    const { T, root, clearRoot } = handle;
    clearRoot();

    const L = 2.4;
    const W = 2.2;
    const H = profileType === "crown" ? 2.45 : 1.85;
    const wallT = 0.11;

    const floorMat = new T.MeshStandardMaterial({ color: "#b68e5c", roughness: 0.72, metalness: 0.02 });
    const wallMat = new T.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.88, metalness: 0.01 });
    const trimMat = new T.MeshStandardMaterial({ color: getTrimHex(), roughness: 0.36, metalness: 0.04 });
    const doorMat = new T.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.6, metalness: 0.04 });
    const studMat = new T.MeshStandardMaterial({ color: "#cfa56d", roughness: 0.86, metalness: 0.02 });

    // Wood floor plank base
    const floor = new T.Mesh(new T.BoxGeometry(L, 0.07, W), floorMat);
    floor.position.set(0, -0.035, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // Back wall (-Z) & Left wall (-X) meeting at inside corner (-L/2, -W/2)
    const backWall = new T.Mesh(new T.BoxGeometry(L, H, wallT), wallMat);
    backWall.position.set(0, H / 2, -W / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    const leftWall = new T.Mesh(new T.BoxGeometry(wallT, H, W - wallT), wallMat);
    leftWall.position.set(-L / 2 + wallT / 2, H / 2, wallT / 2);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    root.add(leftWall);

    // Stud framing reveal on right end of back wall when cutaway ON
    if (cutawayEnabled) {
      const stud = new T.Mesh(new T.BoxGeometry(0.045, H - 0.02, wallT + 0.01), studMat);
      stud.position.set(L / 2 - 0.02, H / 2, -W / 2 + wallT / 2);
      root.add(stud);
    }

    // Door opening on back wall (x = 0.25)
    const doorW = 0.78;
    const doorH = Math.min(H - 0.28, 1.75);
    const doorCx = 0.28;
    const doorPanel = new T.Mesh(new T.BoxGeometry(doorW, doorH, 0.035), doorMat);
    doorPanel.position.set(doorCx, doorH / 2, -W / 2 + wallT + 0.01);
    root.add(doorPanel);

    // Door Casing Architrave
    if (includeDoorCasing && profileType !== "crown") {
      const cw = 0.068;
      const cd = 0.024;
      const legL = new T.Mesh(new T.BoxGeometry(cw, doorH, cd), trimMat);
      legL.position.set(doorCx - doorW / 2 - cw / 2, doorH / 2, -W / 2 + wallT + cd / 2);
      legL.castShadow = true;
      root.add(legL);

      const legR = new T.Mesh(new T.BoxGeometry(cw, doorH, cd), trimMat);
      legR.position.set(doorCx + doorW / 2 + cw / 2, doorH / 2, -W / 2 + wallT + cd / 2);
      legR.castShadow = true;
      root.add(legR);

      const head = new T.Mesh(new T.BoxGeometry(doorW + cw * 2, cw, cd), trimMat);
      head.position.set(doorCx, doorH + cw / 2, -W / 2 + wallT + cd / 2);
      head.castShadow = true;
      root.add(head);
    }

    // Baseboard or Quarter-Round along floor perimeter
    if (profileType !== "crown") {
      const bh = profileType === "quarter-round" ? 0.032 : 0.13;
      const bd = 0.022;
      const doorLeftEdge = doorCx - doorW / 2 - (includeDoorCasing ? 0.068 : 0);
      const doorRightEdge = doorCx + doorW / 2 + (includeDoorCasing ? 0.068 : 0);

      // Left wall baseboard (stops slightly short in cutaway to show end profile!)
      const leftLen = cutawayEnabled ? W - wallT - 0.18 : W - wallT;
      const baseLeft = new T.Mesh(new T.BoxGeometry(bd, bh, leftLen), trimMat);
      baseLeft.position.set(-L / 2 + wallT + bd / 2, bh / 2, wallT + leftLen / 2);
      baseLeft.castShadow = true;
      root.add(baseLeft);

      // Back wall left-of-door segment
      const backLeftSpan = doorLeftEdge - (-L / 2 + wallT);
      if (backLeftSpan > 0.1) {
        const baseBackL = new T.Mesh(new T.BoxGeometry(backLeftSpan, bh, bd), trimMat);
        baseBackL.position.set(-L / 2 + wallT + backLeftSpan / 2, bh / 2, -W / 2 + wallT + bd / 2);
        baseBackL.castShadow = true;
        root.add(baseBackL);
      }

      // Back wall right-of-door segment
      const backRightEnd = cutawayEnabled ? L / 2 - 0.24 : L / 2;
      const backRightSpan = backRightEnd - doorRightEdge;
      if (backRightSpan > 0.1) {
        const baseBackR = new T.Mesh(new T.BoxGeometry(backRightSpan, bh, bd), trimMat);
        baseBackR.position.set(doorRightEdge + backRightSpan / 2, bh / 2, -W / 2 + wallT + bd / 2);
        baseBackR.castShadow = true;
        root.add(baseBackR);
      }

      // Optional Quarter-Round Shoe Molding in front of baseboard
      if (includeShoeMolding && profileType === "baseboard") {
        const shoeLeft = new T.Mesh(new T.BoxGeometry(0.018, 0.022, leftLen), trimMat);
        shoeLeft.position.set(-L / 2 + wallT + bd + 0.009, 0.011, wallT + leftLen / 2);
        root.add(shoeLeft);

        if (backLeftSpan > 0.1) {
          const shoeBackL = new T.Mesh(new T.BoxGeometry(backLeftSpan, 0.022, 0.018), trimMat);
          shoeBackL.position.set(-L / 2 + wallT + backLeftSpan / 2, 0.011, -W / 2 + wallT + bd + 0.009);
          root.add(shoeBackL);
        }
      }
    }

    // Crown Molding along top inside corner (profileType === "crown")
    if (profileType === "crown") {
      const ch = 0.12;
      const cd = 0.085;
      const backCrownW = cutawayEnabled ? L - wallT - 0.22 : L - wallT;
      const backCrown = new T.Mesh(new T.BoxGeometry(backCrownW, ch, cd), trimMat);
      backCrown.position.set(-L / 2 + wallT + backCrownW / 2, H - ch / 2, -W / 2 + wallT + cd / 2);
      backCrown.castShadow = true;
      root.add(backCrown);

      const leftCrownL = cutawayEnabled ? W - wallT - 0.18 : W - wallT;
      const leftCrown = new T.Mesh(new T.BoxGeometry(cd, ch, leftCrownL), trimMat);
      leftCrown.position.set(-L / 2 + wallT + cd / 2, H - ch / 2, wallT + leftCrownL / 2);
      leftCrown.castShadow = true;
      root.add(leftCrown);
    }
  }

  function flyToPreset(preset: "cutaway" | "corner", instant = false) {
    if (!handle) return;
    const { T, flyTo } = handle;
    cameraPreset = preset;
    const midY = profileType === "crown" ? 1.5 : 0.72;
    const endTarget = new T.Vector3(-0.2, midY, -0.15);
    const endPos =
      preset === "corner"
        ? new T.Vector3(1.1, midY + 0.15, 1.35)
        : new T.Vector3(2.2, midY + 0.85, 2.35);
    flyTo(endPos, endTarget, 32, instant);
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      handle = await mountStudioThree(containerEl, { minDistance: 1.1, maxDistance: 9 });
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
    void profileType;
    void includeDoorCasing;
    void includeShoeMolding;
    void cutawayEnabled;
    void trimTone;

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
      { id: "corner", label: "Corner", icon: "eye" },
    ]}
    activePreset={cameraPreset}
    onPreset={(id) => flyToPreset(id as "cutaway" | "corner")}
    swatches={[
      { id: "crisp_white", label: "Crisp White", bg: "#f8fafc" },
      { id: "natural_oak", label: "Natural Oak", bg: "#c79b63" },
      { id: "charcoal", label: "Charcoal Trim", bg: "#333840" },
    ]}
    activeSwatch={trimTone}
    onSwatch={(id) => (trimTone = id as TrimTone)}
    {cutawayEnabled}
    onToggleCutaway={() => (cutawayEnabled = !cutawayEnabled)}
    cutawayTitle="Toggle profile end-cut & stud reveal"
    onReset={() => flyToPreset("cutaway")}
  />

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div bind:this={containerEl} class="h-full w-full select-none cursor-grab active:cursor-grabbing" aria-label="Interactive 3D room corner trim, baseboard, shoe molding, and crown cutaway"></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">Building 3D corner trim cutaway…</span>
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
          <span class="h-2.5 w-2.5 rounded-xs border border-black/15" style={`background:${getTrimHex()}`}></span>
          {profileType === "crown" ? "Crown / Coving" : profileType === "quarter-round" ? "Shoe Molding" : "Baseboard & Casing"}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#b68e5c]"></span>
          Floor
        </span>
      </div>
      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
