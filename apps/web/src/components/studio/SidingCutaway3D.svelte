<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { SidingMaterialType } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type CladdingTone = "arctic" | "slate" | "cedar";

  let {
    materialType = "vinyl-lap",
    wallLengthMm = 9000,
    wallHeightMm = 2800,
    gableHeightMm = 1800,
    gableCount = 2,
    windowCount = 4,
    doorCount = 1,
    includeFurringStrips = false,
    includeRigidFoam = false,
    includeFlashingTape = true,
  }: {
    materialType?: SidingMaterialType;
    wallLengthMm?: number;
    wallHeightMm?: number;
    gableHeightMm?: number;
    gableCount?: number;
    windowCount?: number;
    doorCount?: number;
    includeFurringStrips?: boolean;
    includeRigidFoam?: boolean;
    includeFlashingTape?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "facade">("cutaway");
  let cutawayEnabled = $state(true);
  let claddingTone = $state<CladdingTone>("arctic");
  let lastMatSynced = $state<SidingMaterialType | null>(null);

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let envRenderTarget: import("three").WebGLRenderTarget | null = null;

  let animFrameId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let themeObserver: MutationObserver | null = null;
  let disposed = false;

  let camAnimActive = false;
  let camStartPos: import("three").Vector3 | null = null;
  let camTargetPos: import("three").Vector3 | null = null;
  let targetStart: import("three").Vector3 | null = null;
  let targetEnd: import("three").Vector3 | null = null;
  let camAnimT = 0;

  function seededRand(seed: number): number {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function isDarkTheme(): boolean {
    if (typeof document === "undefined") return false;
    return (
      document.documentElement.classList.contains("dark") ||
      document.documentElement.getAttribute("data-theme") === "dark"
    );
  }

  function updateSceneBg() {
    if (!threeMod || !scene) return;
    scene.background = new threeMod.Color(isDarkTheme() ? "#181614" : "#f4f5f7");
  }

  function clearGroup(grp: import("three").Group) {
    if (!threeMod) return;
    const T = threeMod;
    grp.traverse((obj) => {
      if (obj instanceof T.Mesh || obj instanceof T.InstancedMesh || obj instanceof T.LineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    while (grp.children.length > 0) grp.remove(grp.children[0]!);
  }

  function getCladdingHex(): string {
    if (claddingTone === "slate") return "#52606d";
    if (claddingTone === "cedar") return "#b87344";
    return "#e4e7ec";
  }

  function getMetrics() {
    const W = Math.min(6.4, Math.max(3.6, wallLengthMm / 1600));
    const H = Math.min(3.4, Math.max(2.1, wallHeightMm / 1000));
    const gH = gableCount > 0 && gableHeightMm > 0 ? Math.min(2.1, Math.max(0.7, gableHeightMm / 1000)) : 0;
    return { W, H, gH, totalH: H + gH };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const T = threeMod;
    clearGroup(dioramaRoot);

    const { W, H, gH } = getMetrics();
    const studDepth = 0.14;
    const osbThick = 0.016;
    const foamThick = includeRigidFoam ? 0.028 : 0;
    const wrapThick = 0.005;
    const battenThick = includeFurringStrips ? 0.024 : 0;

    const studMat = new T.MeshStandardMaterial({ color: "#cba773", roughness: 0.85, metalness: 0.02 });
    const osbMat = new T.MeshStandardMaterial({ color: "#ba935a", roughness: 0.9, metalness: 0.02 });
    const foamMat = new T.MeshStandardMaterial({ color: "#e58aa8", roughness: 0.65, metalness: 0.04 });
    const wrapMat = new T.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.72, metalness: 0.02 });
    const tapeMat = new T.MeshStandardMaterial({ color: "#22262b", roughness: 0.45, metalness: 0.12 });
    const battenMat = new T.MeshStandardMaterial({ color: "#7f7958", roughness: 0.86, metalness: 0.02 });
    const claddingBase = new T.Color(getCladdingHex());
    const trimMat = new T.MeshStandardMaterial({
      color: claddingTone === "slate" ? "#dde1e6" : "#f8fafc",
      roughness: 0.55,
      metalness: 0.08,
    });
    const glassMat = new T.MeshStandardMaterial({
      color: "#6b8ba4",
      roughness: 0.15,
      metalness: 0.35,
      transparent: true,
      opacity: 0.78,
    });
    const slabMat = new T.MeshStandardMaterial({ color: "#9da3ab", roughness: 0.9, metalness: 0.04 });

    // Concrete foundation plinth base
    const slab = new T.Mesh(new T.BoxGeometry(W + 0.55, 0.24, 0.95), slabMat);
    slab.position.set(0, -0.12, 0.05);
    slab.receiveShadow = true;
    dioramaRoot.add(slab);

    // 1. Structural Framing Studs & Plates (exposed on right end or when cutaway active)
    const plateBot = new T.Mesh(new T.BoxGeometry(W, 0.04, studDepth), studMat);
    plateBot.position.set(0, 0.02, -studDepth / 2);
    plateBot.castShadow = true;
    dioramaRoot.add(plateBot);

    const plateTop = new T.Mesh(new T.BoxGeometry(W, 0.08, studDepth), studMat);
    plateTop.position.set(0, H - 0.04, -studDepth / 2);
    plateTop.castShadow = true;
    dioramaRoot.add(plateTop);

    const studStep = 0.42;
    const studCount = Math.max(4, Math.floor(W / studStep) + 1);
    for (let i = 0; i < studCount; i++) {
      const sx = -W / 2 + 0.025 + (i * (W - 0.05)) / (studCount - 1);
      const stud = new T.Mesh(new T.BoxGeometry(0.042, H - 0.12, studDepth), studMat);
      stud.position.set(sx, H / 2 - 0.02, -studDepth / 2);
      stud.castShadow = true;
      dioramaRoot.add(stud);
    }

    // Return corner wall on left (-X) for realistic 3D depth
    const returnWall = new T.Mesh(new T.BoxGeometry(0.16, H, 0.72), studMat);
    returnWall.position.set(-W / 2 + 0.08, H / 2, -0.36);
    returnWall.castShadow = true;
    returnWall.receiveShadow = true;
    dioramaRoot.add(returnWall);

    // Layer z coordinates (working outward toward +Z)
    let curZ = 0;

    // Step-back right cut boundaries (percentage of wall width shown from left -W/2)
    const addCutLayer = (
      fracShown: number,
      thickness: number,
      mat: import("three").Material,
      includePeak: boolean,
    ) => {
      const layerW = cutawayEnabled ? W * fracShown : W;
      const cx = -W / 2 + layerW / 2;
      const rect = new T.Mesh(new T.BoxGeometry(layerW, H, thickness), mat);
      rect.position.set(cx, H / 2, curZ + thickness / 2);
      rect.castShadow = true;
      rect.receiveShadow = true;
      dioramaRoot!.add(rect);

      if (includePeak && gH > 0) {
        const shape = new T.Shape();
        shape.moveTo(-W / 2, 0);
        shape.lineTo(W / 2, 0);
        shape.lineTo(0, gH);
        shape.closePath();
        const peakGeo = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
        // Clip horizontally visually via scaled gable proportion when cutaway
        const peakMesh = new T.Mesh(peakGeo, mat);
        if (cutawayEnabled && fracShown < 0.99) {
          peakMesh.scale.x = fracShown;
          peakMesh.position.set(-W / 2 + (W * fracShown) / 2, H, curZ);
        } else {
          peakMesh.position.set(0, H, curZ);
        }
        peakMesh.castShadow = true;
        peakMesh.receiveShadow = true;
        dioramaRoot!.add(peakMesh);
      }

      curZ += thickness;
    };

    // 2. OSB Sheathing (92% width shown when cutaway ON)
    addCutLayer(0.92, osbThick, osbMat, true);

    // 3. Optional Rigid Foam Sheathing (84% width shown when cutaway ON)
    if (includeRigidFoam) {
      addCutLayer(0.84, foamThick, foamMat, true);
    }

    // 4. Housewrap Weather Barrier (76% width shown when cutaway ON)
    const wrapStartZ = curZ;
    addCutLayer(0.76, wrapThick, wrapMat, true);

    // 5. Optional Ventilated Rainscreen Furring Strips (battens extend to 74% width)
    const battenFrontZ = curZ;
    if (includeFurringStrips) {
      const bMaxX = cutawayEnabled ? -W / 2 + W * 0.74 : W / 2 - 0.05;
      for (let bx = -W / 2 + 0.06; bx <= bMaxX; bx += 0.4) {
        const batten = new T.Mesh(new T.BoxGeometry(0.045, H - 0.02, battenThick), battenMat);
        batten.position.set(bx, H / 2, curZ + battenThick / 2);
        batten.castShadow = true;
        batten.receiveShadow = true;
        dioramaRoot.add(batten);
      }
      curZ += battenThick;
    }

    // Window & Door Cutout Coordinates
    const showDoor = doorCount > 0;
    const showWin = windowCount > 0;
    const doorW = 0.86;
    const doorH = Math.min(H * 0.82, 2.05);
    const doorCx = -W * 0.24;
    const winW = 0.95;
    const winH = Math.min(H * 0.44, 1.18);
    const winCx = W * 0.04;
    const winCy = H * 0.56;

    // 6. Cladding Courses via InstancedMesh (64% width shown when cutaway ON)
    const cladEndX = cutawayEnabled ? -W / 2 + W * 0.64 : W / 2;
    const courseH = 0.165;
    const plankThick = materialType === "timber-cladding" ? 0.022 : 0.016;
    const courseCount = Math.floor(H / courseH);

    interface SegmentBox {
      x0: number;
      x1: number;
      y: number;
      h: number;
      seed: number;
    }
    const segs: SegmentBox[] = [];

    for (let r = 0; r < courseCount; r++) {
      const yBot = r * courseH;
      const yMid = yBot + courseH / 2;
      const blockedRanges: [number, number][] = [];

      if (showDoor && yBot < doorH) {
        blockedRanges.push([doorCx - doorW / 2, doorCx + doorW / 2]);
      }
      if (showWin && yBot + courseH > winCy - winH / 2 && yBot < winCy + winH / 2) {
        blockedRanges.push([winCx - winW / 2, winCx + winW / 2]);
      }

      blockedRanges.sort((a, b) => a[0] - b[0]);
      let cursor = -W / 2 + 0.03;
      for (const [b0, b1] of blockedRanges) {
        const right = Math.min(b0, cladEndX);
        if (right - cursor > 0.04) {
          segs.push({ x0: cursor, x1: right, y: yMid, h: courseH - 0.005, seed: r * 17 + cursor * 10 });
        }
        cursor = Math.max(cursor, b1);
      }
      if (cladEndX - cursor > 0.04) {
        segs.push({ x0: cursor, x1: cladEndX, y: yMid, h: courseH - 0.005, seed: r * 23 + cursor * 10 });
      }
    }

    // Add Gable Cladding Courses
    if (gH > 0) {
      const gableCourses = Math.floor(gH / courseH);
      for (let g = 0; g < gableCourses; g++) {
        const gy = H + g * courseH + courseH / 2;
        const fracY = Math.min(0.95, ((g + 0.5) * courseH) / gH);
        const halfSpan = (W / 2) * (1 - fracY);
        const gx0 = -halfSpan + 0.03;
        const gx1 = Math.min(halfSpan - 0.03, cladEndX);
        if (gx1 - gx0 > 0.08) {
          segs.push({ x0: gx0, x1: gx1, y: gy, h: courseH - 0.005, seed: 500 + g * 19 });
        }
      }
    }

    if (segs.length > 0) {
      const unitGeo = new T.BoxGeometry(1, 1, plankThick);
      const cladMat = new T.MeshStandardMaterial({
        color: 0xffffff,
        roughness: materialType === "vinyl-lap" ? 0.52 : 0.78,
        metalness: 0.04,
      });
      const inst = new T.InstancedMesh(unitGeo, cladMat, segs.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      const dummy = new T.Object3D();
      const col = new T.Color();

      segs.forEach((s, idx) => {
        const sw = s.x1 - s.x0;
        dummy.position.set((s.x0 + s.x1) / 2, s.y, curZ + plankThick / 2);
        dummy.rotation.set(materialType === "timber-cladding" ? 0 : -0.055, 0, 0);
        dummy.scale.set(sw, s.h, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);

        const shade = 0.94 + seededRand(s.seed) * 0.1;
        col.copy(claddingBase).multiplyScalar(shade);
        inst.setColorAt(idx, col);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      dioramaRoot.add(inst);
    }

    // Bottom Starter Strip + Left Corner Post Trim
    const starter = new T.Mesh(
      new T.BoxGeometry(cladEndX - (-W / 2 + 0.02), 0.022, plankThick + 0.014),
      tapeMat,
    );
    starter.position.set((-W / 2 + 0.02 + cladEndX) / 2, 0.012, curZ + plankThick / 2);
    dioramaRoot.add(starter);

    const cornerPost = new T.Mesh(new T.BoxGeometry(0.085, H, plankThick + 0.032), trimMat);
    cornerPost.position.set(-W / 2 + 0.035, H / 2, curZ + plankThick / 2 + 0.008);
    cornerPost.castShadow = true;
    dioramaRoot.add(cornerPost);

    // 7. Recessed Window & Door Assemblies + Optional Butyl Flashing Tape
    const addOpening = (cx: number, cy: number, ow: number, oh: number, isDoor: boolean) => {
      const zFace = curZ + plankThick;
      // Glass / door panel
      const panelMat = isDoor
        ? new T.MeshStandardMaterial({ color: "#364152", roughness: 0.55, metalness: 0.15 })
        : glassMat;
      const pane = new T.Mesh(new T.BoxGeometry(ow - 0.07, oh - 0.07, 0.03), panelMat);
      pane.position.set(cx, cy, wrapStartZ + 0.01);
      dioramaRoot!.add(pane);

      // J-channel / Casing frame
      const frameD = zFace - wrapStartZ + 0.02;
      const fThick = 0.048;
      const top = new T.Mesh(new T.BoxGeometry(ow + fThick * 2, fThick, frameD), trimMat);
      top.position.set(cx, cy + oh / 2 + fThick / 2, wrapStartZ + frameD / 2);
      dioramaRoot!.add(top);

      if (!isDoor) {
        const bot = new T.Mesh(new T.BoxGeometry(ow + fThick * 2, fThick, frameD), trimMat);
        bot.position.set(cx, cy - oh / 2 - fThick / 2, wrapStartZ + frameD / 2);
        dioramaRoot!.add(bot);
      }

      [-ow / 2 - fThick / 2, ow / 2 + fThick / 2].forEach((sx) => {
        const jamb = new T.Mesh(new T.BoxGeometry(fThick, oh, frameD), trimMat);
        jamb.position.set(cx + sx, cy, wrapStartZ + frameD / 2);
        dioramaRoot!.add(jamb);
      });

      // Butyl Flashing Tape halo behind J-channel (visible on wrap/batten plane)
      if (includeFlashingTape) {
        const tBand = 0.065;
        const headTape = new T.Mesh(new T.BoxGeometry(ow + tBand * 2.4, tBand, 0.008), tapeMat);
        headTape.position.set(cx, cy + oh / 2 + tBand / 2 + 0.015, battenFrontZ - 0.002);
        dioramaRoot!.add(headTape);
      }
    };

    if (showDoor && -W / 2 < cladEndX - 0.3) {
      addOpening(doorCx, doorH / 2, doorW, doorH, true);
    }
    if (showWin && winCx + winW / 2 < cladEndX + 0.25) {
      addOpening(winCx, winCy, winW, winH, false);
    }
  }

  function flyToPreset(preset: "cutaway" | "facade", instant = false) {
    if (!threeMod || !camera || !controls) return;
    const T = threeMod;
    cameraPreset = preset;
    instant = instant || prefersReducedMotion();
    const { W, totalH } = getMetrics();
    const span = Math.max(W, totalH * 1.25);

    const endTarget = new T.Vector3(0, totalH * 0.44, 0);
    const endPos =
      preset === "facade"
        ? new T.Vector3(0, totalH * 0.46, span * 1.48)
        : new T.Vector3(span * 0.86, totalH * 0.72 + 0.45, span * 1.22);

    if (instant) {
      camera.position.copy(endPos);
      controls.target.copy(endTarget);
      controls.update();
      renderer?.render(scene!, camera);
      camAnimActive = false;
      return;
    }

    camStartPos = camera.position.clone();
    camTargetPos = endPos;
    targetStart = controls.target.clone();
    targetEnd = endTarget;
    camAnimT = 0;
    camAnimActive = true;
  }

  function resetView() {
    flyToPreset("cutaway");
  }

  onMount(async () => {
    if (!containerEl) return;
    try {
      const T = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed || !containerEl) return;

      threeMod = T;
      scene = new T.Scene();
      updateSceneBg();

      const w = Math.max(containerEl.clientWidth, 300);
      const h = Math.max(containerEl.clientHeight, 260);
      camera = new T.PerspectiveCamera(32, w / h, 0.05, 60);

      renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      containerEl.appendChild(renderer.domElement);

      const pmrem = new T.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      scene.environmentIntensity = 0.52;
      roomEnv.dispose();
      pmrem.dispose();

      scene.add(new T.HemisphereLight(0xf8fafc, 0x78716c, 0.85));
      const sun = new T.DirectionalLight(0xfffbeb, 1.85);
      sun.position.set(5.0, 6.8, 5.4);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 0.5;
      sun.shadow.camera.far = 26;
      const d = 5.2;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      scene.add(sun);

      const fill = new T.DirectionalLight(0xdbeafe, 0.5);
      fill.position.set(-4.5, 3.2, -3.5);
      scene.add(fill);

      dioramaRoot = new T.Group();
      scene.add(dioramaRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.4;
      controls.maxDistance = 14;
      controls.maxPolarAngle = Math.PI * 0.54;

      buildDiorama();
      flyToPreset("cutaway", true);
      loading = false;

      resizeObserver = new ResizeObserver(() => {
        if (!containerEl || !renderer || !camera || !scene) return;
        const rw = Math.max(containerEl.clientWidth, 1);
        const rh = Math.max(containerEl.clientHeight, 1);
        camera.aspect = rw / rh;
        camera.updateProjectionMatrix();
        renderer.setSize(rw, rh);
        renderer.render(scene, camera);
      });
      resizeObserver.observe(containerEl);

      themeObserver = new MutationObserver(() => updateSceneBg());
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });

      let prevTime = performance.now();
      const tick = (now: number) => {
        if (disposed) return;
        animFrameId = requestAnimationFrame(tick);
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;

        if (camAnimActive && camera && controls && camStartPos && camTargetPos && targetStart && targetEnd) {
          camAnimT = Math.min(1, camAnimT + dt * 2.8);
          const ease = 1 - Math.pow(1 - camAnimT, 3);
          camera.position.lerpVectors(camStartPos, camTargetPos, ease);
          controls.target.lerpVectors(targetStart, targetEnd, ease);
          if (camAnimT >= 1) camAnimActive = false;
        }
        controls?.update();
        renderer?.render(scene!, camera!);
      };
      animFrameId = requestAnimationFrame(tick);
    } catch (err) {
      loading = false;
      webglError = err instanceof Error ? err.message : "Could not initialize WebGL.";
    }
  });

  $effect(() => {
    if (lastMatSynced !== materialType) {
      lastMatSynced = materialType;
      claddingTone =
        materialType === "fiber-cement"
          ? "slate"
          : materialType === "wood-clapboard" || materialType === "timber-cladding"
            ? "cedar"
            : "arctic";
    }
  });

  $effect(() => {
    void materialType;
    void wallLengthMm;
    void wallHeightMm;
    void gableHeightMm;
    void gableCount;
    void windowCount;
    void doorCount;
    void includeFurringStrips;
    void includeRigidFoam;
    void includeFlashingTape;
    void cutawayEnabled;
    void claddingTone;

    if (threeMod && dioramaRoot && !disposed) {
      buildDiorama();
      flyToPreset(cameraPreset, true);
    }
  });

  onDestroy(() => {
    disposed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    if (dioramaRoot) clearGroup(dioramaRoot);
    envRenderTarget?.dispose();
    controls?.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.domElement.remove();
      renderer = null;
    }
    scene = null;
    camera = null;
  });
</script>

<div class="overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[#f4f5f7] dark:bg-[#181614]">
  <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs">
    <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-semibold">
      <button
        type="button"
        aria-pressed={cameraPreset === "cutaway"}
        style="min-height:28px"
        onclick={() => flyToPreset("cutaway")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'cutaway'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Box class="h-3.5 w-3.5" />
        Iso 3D
      </button>
      <button
        type="button"
        aria-pressed={cameraPreset === "facade"}
        style="min-height:28px"
        onclick={() => flyToPreset("facade")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'facade'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Eye class="h-3.5 w-3.5" />
        Facade
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "arctic", label: "Arctic White Lap", bg: "#e4e7ec" },
          { id: "slate", label: "Slate Fiber Cement", bg: "#52606d" },
          { id: "cedar", label: "Warm Cedar Cladding", bg: "#b87344" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {claddingTone === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Cladding color: ${sw.label}`}
            onclick={() => (claddingTone = sw.id as CladdingTone)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle exterior wall layer cutaway"
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {cutawayEnabled
          ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Layers class="h-3.5 w-3.5" />
        Cutaway: {cutawayEnabled ? "On" : "Off"}
      </button>

      <button
        type="button"
        style="min-height:28px;height:28px;width:28px"
        onclick={resetView}
        title="Reset camera angle"
        aria-label="Reset 3D camera"
        class="inline-flex items-center justify-center rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-brass)] hover:text-[var(--text-primary)]"
      >
        <RotateCcw class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>

  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div
      bind:this={containerEl}
      class="h-full w-full select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D exterior siding, rainscreen, foam, housewrap, and OSB cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D facade cutaway…
        </span>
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
          <span class="h-2.5 w-2.5 rounded-xs border border-black/15" style={`background:${getCladdingHex()}`}></span>
          Cladding
        </span>
        {#if includeFurringStrips}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#7f7958]"></span>
            Battens
          </span>
        {/if}
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs border border-black/15 bg-[#f1f5f9]"></span>
          Housewrap
        </span>
        {#if includeRigidFoam}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#e58aa8]"></span>
            Rigid Foam
          </span>
        {/if}
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#ba935a]"></span>
          OSB
        </span>
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
