<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { FenceStyle } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type FenceTone = "cedar" | "pine" | "charcoal";

  let {
    style = "privacy",
    fenceHeightMm = 1800,
    postSpacingMm = 2400,
    picketWidthMm = 140,
    picketGapMm = 3,
    railsPerBay = 3,
    gateCount = 1,
    gateWidthMm = 1050,
    includeGravelBase = true,
    includePostCaps = true,
    includeKickboard = false,
  }: {
    style?: FenceStyle;
    fenceHeightMm?: number;
    postSpacingMm?: number;
    picketWidthMm?: number;
    picketGapMm?: number;
    railsPerBay?: 2 | 3;
    gateCount?: number;
    gateWidthMm?: number;
    includeGravelBase?: boolean;
    includePostCaps?: boolean;
    includeKickboard?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "elevation">("cutaway");
  let cutawayEnabled = $state(true);
  let fenceTone = $state<FenceTone>("cedar");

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

  function getToneHex(): string {
    if (fenceTone === "pine") return "#a8926a";
    if (fenceTone === "charcoal") return "#444850";
    return "#b87344";
  }

  function getExtentMetrics() {
    const H = Math.min(2.6, Math.max(0.8, fenceHeightMm / 1000));
    const bayW = Math.min(2.8, Math.max(1.2, postSpacingMm / 1000));
    const hasGate = gateCount > 0;
    const gW = hasGate ? Math.min(1.8, Math.max(0.75, gateWidthMm / 1000)) : 0;
    const totalW = hasGate ? bayW + gW : bayW * 2;
    return { H, bayW, hasGate, gW, totalW };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const T = threeMod;
    clearGroup(dioramaRoot);

    const { H, bayW, hasGate, gW, totalW } = getExtentMetrics();
    const postW = 0.092;
    const holeDepth = 0.62;
    const holeRadius = 0.145;
    const gravelDepth = includeGravelBase ? 0.11 : 0;
    const soilDepth = 0.72;
    const groundSliceD = 1.05;
    const groundSliceW = totalW + 0.75;

    const timberBase = new T.Color(getToneHex());
    const postMat = new T.MeshStandardMaterial({
      color: timberBase.clone().multiplyScalar(0.86),
      roughness: 0.85,
      metalness: 0.04,
    });
    const railMat = new T.MeshStandardMaterial({
      color: timberBase.clone().multiplyScalar(0.95),
      roughness: 0.82,
      metalness: 0.04,
    });
    const kickMat = new T.MeshStandardMaterial({
      color: "#706b54",
      roughness: 0.88,
      metalness: 0.04,
    });
    const capMat = new T.MeshStandardMaterial({
      color: fenceTone === "charcoal" ? "#292c33" : "#3a3530",
      roughness: 0.55,
      metalness: 0.35,
    });
    const soilMat = new T.MeshStandardMaterial({ color: "#4e3e30", roughness: 0.96, metalness: 0.0 });
    const turfMat = new T.MeshStandardMaterial({ color: "#5e7a4b", roughness: 0.94, metalness: 0.0 });
    const concreteMat = new T.MeshStandardMaterial({ color: "#9da3ab", roughness: 0.88, metalness: 0.04 });
    const gravelMat = new T.MeshStandardMaterial({ color: "#76726b", roughness: 0.92, metalness: 0.06 });
    const metalMat = new T.MeshStandardMaterial({ color: "#1f2328", roughness: 0.42, metalness: 0.72 });

    // Ground soil slice: back slab full width, front left half omitted around first post when cutaway is ON
    if (cutawayEnabled) {
      // Back soil mass (behind z = 0.02 so front face of post 1 footing is clean section cut!)
      const backSoilW = groundSliceW;
      const backSoilD = groundSliceD * 0.52;
      const backSoil = new T.Mesh(new T.BoxGeometry(backSoilW, soilDepth, backSoilD), soilMat);
      backSoil.position.set(0, -soilDepth / 2, -backSoilD / 2 + 0.02);
      backSoil.receiveShadow = true;
      dioramaRoot.add(backSoil);

      const backTurf = new T.Mesh(new T.BoxGeometry(backSoilW, 0.04, backSoilD), turfMat);
      backTurf.position.set(0, 0.02, -backSoilD / 2 + 0.02);
      backTurf.receiveShadow = true;
      dioramaRoot.add(backTurf);

      // Front soil slab starts right after first post footing section (x > -totalW/2 + 0.35)
      const frontLeftCutX = -totalW / 2 + 0.34;
      const frontRightEdge = groundSliceW / 2;
      const frontSoilW = Math.max(0.4, frontRightEdge - frontLeftCutX);
      const frontSoilD = groundSliceD * 0.48;
      const frontSoil = new T.Mesh(new T.BoxGeometry(frontSoilW, soilDepth, frontSoilD), soilMat);
      frontSoil.position.set(frontLeftCutX + frontSoilW / 2, -soilDepth / 2, frontSoilD / 2 + 0.02);
      frontSoil.receiveShadow = true;
      dioramaRoot.add(frontSoil);

      const frontTurf = new T.Mesh(new T.BoxGeometry(frontSoilW, 0.04, frontSoilD), turfMat);
      frontTurf.position.set(frontLeftCutX + frontSoilW / 2, 0.02, frontSoilD / 2 + 0.02);
      frontTurf.receiveShadow = true;
      dioramaRoot.add(frontTurf);
    } else {
      const fullSoil = new T.Mesh(new T.BoxGeometry(groundSliceW, soilDepth, groundSliceD), soilMat);
      fullSoil.position.set(0, -soilDepth / 2, 0);
      fullSoil.receiveShadow = true;
      dioramaRoot.add(fullSoil);

      const fullTurf = new T.Mesh(new T.BoxGeometry(groundSliceW, 0.04, groundSliceD), turfMat);
      fullTurf.position.set(0, 0.02, 0);
      fullTurf.receiveShadow = true;
      dioramaRoot.add(fullTurf);
    }

    // Post X positions
    const postXs = [-totalW / 2, -totalW / 2 + bayW, totalW / 2];

    postXs.forEach((px, idx) => {
      const isCutPost = cutawayEnabled && idx === 0;
      const thetaLen = isCutPost ? Math.PI : Math.PI * 2;
      const thetaStart = isCutPost ? Math.PI / 2 : 0;

      // Crushed gravel drainage pocket under post
      if (includeGravelBase) {
        const gMesh = new T.Mesh(
          new T.CylinderGeometry(holeRadius, holeRadius, gravelDepth, 20, 1, false, thetaStart, thetaLen),
          gravelMat,
        );
        gMesh.position.set(px, -holeDepth + gravelDepth / 2, 0);
        gMesh.castShadow = true;
        gMesh.receiveShadow = true;
        dioramaRoot!.add(gMesh);
      }

      // Poured concrete collar (sloped dome crown near grade)
      const concH = holeDepth - gravelDepth;
      const cMesh = new T.Mesh(
        new T.CylinderGeometry(holeRadius * 0.96, holeRadius, concH, 20, 1, false, thetaStart, thetaLen),
        concreteMat,
      );
      cMesh.position.set(px, -concH / 2 + 0.02, 0);
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      dioramaRoot!.add(cMesh);

      // Post extends from bottom of concrete pocket to top of fence
      const postBuried = holeDepth - gravelDepth * 0.8;
      const postTotalH = H + 0.06 + postBuried;
      const postMesh = new T.Mesh(new T.BoxGeometry(postW, postTotalH, postW), postMat);
      postMesh.position.set(px, (H + 0.06 - postBuried) / 2, 0);
      postMesh.castShadow = true;
      postMesh.receiveShadow = true;
      dioramaRoot!.add(postMesh);

      if (includePostCaps) {
        const capBase = new T.Mesh(new T.BoxGeometry(postW + 0.026, 0.018, postW + 0.026), capMat);
        capBase.position.set(px, H + 0.069, 0);
        capBase.castShadow = true;
        dioramaRoot!.add(capBase);

        const capPeak = new T.Mesh(new T.ConeGeometry((postW + 0.024) * 0.7, 0.036, 4), capMat);
        capPeak.rotation.y = Math.PI / 4;
        capPeak.position.set(px, H + 0.096, 0);
        capPeak.castShadow = true;
        dioramaRoot!.add(capPeak);
      }
    });

    // Helper for horizontal rails on regular fence bay(s)
    const addBayRails = (xStart: number, xEnd: number) => {
      const span = Math.max(0.2, xEnd - xStart - postW);
      const cx = (xStart + xEnd) / 2;
      const railYs =
        railsPerBay === 3
          ? [H * 0.16 + 0.04, H * 0.52 + 0.02, H * 0.86]
          : [H * 0.18 + 0.04, H * 0.84];
      for (const ry of railYs) {
        const rail = new T.Mesh(new T.BoxGeometry(span, 0.088, 0.038), railMat);
        rail.position.set(cx, ry, 0);
        rail.castShadow = true;
        rail.receiveShadow = true;
        dioramaRoot!.add(rail);
      }
      if (includeKickboard) {
        const kick = new T.Mesh(new T.BoxGeometry(span, 0.14, 0.028), kickMat);
        kick.position.set(cx, 0.09, postW / 2 + 0.008);
        kick.castShadow = true;
        kick.receiveShadow = true;
        dioramaRoot!.add(kick);
      }
    };

    addBayRails(postXs[0]!, postXs[1]!);
    if (!hasGate) {
      addBayRails(postXs[1]!, postXs[2]!);
    }

    // Build vertical pickets via InstancedMesh across fence span
    const picketFillEnd = hasGate ? postXs[1]! - postW / 2 : postXs[2]! - postW / 2;
    const picketStart = postXs[0]! + postW / 2;
    // When cutaway ON, leave the final 0.42 m before post 2 open so rails & kickboard are exposed!
    const cutawayOpenEnd = cutawayEnabled ? Math.max(picketStart + 0.4, picketFillEnd - 0.44) : picketFillEnd;

    if (style !== "post-and-rail") {
      const pW = Math.min(0.2, Math.max(0.06, picketWidthMm / 1000));
      const pGap = style === "spaced" ? Math.max(0.028, picketGapMm / 1000) : Math.max(0.003, picketGapMm / 1000);
      const kickLift = includeKickboard ? 0.155 : 0.05;
      const pH = Math.max(0.45, H - kickLift);
      const pThick = 0.019;

      const step = style === "shadowbox" ? pW * 0.68 : pW + pGap;
      const placements: { x: number; z: number; seed: number }[] = [];
      let i = 0;
      for (let x = picketStart + pW / 2; x <= cutawayOpenEnd - pW / 2; x += step) {
        if (style === "shadowbox") {
          const front = i % 2 === 0;
          placements.push({
            x,
            z: front ? 0.028 : -0.028,
            seed: i + 1,
          });
        } else {
          placements.push({
            x,
            z: 0.028,
            seed: i + 1,
          });
        }
        i++;
      }

      if (placements.length > 0) {
        const picketGeo = new T.BoxGeometry(pW - 0.002, pH, pThick);
        const picketMat = new T.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.84,
          metalness: 0.02,
        });
        const inst = new T.InstancedMesh(picketGeo, picketMat, placements.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        const dummy = new T.Object3D();
        const col = new T.Color();

        placements.forEach((p, idx) => {
          dummy.position.set(p.x, kickLift + pH / 2, p.z);
          dummy.rotation.set(0, 0, (seededRand(p.seed) - 0.5) * 0.006);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);

          const shade = 0.92 + seededRand(p.seed * 7) * 0.16;
          col.copy(timberBase).multiplyScalar(shade);
          inst.setColorAt(idx, col);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        dioramaRoot.add(inst);
      }
    }

    // Optional hinged gate assembly on bay 2
    if (hasGate) {
      const gx0 = postXs[1]! + postW / 2 + 0.02;
      const gx1 = postXs[2]! - postW / 2 - 0.02;
      const span = Math.max(0.45, gx1 - gx0);
      const gcx = (gx0 + gx1) / 2;
      const kickLift = includeKickboard ? 0.14 : 0.06;
      const gateH = Math.max(0.6, H - kickLift);

      // Gate top, bottom & diagonal Z-brace frame on back face
      const topBar = new T.Mesh(new T.BoxGeometry(span, 0.08, 0.036), railMat);
      topBar.position.set(gcx, H - 0.09, -0.005);
      topBar.castShadow = true;
      dioramaRoot.add(topBar);

      const botBar = new T.Mesh(new T.BoxGeometry(span, 0.08, 0.036), railMat);
      botBar.position.set(gcx, kickLift + 0.06, -0.005);
      botBar.castShadow = true;
      dioramaRoot.add(botBar);

      const diagLen = Math.hypot(span - 0.08, gateH - 0.18);
      const diagAngle = Math.atan2(gateH - 0.18, span - 0.08);
      const brace = new T.Mesh(new T.BoxGeometry(diagLen, 0.065, 0.028), railMat);
      brace.position.set(gcx, kickLift + gateH / 2, -0.015);
      brace.rotation.z = diagAngle;
      brace.castShadow = true;
      dioramaRoot.add(brace);

      // Gate pickets (slightly recessed frame)
      if (style !== "post-and-rail") {
        const gpW = Math.min(0.18, Math.max(0.06, picketWidthMm / 1000));
        const gpGap = 0.005;
        const count = Math.max(3, Math.floor(span / (gpW + gpGap)));
        const actualW = (span - (count - 1) * gpGap) / count;
        for (let k = 0; k < count; k++) {
          const pk = new T.Mesh(new T.BoxGeometry(actualW, gateH, 0.018), railMat);
          pk.position.set(gx0 + actualW / 2 + k * (actualW + gpGap), kickLift + gateH / 2, 0.025);
          pk.castShadow = true;
          dioramaRoot.add(pk);
        }
      }

      // Black heavy-duty hinges & latch hardware
      [kickLift + 0.18, H - 0.18].forEach((hy) => {
        const hinge = new T.Mesh(new T.BoxGeometry(0.18, 0.045, 0.046), metalMat);
        hinge.position.set(gx0 + 0.06, hy, 0.025);
        dioramaRoot!.add(hinge);
      });
      const latch = new T.Mesh(new T.BoxGeometry(0.08, 0.11, 0.05), metalMat);
      latch.position.set(gx1 - 0.01, H * 0.54, 0.028);
      dioramaRoot.add(latch);
    }
  }

  function flyToPreset(preset: "cutaway" | "elevation", instant = false) {
    if (!threeMod || !camera || !controls) return;
    const T = threeMod;
    cameraPreset = preset;
    instant = instant || prefersReducedMotion();
    const { H, totalW } = getExtentMetrics();
    const span = Math.max(totalW, H * 1.4, 2.4);

    const endTarget = new T.Vector3(0, H * 0.36, 0);
    const endPos =
      preset === "elevation"
        ? new T.Vector3(0, H * 0.36, span * 1.42)
        : new T.Vector3(-span * 0.92, H * 0.72 + 0.45, span * 1.18);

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
      renderer.toneMappingExposure = 1.04;
      containerEl.appendChild(renderer.domElement);

      const pmrem = new T.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      scene.environmentIntensity = 0.55;
      roomEnv.dispose();
      pmrem.dispose();

      scene.add(new T.HemisphereLight(0xf8fafc, 0x78716c, 0.85));
      const sun = new T.DirectionalLight(0xfffbeb, 1.85);
      sun.position.set(4.5, 6.8, 5.2);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 0.5;
      sun.shadow.camera.far = 24;
      const d = 4.5;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      scene.add(sun);

      const fill = new T.DirectionalLight(0xdbeafe, 0.55);
      fill.position.set(-4.2, 3.0, -3.5);
      scene.add(fill);

      dioramaRoot = new T.Group();
      scene.add(dioramaRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.2;
      controls.maxDistance = 12;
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
    void style;
    void fenceHeightMm;
    void postSpacingMm;
    void picketWidthMm;
    void picketGapMm;
    void railsPerBay;
    void gateCount;
    void gateWidthMm;
    void includeGravelBase;
    void includePostCaps;
    void includeKickboard;
    void cutawayEnabled;
    void fenceTone;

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
        aria-pressed={cameraPreset === "elevation"}
        style="min-height:28px"
        onclick={() => flyToPreset("elevation")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'elevation'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Eye class="h-3.5 w-3.5" />
        Elevation
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "cedar", label: "Western Cedar", bg: "#b87344" },
          { id: "pine", label: "Treated Pine", bg: "#a8926a" },
          { id: "charcoal", label: "Charcoal Stain", bg: "#444850" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {fenceTone === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Fence stain finish: ${sw.label}`}
            onclick={() => (fenceTone = sw.id as FenceTone)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle footing & rail cutaway"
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
      aria-label="Interactive 3D fence post footing, rail, picket, and gate cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D fence cutaway…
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
          <span class="h-2.5 w-2.5 rounded-xs" style={`background:${getToneHex()}`}></span>
          Pickets &amp; Rails
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#9da3ab]"></span>
          Concrete Collar
        </span>
        {#if includeGravelBase}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#76726b]"></span>
            Drainage Gravel
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
