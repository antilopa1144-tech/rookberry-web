<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw, Scissors } from "@lucide/svelte";
  import { prefersReducedMotion } from "../../lib/three-studio";
  import type {
    DrywallBoardType,
    DrywallFinishLevel,
    MarketStandard,
    SheetPiecePlacement,
  } from "@kerfkit/core";

  let {
    wallLengthMm,
    wallHeightMm,
    studSpacingMm = 406.4,
    layers = 1,
    boardType = "standard",
    finishLevel = "Q3",
    includeFraming = true,
    includeFinishing = true,
    includeInsulation = false,
    marketStandard = "us",
    placements = [],
  }: {
    wallLengthMm: number;
    wallHeightMm: number;
    studSpacingMm?: number;
    layers?: 1 | 2;
    boardType?: DrywallBoardType;
    finishLevel?: DrywallFinishLevel;
    includeFraming?: boolean;
    includeFinishing?: boolean;
    includeInsulation?: boolean;
    marketStandard?: MarketStandard;
    placements: SheetPiecePlacement[];
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "front">("cutaway");
  let visualMode = $state<"realism" | "cutmap">("realism");
  let cutawayEnabled = $state(true);

  const wholeCount = $derived(placements.filter((p) => p.whole).length);
  const cutCount = $derived(placements.length - wholeCount);

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let boardInstancedMesh: import("three").InstancedMesh | null = null;
  let boardMetaList: Array<{ whole: boolean; seed: number }> = [];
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

  function createGypsumTexture(THREE: typeof import("three"), kind: DrywallBoardType, finish: DrywallFinishLevel) {
    const baseHex: Record<DrywallBoardType, string> = {
      standard: finish === "Q4" ? "#f4f3ef" : "#ebe9e2",
      moisture: "#9fc5ab",
      fire_x: "#d9cfd1",
    };
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = baseHex[kind];
    ctx.fillRect(0, 0, 256, 256);

    // Subtle paper fiber grain (smoother in Q4 Level 5 skim coat)
    const speckleAlpha = finish === "Q4" ? 0.04 : 0.1;
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle =
        seededRand(i * 2.13) > 0.5
          ? `rgba(255,255,255,${speckleAlpha})`
          : `rgba(80,76,70,${speckleAlpha})`;
      ctx.fillRect(seededRand(i * 1.37) * 256, seededRand(i * 3.11) * 256, 2, 2);
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    cachedTextures.push(map);
    return map;
  }

  function createWoolTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#958a54";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = seededRand(i * 3.1) > 0.5 ? "rgba(178,166,108,0.34)" : "rgba(104,96,58,0.28)";
      ctx.fillRect(seededRand(i * 1.9) * 256, seededRand(i * 4.7) * 256, 3, 2);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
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

  function getWallScale(): { L: number; H: number; D: number; scale: number } {
    const rawL = Math.max(0.8, wallLengthMm / 1000);
    const rawH = Math.max(1.2, wallHeightMm / 1000);
    const maxDim = Math.max(rawL, rawH);
    const scale = maxDim > 7 ? 7 / maxDim : 1;
    return {
      L: rawL * scale,
      H: rawH * scale,
      D: 0.092 * Math.max(scale, 0.85),
      scale,
    };
  }

  function applyBoardVisualMode() {
    if (!threeMod || !boardInstancedMesh) return;
    const THREE = threeMod;
    const mat = boardInstancedMesh.material as import("three").MeshStandardMaterial;

    if (visualMode === "cutmap") {
      mat.map = null;
      mat.roughness = 0.82;
      mat.needsUpdate = true;
      const wholeCol = new THREE.Color(0x529a76);
      const cutCol = new THREE.Color(0xd96b27);
      const tmp = new THREE.Color();
      for (let i = 0; i < boardMetaList.length; i++) {
        const meta = boardMetaList[i]!;
        tmp.copy(meta.whole ? wholeCol : cutCol);
        tmp.multiplyScalar(0.95 + seededRand(meta.seed * 7.1) * 0.1);
        boardInstancedMesh.setColorAt(i, tmp);
      }
    } else {
      const tex = createGypsumTexture(THREE, boardType, finishLevel);
      mat.map = tex;
      mat.roughness = finishLevel === "Q4" ? 0.56 : 0.78;
      mat.needsUpdate = true;
      const tmp = new THREE.Color();
      for (let i = 0; i < boardMetaList.length; i++) {
        const meta = boardMetaList[i]!;
        const v = 0.96 + seededRand(meta.seed * 5.3) * 0.06;
        tmp.setRGB(v, v, v);
        boardInstancedMesh.setColorAt(i, tmp);
      }
    }
    if (boardInstancedMesh.instanceColor) {
      boardInstancedMesh.instanceColor.needsUpdate = true;
    }
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();
    boardInstancedMesh = null;
    boardMetaList = [];

    const { L, H, D, scale } = getWallScale();
    const slabH = 0.07;
    const tTrack = 0.038 * Math.max(scale, 0.82);
    const boardT = 0.014;
    const isMetalStuds = marketStandard === "eu";

    const woolMap = createWoolTexture(THREE);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xa2a09a, roughness: 0.9 });
    const framingMat = isMetalStuds
      ? new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.34, metalness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: 0xd4b07e, roughness: 0.78, metalness: 0.02 });
    const woolMat = new THREE.MeshStandardMaterial({ map: woolMap, roughness: 0.96 });
    const beadMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.32, metalness: 0.75 });
    const mudMat = new THREE.MeshStandardMaterial({
      color: 0xf7f6f2,
      roughness: finishLevel === "Q4" ? 0.5 : 0.72,
    });

    // 1. Clean concrete floor plinth
    const floor = new THREE.Mesh(new THREE.BoxGeometry(L + 0.3, slabH, D + 0.32), floorMat);
    floor.position.set(0, slabH / 2, 0);
    floor.receiveShadow = true;
    dioramaRoot.add(floor);

    const wallBottomY = slabH;

    // 2. Timber or Metal Studs + Tracks
    if (includeFraming) {
      const botTrack = new THREE.Mesh(new THREE.BoxGeometry(L, tTrack, D), framingMat);
      botTrack.position.set(0, wallBottomY + tTrack / 2, 0);
      botTrack.castShadow = true;
      dioramaRoot.add(botTrack);

      const topPlatesN = marketStandard === "us" ? 2 : 1;
      for (let p = 0; p < topPlatesN; p++) {
        const topTrack = new THREE.Mesh(new THREE.BoxGeometry(L, tTrack, D), framingMat);
        topTrack.position.set(0, wallBottomY + H - tTrack * (p + 0.5), 0);
        topTrack.castShadow = true;
        dioramaRoot.add(topTrack);
      }

      const studH = Math.max(0.2, H - (topPlatesN + 1) * tTrack);
      const spacingVis = Math.max(0.24, (studSpacingMm / 1000) * scale);
      const studW = isMetalStuds ? 0.045 : tTrack;
      const studGeo = new THREE.BoxGeometry(studW, studH, D * (isMetalStuds ? 0.94 : 1));
      for (let x = 0; x <= L + 0.01; x += spacingVis) {
        const sx = Math.max(-L / 2 + studW / 2, Math.min(L / 2 - studW / 2, -L / 2 + x));
        const st = new THREE.Mesh(studGeo, framingMat);
        st.position.set(sx, wallBottomY + tTrack + studH / 2, 0);
        st.castShadow = true;
        dioramaRoot.add(st);
      }
      // End stud
      const endSt = new THREE.Mesh(studGeo, framingMat);
      endSt.position.set(L / 2 - studW / 2, wallBottomY + tTrack + studH / 2, 0);
      dioramaRoot.add(endSt);
    }

    // 3. Acoustic Cavity Mineral Wool Batts (steps out into 78% of wall when cutaway on -> visible between boards & studs!)
    if (includeInsulation) {
      const insFrac = cutawayEnabled ? 0.78 : 1.0;
      const insW = L * insFrac;
      const ins = new THREE.Mesh(new THREE.BoxGeometry(insW, H - tTrack * 2.3, D * 0.78), woolMat);
      ins.position.set(-L / 2 + insW / 2, wallBottomY + H / 2, 0);
      ins.castShadow = true;
      dioramaRoot.add(ins);
    }

    // 4. Primary Gypsum Layer via InstancedMesh from exact placements (stepped back at 60% when cutaway on)
    const maxCutX1 = cutawayEnabled ? L * 0.6 : L;
    const zLayer1 = D / 2 + boardT / 2;

    const visPieces: Array<{ cx: number; cy: number; w: number; h: number; whole: boolean; seed: number }> = [];
    for (let idx = 0; idx < placements.length; idx++) {
      const p = placements[idx]!;
      const x0 = (p.xMm / 1000) * scale - L / 2;
      let x1 = ((p.xMm + p.widthMm) / 1000) * scale - L / 2;
      const limitX = -L / 2 + maxCutX1;
      if (x0 >= limitX - 0.02) continue;
      x1 = Math.min(x1, limitX);

      // Invert Y so yMm=0 sits at top or bottom consistently (bottom-up visually clean)
      const yBottom = wallBottomY + (p.yMm / 1000) * scale;
      const h = (p.heightMm / 1000) * scale;
      const w = Math.max(0.02, x1 - x0 - 0.004);
      if (w < 0.02 || h < 0.02) continue;
      visPieces.push({
        cx: (x0 + x1) / 2,
        cy: yBottom + h / 2,
        w,
        h: Math.max(0.02, h - 0.004),
        whole: p.whole,
        seed: idx + 1,
      });
    }

    if (visPieces.length > 0) {
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const boardMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.76,
        metalness: 0.02,
      });
      const inst = new THREE.InstancedMesh(boxGeo, boardMat, visPieces.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      boardMetaList = [];
      for (let i = 0; i < visPieces.length; i++) {
        const vp = visPieces[i]!;
        dummy.position.set(vp.cx, vp.cy, zLayer1);
        dummy.scale.set(vp.w, vp.h, boardT);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        boardMetaList.push({ whole: vp.whole, seed: vp.seed });
      }
      inst.instanceMatrix.needsUpdate = true;
      boardInstancedMesh = inst;
      dioramaRoot.add(inst);
      applyBoardVisualMode();
    }

    // 5. Optional 2nd Acoustic / Fire Layer (stepped further left when cutaway is active)
    let frontZ = zLayer1 + boardT / 2;
    if (layers === 2) {
      const cov2 = cutawayEnabled ? L * 0.4 : L;
      const layer2Tex = createGypsumTexture(THREE, boardType, finishLevel);
      const layer2Mat = new THREE.MeshStandardMaterial({
        map: layer2Tex,
        color: 0xfaf9f5,
        roughness: 0.74,
      });
      const l2 = new THREE.Mesh(new THREE.BoxGeometry(cov2, H, boardT), layer2Mat);
      l2.position.set(-L / 2 + cov2 / 2, wallBottomY + H / 2, zLayer1 + boardT + 0.001);
      l2.castShadow = true;
      l2.receiveShadow = true;
      dioramaRoot.add(l2);
      frontZ += boardT + 0.001;
    }

    // 6. Visible Finishing Grade Layer (Q2 narrow tape, Q3 feathered joints + screws, Q4 skim coat + metal corner bead)
    if (includeFinishing && visualMode === "realism") {
      const finishSpan = cutawayEnabled ? L * (layers === 2 ? 0.4 : 0.64) : L;
      const mudBandW = finishLevel === "Q2" ? 0.045 : finishLevel === "Q3" ? 0.095 : 0.12;
      const mudT = 0.003;

      if (finishLevel === "Q4") {
        // Full architectural skim coat pass across finished zone (slightly set back from cutaway edge)
        const skimW = Math.max(0.2, finishSpan - 0.12);
        const skim = new THREE.Mesh(new THREE.BoxGeometry(skimW, H - 0.02, mudT), mudMat);
        skim.position.set(-L / 2 + skimW / 2, wallBottomY + H / 2, frontZ + mudT / 2);
        dioramaRoot.add(skim);
      } else {
        // Feathered seam mud stripes matching actual placement horizontal & vertical seams
        const horizYs = new Set<number>();
        const vertXs = new Set<number>();
        for (const vp of visPieces) {
          const topY = vp.cy + vp.h / 2;
          const rightX = vp.cx + vp.w / 2;
          if (topY < wallBottomY + H - 0.05) horizYs.add(Math.round(topY * 100) / 100);
          if (rightX < -L / 2 + finishSpan - 0.06) vertXs.add(Math.round(rightX * 100) / 100);
        }
        for (const hy of horizYs) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(finishSpan, mudBandW, mudT), mudMat);
          band.position.set(-L / 2 + finishSpan / 2, hy, frontZ + mudT / 2);
          dioramaRoot.add(band);
        }
        for (const vx of vertXs) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(mudBandW, H, mudT), mudMat);
          band.position.set(vx, wallBottomY + H / 2, frontZ + mudT / 2);
          dioramaRoot.add(band);
        }
      }

      // Left outside metallic corner bead profile
      const bead = new THREE.Mesh(new THREE.BoxGeometry(0.026, H, 0.018), beadMat);
      bead.position.set(-L / 2 + 0.008, wallBottomY + H / 2, frontZ + 0.002);
      dioramaRoot.add(bead);
    }
  }

  function computeCameraGoal(preset: "cutaway" | "front") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { L, H, D } = getWallScale();
    const totalH = H + 0.16;
    const diag = Math.hypot(L, D + 0.3);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "front") {
      const fov = 26;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distV = (totalH * 1.24) / (2 * Math.tan(vFovRad / 2));
      const distH = (L * 1.18) / (2 * Math.tan(hFovRad / 2));
      const dist = Math.max(distV, distH, 3.2);
      const target = new THREE.Vector3(0, totalH * 0.48, 0);
      return { pos: new THREE.Vector3(0, totalH * 0.48, dist), target, fov };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = totalH * 1.06 + 0.28;
    const horizExtent = diag * 1.04 + 0.4;
    const distV = (vertExtent * 1.3) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.18) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 3.2);
    const dir = new THREE.Vector3(0.58, 0.34, 0.88).normalize();
    const target = new THREE.Vector3(0, totalH * 0.44, 0);
    return { pos: target.clone().addScaledVector(dir, dist), target, fov };
  }

  function flyToPreset(preset: "cutaway" | "front", instant = false) {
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
      keyLight.position.set(5.5, 9.5, 6.4);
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
        new THREE.PlaneGeometry(36, 36),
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
      controls.minDistance = 1.2;
      controls.maxDistance = 24;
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
    void wallLengthMm;
    void wallHeightMm;
    void studSpacingMm;
    void layers;
    void boardType;
    void finishLevel;
    void includeFraming;
    void includeFinishing;
    void includeInsulation;
    void marketStandard;
    void placements;
    void cutawayEnabled;

    if (threeMod && dioramaRoot && !disposed) {
      buildDiorama();
      flyToPreset(cameraPreset, true);
    }
  });

  $effect(() => {
    void visualMode;
    if (threeMod && dioramaRoot && !disposed) {
      // Rebuild finishing stripes cleanly when returning to Realism vs Cut Map
      buildDiorama();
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
        aria-pressed={cameraPreset === "front"}
        style="min-height:28px"
        onclick={() => flyToPreset("front")}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'front'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Eye class="h-3.5 w-3.5" />
        Front View
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-semibold">
        <button
          type="button"
          style="min-height:28px"
          onclick={() => (visualMode = "realism")}
          class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {visualMode === 'realism'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          Realism
        </button>
        <button
          type="button"
          style="min-height:28px"
          onclick={() => (visualMode = "cutmap")}
          class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {visualMode === 'cutmap'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          <Scissors class="h-3.5 w-3.5" />
          Cut Map
        </button>
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle stepped drywall assembly cutaway"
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
      aria-label="Interactive 3D architectural drywall assembly cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D drywall assembly…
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
        {#if visualMode === "cutmap"}
          <span class="inline-flex items-center gap-1.5 font-medium">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#529a76]"></span>
            Whole ({wholeCount})
          </span>
          <span class="inline-flex items-center gap-1.5 font-medium">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#d96b27]"></span>
            Cut ({cutCount})
          </span>
        {:else}
          <span class="inline-flex items-center gap-1.5">
            <span
              class="h-2.5 w-2.5 rounded-xs border border-black/20"
              style={`background:${boardType === "moisture" ? "#9fc5ab" : boardType === "fire_x" ? "#d9cfd1" : "#ebe9e2"}`}
            ></span>
            {boardType === "moisture" ? "Moisture Green" : boardType === "fire_x" ? "Type X Fire" : "Gypsum"} ({layers}×)
          </span>
          {#if includeFinishing}
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2.5 w-2.5 rounded-xs border border-black/20 bg-[#f7f6f2]"></span>
              {finishLevel} Mud &amp; Bead
            </span>
          {/if}
          {#if includeFraming}
            <span class="inline-flex items-center gap-1.5">
              <span
                class="h-2.5 w-2.5 rounded-xs"
                style={`background:${marketStandard === "eu" ? "#adb5bd" : "#d4b07e"}`}
              ></span>
              {marketStandard === "eu" ? "Metal Studs" : "Timber Studs"}
            </span>
          {/if}
          {#if includeInsulation}
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2.5 w-2.5 rounded-xs bg-[#958a54]"></span>
              Acoustic Wool
            </span>
          {/if}
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
