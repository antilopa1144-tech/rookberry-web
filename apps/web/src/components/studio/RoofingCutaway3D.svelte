<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { RoofMaterialType, RoofType } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type RoofFinish = "slate" | "terracotta" | "forest";

  let {
    roofType = "gable",
    buildingLengthMm,
    buildingWidthMm,
    overhangMm = 400,
    pitchRisePer12 = 6,
    materialType = "shingles",
    includeUnderlayment = true,
    includeFlashing = true,
    includeDecking = false,
    includeRidgeVent = true,
  }: {
    roofType?: RoofType;
    buildingLengthMm: number;
    buildingWidthMm: number;
    overhangMm?: number;
    pitchRisePer12?: number;
    materialType?: RoofMaterialType;
    includeUnderlayment?: boolean;
    includeFlashing?: boolean;
    includeDecking?: boolean;
    includeRidgeVent?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "side">("cutaway");
  let cutawayEnabled = $state(true);
  let roofFinish = $state<RoofFinish>("slate");

  // Auto-sync swatch with roofing material preset if changed
  let lastMatType = "";
  $effect(() => {
    if (materialType !== lastMatType) {
      lastMatType = materialType;
      roofFinish = materialType === "tiles" ? "terracotta" : materialType === "metal" ? "forest" : "slate";
    }
  });

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let cachedTextures: import("three").Texture[] = [];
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
  let fovStart = 32;
  let fovEnd = 32;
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

  function applySceneBackdrop() {
    if (!scene || !threeMod) return;
    scene.background = new threeMod.Color(isDarkTheme() ? 0x181614 : 0xf4f5f7);
  }

  function createShingleTexture(THREE: typeof import("three"), pal: RoofFinish) {
    const palette: Record<RoofFinish, [number, number, number]> = {
      slate: [66, 70, 78],
      terracotta: [164, 82, 52],
      forest: [58, 86, 72],
    };
    const [r0, g0, b0] = palette[pal];
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    ctx.fillRect(0, 0, 256, 256);

    // Asphalt/architectural course shadow bands
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = "rgba(18,20,24,0.42)";
      ctx.fillRect(0, y, 256, 4);
      for (let x = ((y / 32) % 2) * 32; x < 256; x += 64) {
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(x, y + 4, 30, 28);
      }
    }
    // Mineral granule noise
    for (let i = 0; i < 2400; i++) {
      const a = 0.08 + seededRand(i * 2.1) * 0.14;
      ctx.fillStyle = seededRand(i * 4.3) > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(seededRand(i * 1.1) * 256, seededRand(i * 3.7) * 256, 2, 2);
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    cachedTextures.push(map);
    return map;
  }

  function createOsbTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#c2a26b";
    ctx.fillRect(0, 0, 256, 256);
    const tones = ["#d4b67d", "#a58550", "#b89862", "#dfca96"];
    for (let i = 0; i < 1200; i++) {
      ctx.save();
      ctx.translate(seededRand(i * 1.7) * 256, seededRand(i * 2.9) * 256);
      ctx.rotate(seededRand(i * 3.3) * Math.PI);
      ctx.fillStyle = tones[Math.floor(seededRand(i * 4.9) * tones.length)]!;
      ctx.fillRect(-5, -2, 10, 4);
      ctx.restore();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 2);
    cachedTextures.push(map);
    return map;
  }

  function clearGroup(group: import("three").Group) {
    while (group.children.length > 0) {
      const child = group.children[0]!;
      group.remove(child);
      child.traverse((obj) => {
        const mesh = obj as import("three").Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }
  }

  function disposeCachedTextures() {
    for (const tex of cachedTextures) tex.dispose();
    cachedTextures = [];
  }

  function getScale(): { L: number; W: number; over: number; riseRatio: number; ridgeH: number; eaveY: number } {
    const rawL = Math.max(1.8, buildingLengthMm / 1000);
    const rawW = Math.max(1.5, buildingWidthMm / 1000);
    const rawOver = Math.max(0, Math.min(1.5, overhangMm / 1000));
    const maxDim = Math.max(rawL + rawOver * 2, rawW + rawOver * 2);
    const scale = maxDim > 7.2 ? 7.2 / maxDim : 1;
    const L = rawL * scale;
    const W = rawW * scale;
    const over = rawOver * scale;
    const riseRatio = Math.max(0.08, pitchRisePer12 / 12);
    const totalSpanW = W + over * 2;
    const spanHalf = roofType === "shed" ? totalSpanW : totalSpanW / 2;
    const ridgeH = spanHalf * riseRatio;
    return { L, W, over, riseRatio, ridgeH, eaveY: 1.05 };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();

    const { L, W, over, riseRatio, ridgeH, eaveY } = getScale();
    const totalL = L + over * 2;
    const totalW = W + over * 2;
    const angle = Math.atan(riseRatio);

    const osbTex = createOsbTexture(THREE);
    const shingleTex = createShingleTexture(THREE, roofFinish);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.9 });
    const rafterMat = new THREE.MeshStandardMaterial({ color: 0xd6b47e, roughness: 0.78 });
    const osbMat = new THREE.MeshStandardMaterial({ map: osbTex, roughness: 0.84 });
    const iceMat = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.5 });
    const underMat = new THREE.MeshStandardMaterial({ color: 0x5c6f84, roughness: 0.72 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xc8ced6, roughness: 0.32, metalness: 0.82 });
    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.65 });

    const coverMat =
      materialType === "metal"
        ? new THREE.MeshStandardMaterial({
            color: roofFinish === "terracotta" ? 0x8f432b : roofFinish === "forest" ? 0x355847 : 0x3c4048,
            roughness: 0.34,
            metalness: 0.65,
          })
        : new THREE.MeshStandardMaterial({
            map: shingleTex,
            roughness: materialType === "tiles" ? 0.72 : 0.9,
            metalness: 0.02,
          });

    // 1. Clean Architectural Building Top Walls + Gable Ends
    const wallH = eaveY;
    const houseBox = new THREE.Mesh(new THREE.BoxGeometry(totalL - over * 2, wallH, totalW - over * 2), wallMat);
    houseBox.position.set(0, wallH / 2, 0);
    houseBox.castShadow = true;
    houseBox.receiveShadow = true;
    dioramaRoot.add(houseBox);

    if (roofType === "gable") {
      const gShape = new THREE.Shape();
      gShape.moveTo(-W / 2, 0);
      gShape.lineTo(W / 2, 0);
      gShape.lineTo(0, (W / 2) * riseRatio);
      gShape.closePath();
      const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: L, bevelEnabled: false });
      gGeo.rotateY(Math.PI / 2);
      gGeo.translate(-L / 2, eaveY, 0);
      const gMesh = new THREE.Mesh(gGeo, wallMat);
      gMesh.castShadow = true;
      gMesh.receiveShadow = true;
      dioramaRoot.add(gMesh);
    } else if (roofType === "shed") {
      const sShape = new THREE.Shape();
      sShape.moveTo(-W / 2, 0);
      sShape.lineTo(W / 2, 0);
      sShape.lineTo(-W / 2, W * riseRatio);
      sShape.closePath();
      const sGeo = new THREE.ExtrudeGeometry(sShape, { depth: L, bevelEnabled: false });
      sGeo.rotateY(Math.PI / 2);
      sGeo.translate(-L / 2, eaveY, 0);
      const sMesh = new THREE.Mesh(sGeo, wallMat);
      sMesh.castShadow = true;
      dioramaRoot.add(sMesh);
    }

    // Helper to build one complete multi-layer roof slope plane with front-right cutaway!
    const buildRoofPlane = (
      planeLen: number,
      rafterRun: number,
      originX: number,
      originY: number,
      originZ: number,
      rotX: number,
      hasCutaway: boolean,
    ) => {
      const planeGrp = new THREE.Group();
      planeGrp.position.set(originX, originY, originZ);
      planeGrp.rotation.x = rotX;
      // Local coordinates: X along roof length [-planeLen/2, planeLen/2], Y upward normal to slope, Z down-slope [0 -> rafterRun]

      // Rafters every ~0.42m along planeLen (exposed on cutaway right end)
      const rafStep = Math.max(0.32, Math.min(0.6, planeLen / 10));
      const rafGeo = new THREE.BoxGeometry(0.036, 0.11, rafterRun);
      for (let x = -planeLen / 2 + 0.04; x <= planeLen / 2 - 0.02; x += rafStep) {
        const rm = new THREE.Mesh(rafGeo, rafterMat);
        rm.position.set(x, -0.055, rafterRun / 2);
        rm.castShadow = true;
        planeGrp.add(rm);
      }

      // White eave fascia board & metallic drip edge along bottom eave (Z = rafterRun)
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(planeLen, 0.12, 0.024), fasciaMat);
      fascia.position.set(0, -0.05, rafterRun - 0.01);
      fascia.castShadow = true;
      planeGrp.add(fascia);

      // Helper for stepped layers along X (right 42% exposes rafters, 28% exposes OSB, 18% exposes Ice+Underlay)
      const addSlopeBand = (xEndFrac: number, yOff: number, thick: number, zStart: number, zEnd: number, mat: import("three").Material) => {
        const spanX = hasCutaway ? planeLen * xEndFrac : planeLen;
        const zLen = zEnd - zStart;
        if (spanX < 0.05 || zLen < 0.05) return;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(spanX, thick, zLen), mat);
        mesh.position.set(-planeLen / 2 + spanX / 2, yOff + thick / 2, zStart + zLen / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        planeGrp.add(mesh);
      };

      const osbT = includeDecking || hasCutaway ? 0.016 : 0.012;
      addSlopeBand(0.76, 0, osbT, 0, rafterRun, osbMat);

      let curY = osbT;
      if (includeUnderlayment) {
        const iceZStart = Math.max(0, rafterRun - Math.min(rafterRun * 0.42, 0.72));
        // Ice & Water Shield lower eave band
        addSlopeBand(0.84, curY, 0.004, iceZStart, rafterRun, iceMat);
        // Synthetic Underlayment upper band
        addSlopeBand(0.66, curY + 0.004, 0.004, 0, iceZStart + 0.08, underMat);
        curY += 0.008;
      }

      if (includeFlashing) {
        const dripLen = hasCutaway ? planeLen * 0.88 : planeLen;
        const drip = new THREE.Mesh(new THREE.BoxGeometry(dripLen, 0.014, 0.036), aluMat);
        drip.position.set(-planeLen / 2 + dripLen / 2, curY + 0.005, rafterRun - 0.008);
        planeGrp.add(drip);
      }

      // Main roof finish layer (shingles / barrel tiles / standing-seam ribs)
      const covFrac = hasCutaway ? 0.56 : 1.0;
      const covW = planeLen * covFrac;
      const covT = materialType === "tiles" ? 0.024 : 0.014;
      addSlopeBand(covFrac, curY, covT, 0, rafterRun, coverMat);

      if (materialType === "metal") {
        // Raised standing-seam ribs spaced every ~0.35 m
        const ribGeo = new THREE.BoxGeometry(0.016, 0.028, rafterRun);
        const startX = -planeLen / 2 + 0.06;
        const endX = -planeLen / 2 + covW - 0.04;
        for (let rx = startX; rx <= endX; rx += 0.34) {
          const rib = new THREE.Mesh(ribGeo, coverMat);
          rib.position.set(rx, curY + covT + 0.014, rafterRun / 2);
          rib.castShadow = true;
          planeGrp.add(rib);
        }
      } else if (materialType === "tiles") {
        // Raised corrugated clay tile ridges
        const tileRibGeo = new THREE.CylinderGeometry(0.026, 0.026, rafterRun, 8, 1, false, 0, Math.PI);
        tileRibGeo.rotateX(Math.PI / 2);
        tileRibGeo.rotateZ(Math.PI);
        const startX = -planeLen / 2 + 0.08;
        const endX = -planeLen / 2 + covW - 0.05;
        for (let rx = startX; rx <= endX; rx += 0.24) {
          const tr = new THREE.Mesh(tileRibGeo, coverMat);
          tr.position.set(rx, curY + covT, rafterRun / 2);
          tr.castShadow = true;
          planeGrp.add(tr);
        }
      }

      dioramaRoot!.add(planeGrp);
    };

    if (roofType === "shed") {
      const rafterLen = (totalW / Math.cos(angle));
      const topY = eaveY + totalW * riseRatio;
      buildRoofPlane(totalL, rafterLen, 0, topY, -totalW / 2, angle, cutawayEnabled);
    } else if (roofType === "gable") {
      const rafterLen = (totalW / 2) / Math.cos(angle);
      const peakY = eaveY + (totalW / 2) * riseRatio;
      // Front slope (+Z, gets cutaway!)
      buildRoofPlane(totalL, rafterLen, 0, peakY, 0, angle, cutawayEnabled);
      // Back slope (-Z, full cover)
      buildRoofPlane(totalL, rafterLen, 0, peakY, 0, Math.PI - angle, false);

      // Continuous Ridge Cap & optional Ridge Vent along X
      const ridgeLen = cutawayEnabled ? totalL * 0.72 : totalL;
      if (includeRidgeVent) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen * 0.85, 0.038, 0.18), new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.7 }));
        vent.position.set(-totalL / 2 + ridgeLen / 2, peakY + 0.025, 0);
        dioramaRoot.add(vent);
      }
      if (includeFlashing) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.024, 0.24), coverMat);
        cap.position.set(-totalL / 2 + ridgeLen / 2, peakY + (includeRidgeVent ? 0.05 : 0.024), 0);
        cap.castShadow = true;
        dioramaRoot.add(cap);
      }
    } else {
      // Hip roof pyramid/hipped geometry via crisp Extrude / custom indexed buffer geometry + rafters reveal on front slope
      const spanHalf = totalW / 2;
      const hipRidgeHalf = Math.max(0.05, totalL / 2 - spanHalf);
      const peakY = eaveY + spanHalf * riseRatio;
      // Build lower OSB/Decking hip deck and upper stepped roofing shell
      const makeHipMesh = (scaleXZ: number, yLift: number, mat: import("three").Material) => {
        const lx = (totalL / 2) * scaleXZ;
        const wz = (totalW / 2) * scaleXZ;
        const rx = Math.max(0.02, hipRidgeHalf * scaleXZ);
        const py = peakY + yLift;
        const ey = eaveY + yLift;
        const verts = new Float32Array([
          // Front trap (+Z)
          -lx, ey, wz,  lx, ey, wz,  rx, py, 0,
          -lx, ey, wz,  rx, py, 0,  -rx, py, 0,
          // Back trap (-Z)
          lx, ey, -wz, -lx, ey, -wz, -rx, py, 0,
          lx, ey, -wz, -rx, py, 0,   rx, py, 0,
          // Left hip tri (-X)
          -lx, ey, -wz, -lx, ey, wz, -rx, py, 0,
          // Right hip tri (+X)
          lx, ey, wz,   lx, ey, -wz, rx, py, 0,
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
      };

      // Sub-deck OSB + Underlayment base
      dioramaRoot.add(makeHipMesh(1.0, 0, osbMat));
      if (includeUnderlayment) {
        dioramaRoot.add(makeHipMesh(0.99, 0.014, underMat));
      }
      // Finished shingles/tiles (if cutaway enabled, pull slightly right-cutaway back by showing clean front-right framing/OSB edge)
      const finishMesh = makeHipMesh(cutawayEnabled ? 0.96 : 1.002, 0.028, coverMat);
      dioramaRoot.add(finishMesh);

      if (includeFlashing) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(hipRidgeHalf * 2 + 0.08, 0.03, 0.22), coverMat);
        cap.position.set(0, peakY + 0.035, 0);
        dioramaRoot.add(cap);
      }
    }
  }

  function computeCameraGoal(preset: "cutaway" | "side") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { L, W, over, ridgeH, eaveY } = getScale();
    const totalL = L + over * 2;
    const totalW = W + over * 2;
    const totalH = eaveY + ridgeH + 0.2;
    const diag = Math.hypot(totalL, totalW);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "side") {
      const fov = 26;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distV = (totalH * 1.24) / (2 * Math.tan(vFovRad / 2));
      const distH = (totalW * 1.28) / (2 * Math.tan(hFovRad / 2));
      const dist = Math.max(distV, distH, 3.6);
      const target = new THREE.Vector3(0, totalH * 0.48, 0);
      return { pos: new THREE.Vector3(dist, totalH * 0.48, 0), target, fov };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = totalH * 1.05 + diag * 0.34 + 0.2;
    const horizExtent = diag * 1.02 + 0.35;
    const distV = (vertExtent * 1.24) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.16) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 3.4);
    const dir = new THREE.Vector3(0.72, 0.56, 0.82).normalize();
    const target = new THREE.Vector3(0, eaveY * 0.85, 0);
    return { pos: target.clone().addScaledVector(dir, dist), target, fov };
  }

  function flyToPreset(preset: "cutaway" | "side", instant = false) {
    cameraPreset = preset;
    instant = instant || prefersReducedMotion();
    if (!camera || !controls || !threeMod) return;
    const goal = computeCameraGoal(preset);
    if (!goal) return;
    if (instant) {
      camera.position.copy(goal.pos);
      camera.fov = goal.fov;
      camera.updateProjectionMatrix();
      controls.target.copy(goal.target);
      controls.update();
      camAnimActive = false;
      return;
    }
    camStartPos = camera.position.clone();
    camTargetPos = goal.pos;
    targetStart = controls.target.clone();
    targetEnd = goal.target;
    fovStart = camera.fov;
    fovEnd = goal.fov;
    camAnimT = 0;
    camAnimActive = true;
  }

  function resetView() {
    flyToPreset(cameraPreset, false);
  }

  async function initThree() {
    if (!containerEl || disposed) return;
    loading = true;
    webglError = null;
    try {
      const [THREE, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/controls/OrbitControls.js"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      if (disposed || !containerEl) return;
      threeMod = THREE;

      scene = new THREE.Scene();
      applySceneBackdrop();

      const w = Math.max(320, containerEl.clientWidth);
      const h = Math.max(300, containerEl.clientHeight);
      camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 120);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      containerEl.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = new RoomEnvironment();
      envRenderTarget = pmrem.fromScene(env, 0.04);
      scene.environment = envRenderTarget.texture;
      scene.environmentIntensity = 0.28;
      env.dispose();
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xfffdf8, 0xcbd2db, 0.78);
      hemi.position.set(0, 8, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.12);
      keyLight.position.set(6, 10, 6.5);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xd9e6f6, 0.36);
      rimLight.position.set(-6, 5, -5);
      scene.add(rimLight);

      const shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(38, 38),
        new THREE.ShadowMaterial({ opacity: 0.16 }),
      );
      shadowCatcher.rotation.x = -Math.PI / 2;
      shadowCatcher.position.y = -0.002;
      shadowCatcher.receiveShadow = true;
      scene.add(shadowCatcher);

      dioramaRoot = new THREE.Group();
      scene.add(dioramaRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 1.5;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI / 2 - 0.02;
      controls.addEventListener("start", () => {
        camAnimActive = false;
      });

      buildDiorama();
      flyToPreset("cutaway", true);

      resizeObserver = new ResizeObserver(() => {
        if (!containerEl || !renderer || !camera || !scene) return;
        const cw = Math.max(260, containerEl.clientWidth);
        const ch = Math.max(280, containerEl.clientHeight);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
        renderer.render(scene, camera);
      });
      resizeObserver.observe(containerEl);

      themeObserver = new MutationObserver(() => applySceneBackdrop());
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });

      loading = false;

      let lastTime = performance.now();
      const renderLoop = (now: number) => {
        if (disposed) return;
        animFrameId = requestAnimationFrame(renderLoop);
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (camAnimActive && camera && controls && camStartPos && camTargetPos && targetStart && targetEnd) {
          camAnimT = Math.min(1, camAnimT + dt * 2.4);
          const ease = 1 - Math.pow(1 - camAnimT, 3);
          camera.position.lerpVectors(camStartPos, camTargetPos, ease);
          controls.target.lerpVectors(targetStart, targetEnd, ease);
          camera.fov = fovStart + (fovEnd - fovStart) * ease;
          camera.updateProjectionMatrix();
          if (camAnimT >= 1) camAnimActive = false;
        }

        controls?.update();
        if (renderer && scene && camera) {
          renderer.render(scene, camera);
        }
      };
      animFrameId = requestAnimationFrame(renderLoop);
    } catch (err) {
      loading = false;
      webglError = err instanceof Error ? err.message : "WebGL 3D preview is unavailable in this browser.";
    }
  }

  onMount(() => {
    void initThree();
  });

  $effect(() => {
    void roofType;
    void buildingLengthMm;
    void buildingWidthMm;
    void overhangMm;
    void pitchRisePer12;
    void materialType;
    void includeUnderlayment;
    void includeFlashing;
    void includeDecking;
    void includeRidgeVent;
    void cutawayEnabled;
    void roofFinish;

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
    disposeCachedTextures();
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
  <!-- Top Studio Toolbar -->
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
        aria-pressed={cameraPreset === "side"}
        style="min-height:28px"
        onclick={() => flyToPreset("side")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'side'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Eye class="h-3.5 w-3.5" />
        Side Pitch
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "slate", label: "Charcoal Slate", bg: "#42464e" },
          { id: "terracotta", label: "Terracotta Clay", bg: "#a45234" },
          { id: "forest", label: "Forest Metal", bg: "#3a5648" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {roofFinish === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Roof finish: ${sw.label}`}
            onclick={() => (roofFinish = sw.id as RoofFinish)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle multi-layer roof cutaway"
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

  <!-- WebGL Canvas Container -->
  <div class="relative h-[340px] w-full sm:h-[400px]">
    <div
      bind:this={containerEl}
      class="h-full w-full select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D roof framing, underlayment, and roofing cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D roof assembly…
        </span>
      </div>
    {/if}

    {#if webglError}
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--bg-surface)] p-6 text-center">
        <p class="text-sm font-semibold text-[var(--text-primary)]">3D WebGL preview unavailable</p>
        <p class="max-w-sm text-xs text-[var(--text-secondary)]">{webglError}</p>
      </div>
    {/if}

    <!-- Bottom Legend -->
    <div class="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div class="pointer-events-auto inline-flex flex-wrap items-center gap-2.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/92 px-3 py-1 text-[var(--text-primary)] backdrop-blur-xs">
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#d6b47e]"></span>
          Rafters
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#c2a26b]"></span>
          OSB Deck
        </span>
        {#if includeUnderlayment}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#202226]"></span>
            Ice Shield
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#5c6f84]"></span>
            Membrane
          </span>
        {/if}
        <span class="inline-flex items-center gap-1.5">
          <span
            class="h-2.5 w-2.5 rounded-xs"
            style={`background:${roofFinish === "terracotta" ? "#a45234" : roofFinish === "forest" ? "#3a5648" : "#42464e"}`}
          ></span>
          {materialType === "metal" ? "Metal" : materialType === "tiles" ? "Tiles" : "Shingles"}
        </span>
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
