<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import { prefersReducedMotion } from "../../lib/three-studio";
  import type {
    CountertopEdgeProfile,
    CountertopLayout,
    CountertopMaterialType,
  } from "@kerfkit/core";

  type CounterTone = "quartz" | "granite" | "butcher_block";

  let {
    layout = "l_shape",
    material = "quartz",
    mainRunMm = 3000,
    leftWingMm = 2100,
    rightWingMm = 1800,
    depthMm = 635,
    includeIsland = true,
    islandLengthMm = 1800,
    islandWidthMm = 900,
    sinkCutouts = 1,
    cooktopCutouts = 0,
    includeBacksplash = true,
    backsplashHeightMm = 450,
    edgeProfile = "eased",
    includeSubstrate = false,
  }: {
    layout?: CountertopLayout;
    material?: CountertopMaterialType;
    mainRunMm?: number;
    leftWingMm?: number;
    rightWingMm?: number;
    depthMm?: number;
    includeIsland?: boolean;
    islandLengthMm?: number;
    islandWidthMm?: number;
    sinkCutouts?: number;
    cooktopCutouts?: number;
    includeBacksplash?: boolean;
    backsplashHeightMm?: number;
    edgeProfile?: CountertopEdgeProfile;
    includeSubstrate?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let counterTone = $state<CounterTone>("quartz");
  let lastMatSynced = $state<CountertopMaterialType | null>(null);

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

  function getStoneHex(): string {
    if (counterTone === "granite") return "#3c4047";
    if (counterTone === "butcher_block") return "#c4955a";
    return "#f1efe9";
  }

  function getMetrics() {
    const mainM = Math.min(5.2, Math.max(1.5, mainRunMm / 1000));
    const depthM = Math.min(1.0, Math.max(0.5, depthMm / 1000));
    const leftM =
      layout === "l_shape" || layout === "u_shape"
        ? Math.min(4.2, Math.max(depthM + 0.4, leftWingMm / 1000))
        : depthM;
    const rightM =
      layout === "u_shape" ? Math.min(4.2, Math.max(depthM + 0.4, rightWingMm / 1000)) : depthM;
    const islL = includeIsland ? Math.min(3.4, Math.max(0.9, islandLengthMm / 1000)) : 0;
    const islW = includeIsland ? Math.min(1.5, Math.max(0.6, islandWidthMm / 1000)) : 0;
    const bsH = includeBacksplash ? Math.min(0.85, Math.max(0.18, backsplashHeightMm / 1000)) : 0;
    const totalD = includeIsland ? Math.max(leftM, rightM, depthM + 1.05 + islW) : Math.max(leftM, rightM);
    return { mainM, depthM, leftM, rightM, islL, islW, bsH, totalD };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const T = threeMod;
    clearGroup(dioramaRoot);

    const { mainM, depthM, leftM, rightM, islL, islW, bsH, totalD } = getMetrics();
    const cabH = 0.87;
    const toeH = 0.1;
    const subH = includeSubstrate ? 0.02 : 0;
    const slabH = 0.034;
    const cabTopY = cabH;
    const subY = cabTopY + subH / 2;
    const slabY = cabTopY + subH + slabH / 2;
    const slabTopY = cabTopY + subH + slabH;

    const floorMat = new T.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.88, metalness: 0.02 });
    const cabMat = new T.MeshStandardMaterial({ color: "#475569", roughness: 0.72, metalness: 0.06 });
    const doorMat = new T.MeshStandardMaterial({ color: "#64748b", roughness: 0.65, metalness: 0.06 });
    const toeMat = new T.MeshStandardMaterial({ color: "#1e293b", roughness: 0.85, metalness: 0.05 });
    const plyMat = new T.MeshStandardMaterial({ color: "#d2b07c", roughness: 0.82, metalness: 0.02 });
    const counterMat = new T.MeshStandardMaterial({
      color: getStoneHex(),
      roughness: counterTone === "butcher_block" ? 0.56 : 0.24,
      metalness: counterTone === "butcher_block" ? 0.02 : 0.08,
    });
    const wallMat = new T.MeshStandardMaterial({ color: "#e5e7eb", roughness: 0.9, metalness: 0.0 });
    const steelMat = new T.MeshStandardMaterial({ color: "#b8c0c8", roughness: 0.28, metalness: 0.82 });
    const glassCookMat = new T.MeshStandardMaterial({ color: "#14161a", roughness: 0.16, metalness: 0.35 });

    // Kitchen Floor Plinth
    const ox = -mainM / 2;
    const oz = -totalD / 2;
    const floorW = mainM + 0.6;
    const floorD = totalD + 0.5;
    const floor = new T.Mesh(new T.BoxGeometry(floorW, 0.06, floorD), floorMat);
    floor.position.set(0, -0.03, 0);
    floor.receiveShadow = true;
    dioramaRoot.add(floor);

    // Helper: add cabinet block + recessed toe kick + door reveals
    const addCabinetRun = (cx: number, cz: number, w: number, d: number, doorSide: "front" | "right" | "left" | "island") => {
      const box = new T.Mesh(new T.BoxGeometry(w, cabH - toeH, d - 0.025), cabMat);
      box.position.set(cx, toeH + (cabH - toeH) / 2, cz);
      box.castShadow = true;
      box.receiveShadow = true;
      dioramaRoot!.add(box);

      const toe = new T.Mesh(new T.BoxGeometry(w - 0.02, toeH, d - 0.08), toeMat);
      toe.position.set(cx, toeH / 2, cz - (doorSide === "front" ? 0.025 : 0));
      toe.receiveShadow = true;
      dioramaRoot!.add(toe);

      // Door face panels
      const doorCount = Math.max(1, Math.round((doorSide === "front" || doorSide === "island" ? w : d) / 0.55));
      if (doorSide === "front") {
        const dw = (w - 0.04) / doorCount;
        for (let i = 0; i < doorCount; i++) {
          const panel = new T.Mesh(new T.BoxGeometry(dw - 0.014, cabH - toeH - 0.04, 0.016), doorMat);
          panel.position.set(cx - w / 2 + 0.02 + dw * (i + 0.5), toeH + (cabH - toeH) / 2, cz + d / 2 - 0.01);
          dioramaRoot!.add(panel);
        }
      } else if (doorSide === "right") {
        const dw = (d - 0.04) / doorCount;
        for (let i = 0; i < doorCount; i++) {
          const panel = new T.Mesh(new T.BoxGeometry(0.016, cabH - toeH - 0.04, dw - 0.014), doorMat);
          panel.position.set(cx + w / 2 - 0.01, toeH + (cabH - toeH) / 2, cz - d / 2 + 0.02 + dw * (i + 0.5));
          dioramaRoot!.add(panel);
        }
      } else if (doorSide === "left") {
        const dw = (d - 0.04) / doorCount;
        for (let i = 0; i < doorCount; i++) {
          const panel = new T.Mesh(new T.BoxGeometry(0.016, cabH - toeH - 0.04, dw - 0.014), doorMat);
          panel.position.set(cx - w / 2 + 0.01, toeH + (cabH - toeH) / 2, cz - d / 2 + 0.02 + dw * (i + 0.5));
          dioramaRoot!.add(panel);
        }
      } else {
        const dw = (w - 0.04) / doorCount;
        for (let i = 0; i < doorCount; i++) {
          const panel = new T.Mesh(new T.BoxGeometry(dw - 0.014, cabH - toeH - 0.04, 0.016), doorMat);
          panel.position.set(cx - w / 2 + 0.02 + dw * (i + 0.5), toeH + (cabH - toeH) / 2, cz + d / 2 - 0.01);
          dioramaRoot!.add(panel);
        }
      }
    };

    const mainCz = oz + depthM / 2;
    addCabinetRun(0, mainCz, mainM - 0.02, depthM - 0.03, "front");

    // Step-back right side cutaway on main counter (exposing plywood substrate + cabinet carcass!)
    const mainCutLen = cutawayEnabled ? Math.max(0.9, mainM - 0.42) : mainM;
    const subCutLen = cutawayEnabled ? Math.max(1.0, mainM - 0.2) : mainM;

    if (includeSubstrate) {
      const subMain = new T.Mesh(new T.BoxGeometry(subCutLen, subH, depthM - 0.02), plyMat);
      subMain.position.set(ox + subCutLen / 2, subY, mainCz);
      subMain.castShadow = true;
      subMain.receiveShadow = true;
      dioramaRoot.add(subMain);
    }

    const slabMain = new T.Mesh(new T.BoxGeometry(mainCutLen, slabH, depthM), counterMat);
    slabMain.position.set(ox + mainCutLen / 2, slabY, mainCz);
    slabMain.castShadow = true;
    slabMain.receiveShadow = true;
    dioramaRoot.add(slabMain);

    // Optional Waterfall End Panel on Straight / Left side
    if (edgeProfile === "mitered_waterfall" && layout === "straight") {
      const wf = new T.Mesh(new T.BoxGeometry(slabH, slabTopY, depthM), counterMat);
      wf.position.set(ox + slabH / 2, slabTopY / 2, mainCz);
      wf.castShadow = true;
      dioramaRoot.add(wf);
    }

    // Left Wing (L / U)
    if (layout === "l_shape" || layout === "u_shape") {
      const lwNet = leftM - depthM;
      if (lwNet > 0.05) {
        const lwCz = oz + depthM + lwNet / 2;
        const lwCx = ox + depthM / 2;
        addCabinetRun(lwCx, lwCz, depthM - 0.03, lwNet, "right");

        if (includeSubstrate) {
          const subL = new T.Mesh(new T.BoxGeometry(depthM - 0.02, subH, lwNet), plyMat);
          subL.position.set(lwCx, subY, lwCz);
          dioramaRoot.add(subL);
        }

        const slabL = new T.Mesh(new T.BoxGeometry(depthM, slabH, lwNet), counterMat);
        slabL.position.set(lwCx, slabY, lwCz);
        slabL.castShadow = true;
        slabL.receiveShadow = true;
        dioramaRoot.add(slabL);

        if (edgeProfile === "mitered_waterfall") {
          const wfL = new T.Mesh(new T.BoxGeometry(depthM, slabTopY, slabH), counterMat);
          wfL.position.set(lwCx, slabTopY / 2, oz + leftM + slabH / 2);
          wfL.castShadow = true;
          dioramaRoot.add(wfL);
        }
      }
    }

    // Right Wing (U)
    if (layout === "u_shape") {
      const rwNet = rightM - depthM;
      if (rwNet > 0.05) {
        const rwCz = oz + depthM + rwNet / 2;
        const rwCx = ox + mainM - depthM / 2;
        addCabinetRun(rwCx, rwCz, depthM - 0.03, rwNet, "left");

        if (includeSubstrate) {
          const subR = new T.Mesh(new T.BoxGeometry(depthM - 0.02, subH, rwNet), plyMat);
          subR.position.set(rwCx, subY, rwCz);
          dioramaRoot.add(subR);
        }

        const slabR = new T.Mesh(new T.BoxGeometry(depthM, slabH, rwNet), counterMat);
        slabR.position.set(rwCx, slabY, rwCz);
        slabR.castShadow = true;
        slabR.receiveShadow = true;
        dioramaRoot.add(slabR);
      }
    }

    // Sink Cutout & Faucet along main counter
    if (sinkCutouts > 0) {
      const sx = ox + mainM * 0.44;
      const basin = new T.Mesh(new T.BoxGeometry(0.66, 0.02, 0.42), steelMat);
      basin.position.set(sx, slabTopY - 0.004, mainCz + 0.02);
      dioramaRoot.add(basin);

      const basinInner = new T.Mesh(
        new T.BoxGeometry(0.58, 0.022, 0.34),
        new T.MeshStandardMaterial({ color: "#64748b", roughness: 0.42, metalness: 0.65 }),
      );
      basinInner.position.set(sx, slabTopY + 0.002, mainCz + 0.02);
      dioramaRoot.add(basinInner);

      const spoutPost = new T.Mesh(new T.CylinderGeometry(0.016, 0.02, 0.24, 12), steelMat);
      spoutPost.position.set(sx, slabTopY + 0.12, oz + 0.08);
      dioramaRoot.add(spoutPost);

      const spoutArm = new T.Mesh(new T.BoxGeometry(0.024, 0.024, 0.16), steelMat);
      spoutArm.position.set(sx, slabTopY + 0.23, oz + 0.14);
      dioramaRoot.add(spoutArm);
    }

    // Optional Cooktop
    if (cooktopCutouts > 0) {
      const cx = ox + mainM * 0.72;
      if (cx + 0.32 < ox + mainCutLen) {
        const glass = new T.Mesh(new T.BoxGeometry(0.64, 0.014, 0.48), glassCookMat);
        glass.position.set(cx, slabTopY + 0.006, mainCz + 0.01);
        dioramaRoot.add(glass);
      }
    }

    // Freestanding Kitchen Island
    if (includeIsland) {
      const islCx = layout === "l_shape" ? ox + depthM / 2 + (mainM - depthM / 2) * 0.56 : 0;
      const islCz = oz + depthM + 0.92 + islW / 2;
      addCabinetRun(islCx, islCz, islL - 0.08, islW - 0.16, "island");

      if (includeSubstrate) {
        const subI = new T.Mesh(new T.BoxGeometry(islL - 0.06, subH, islW - 0.12), plyMat);
        subI.position.set(islCx, subY, islCz);
        dioramaRoot.add(subI);
      }

      const slabI = new T.Mesh(new T.BoxGeometry(islL, slabH, islW), counterMat);
      slabI.position.set(islCx, slabY, islCz);
      slabI.castShadow = true;
      slabI.receiveShadow = true;
      dioramaRoot.add(slabI);

      if (edgeProfile === "mitered_waterfall") {
        [-islL / 2 + slabH / 2, islL / 2 - slabH / 2].forEach((wx) => {
          const wfSide = new T.Mesh(new T.BoxGeometry(slabH, slabTopY, islW), counterMat);
          wfSide.position.set(islCx + wx, slabTopY / 2, islCz);
          wfSide.castShadow = true;
          dioramaRoot!.add(wfSide);
        });
      }
    }

    // Back Wall & 3D InstancedMesh Subway Backsplash Tiles
    if (includeBacksplash) {
      const wallH = Math.max(0.65, bsH + 0.28);
      const backWall = new T.Mesh(new T.BoxGeometry(mainM + 0.06, wallH, 0.09), wallMat);
      backWall.position.set(0, slabTopY + wallH / 2 - 0.08, oz - 0.045);
      backWall.receiveShadow = true;
      dioramaRoot.add(backWall);

      const tileLen = 0.15;
      const tileH = 0.075;
      const gap = 0.004;
      const rows = Math.max(2, Math.floor(bsH / (tileH + gap)));
      const tileCutLen = cutawayEnabled ? Math.max(0.8, mainM - 0.65) : mainM;
      const tileBaseColor = new T.Color("#f8fafc");

      interface TilePos {
        x: number;
        y: number;
        w: number;
        seed: number;
      }
      const tiles: TilePos[] = [];
      for (let r = 0; r < rows; r++) {
        const y = slabTopY + r * (tileH + gap) + tileH / 2 + 0.004;
        const offset = r % 2 === 1 ? tileLen * 0.5 : 0;
        for (let x = ox + offset; x < ox + tileCutLen - 0.03; x += tileLen + gap) {
          const tw = Math.min(tileLen, ox + tileCutLen - x);
          if (tw > 0.03) {
            tiles.push({ x: x + tw / 2, y, w: tw, seed: tiles.length + 1 });
          }
        }
      }

      if (tiles.length > 0) {
        const tileGeo = new T.BoxGeometry(1, tileH, 0.01);
        const tileMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 });
        const inst = new T.InstancedMesh(tileGeo, tileMat, tiles.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        const dummy = new T.Object3D();
        const col = new T.Color();

        tiles.forEach((t, idx) => {
          dummy.position.set(t.x, t.y, oz + 0.006);
          dummy.scale.set(t.w, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          const shade = 0.96 + seededRand(t.seed * 13) * 0.06;
          col.copy(tileBaseColor).multiplyScalar(shade);
          inst.setColorAt(idx, col);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        dioramaRoot.add(inst);
      }
    }
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    if (!threeMod || !camera || !controls) return;
    const T = threeMod;
    cameraPreset = preset;
    instant = instant || prefersReducedMotion();
    const { mainM, totalD } = getMetrics();
    const span = Math.max(mainM, totalD);

    const endTarget = new T.Vector3(0, 0.55, 0.08);
    const endPos =
      preset === "top"
        ? new T.Vector3(0, span * 2.15, 0.08)
        : new T.Vector3(span * 0.95, span * 0.85, span * 1.18);
    const endFov = preset === "top" ? 26 : 32;

    if (instant) {
      camera.fov = endFov;
      camera.updateProjectionMatrix();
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
    fovStart = camera.fov;
    fovEnd = endFov;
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
      scene.environmentIntensity = 0.6;
      roomEnv.dispose();
      pmrem.dispose();

      scene.add(new T.HemisphereLight(0xf8fafc, 0x78716c, 0.88));
      const sun = new T.DirectionalLight(0xfffbeb, 1.85);
      sun.position.set(4.8, 7.2, 5.2);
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

      const fill = new T.DirectionalLight(0xdbeafe, 0.52);
      fill.position.set(-4.5, 3.0, -3.2);
      scene.add(fill);

      dioramaRoot = new T.Group();
      scene.add(dioramaRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.5;
      controls.maxDistance = 14;
      controls.maxPolarAngle = Math.PI * 0.48;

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
          camera.fov = fovStart + (fovEnd - fovStart) * ease;
          camera.updateProjectionMatrix();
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
    if (lastMatSynced !== material) {
      lastMatSynced = material;
      counterTone =
        material === "granite"
          ? "granite"
          : material === "butcher_block"
            ? "butcher_block"
            : "quartz";
    }
  });

  $effect(() => {
    void layout;
    void material;
    void mainRunMm;
    void leftWingMm;
    void rightWingMm;
    void depthMm;
    void includeIsland;
    void islandLengthMm;
    void islandWidthMm;
    void sinkCutouts;
    void cooktopCutouts;
    void includeBacksplash;
    void backsplashHeightMm;
    void edgeProfile;
    void includeSubstrate;
    void cutawayEnabled;
    void counterTone;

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
        aria-pressed={cameraPreset === "top"}
        style="min-height:28px"
        onclick={() => flyToPreset("top")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'top'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Eye class="h-3.5 w-3.5" />
        Top Plan
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "quartz", label: "Calacatta Quartz", bg: "#f1efe9" },
          { id: "granite", label: "Charcoal Granite", bg: "#3c4047" },
          { id: "butcher_block", label: "Warm Oak Butcher Block", bg: "#c4955a" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {counterTone === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Countertop slab tone: ${sw.label}`}
            onclick={() => (counterTone = sw.id as CounterTone)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle slab, substrate, and backsplash cutaway"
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
      aria-label="Interactive 3D kitchen countertop slab, cabinet base, substrate, and backsplash cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D kitchen cutaway…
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
          <span class="h-2.5 w-2.5 rounded-xs border border-black/15" style={`background:${getStoneHex()}`}></span>
          Slab
        </span>
        {#if includeSubstrate}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#d2b07c]"></span>
            Plywood Sub-Top
          </span>
        {/if}
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#475569]"></span>
          Cabinets
        </span>
        {#if includeBacksplash}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-black/15 bg-[#f8fafc]"></span>
            Subway Tile
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
