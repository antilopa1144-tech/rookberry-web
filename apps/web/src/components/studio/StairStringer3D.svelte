<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { StairMountType } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type StairFinish = "cedar" | "pine" | "composite";

  let {
    totalRiseMm,
    totalRunMm,
    stairWidthMm,
    riserCount,
    treadCount,
    actualRiserMm,
    treadRunMm,
    treadThicknessMm = 26,
    stringerStockWidthMm = 286,
    stringerCount = 4,
    mountType = "flush",
    closedRisers = false,
    includeHandrail = true,
    handrailSides = 2,
    includeLandingPad = true,
  }: {
    totalRiseMm: number;
    totalRunMm: number;
    stairWidthMm: number;
    riserCount: number;
    treadCount: number;
    actualRiserMm: number;
    treadRunMm: number;
    treadThicknessMm?: number;
    stringerStockWidthMm?: number;
    stringerCount?: number;
    mountType?: StairMountType;
    closedRisers?: boolean;
    includeHandrail?: boolean;
    handrailSides?: 1 | 2;
    includeLandingPad?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "side">("cutaway");
  let cutawayEnabled = $state(true);
  let finish = $state<StairFinish>("cedar");

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let autoHideRails: Array<{
    group: import("three").Group;
    nz: number;
    materials: import("three").MeshStandardMaterial[];
  }> = [];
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

  function createTreadTexture(THREE: typeof import("three"), pal: StairFinish) {
    const cfg: Record<StairFinish, { base: [number, number, number]; grain: [number, number, number] }> = {
      cedar: { base: [164, 102, 62], grain: [118, 66, 36] },
      pine: { base: [176, 146, 98], grain: [130, 100, 60] },
      composite: { base: [108, 112, 118], grain: [82, 86, 92] },
    };
    const { base, grain } = cfg[pal];
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
    ctx.fillRect(0, 0, 512, 128);
    for (let y = 0; y < 128; y++) {
      const w = Math.sin(y * 0.28) * 0.5 + (seededRand(y * 4.3) - 0.5) * 0.85;
      const t = Math.max(0, Math.min(1, 0.28 + w * 0.34));
      ctx.fillStyle = `rgb(${Math.round(base[0] * (1 - t) + grain[0] * t)},${Math.round(base[1] * (1 - t) + grain[1] * t)},${Math.round(base[2] * (1 - t) + grain[2] * t)})`;
      ctx.fillRect(0, y, 512, 1);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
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

  function getScale(): { totalRun: number; totalRise: number; stairW: number; scale: number } {
    const rawRun = Math.max(0.5, totalRunMm / 1000);
    const rawRise = Math.max(0.4, totalRiseMm / 1000);
    const rawW = Math.max(0.6, stairWidthMm / 1000);
    const maxDim = Math.max(rawRun, rawRise, rawW);
    const scale = maxDim > 4.6 ? 4.6 / maxDim : 1;
    return {
      totalRun: rawRun * scale,
      totalRise: rawRise * scale,
      stairW: rawW * scale,
      scale,
    };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();
    autoHideRails = [];

    const { totalRun, totalRise, stairW, scale } = getScale();
    const nTreads = Math.max(1, Math.round(treadCount));
    const r = (actualRiserMm / 1000) * scale;
    const t = (treadRunMm / 1000) * scale;
    const treadT = Math.max(0.018, (treadThicknessMm / 1000) * scale);
    const strWidth = Math.max(0.14, (stringerStockWidthMm / 1000) * scale);
    const strThick = 0.038 * Math.max(scale, 0.85);
    const padH = includeLandingPad ? 0.085 : 0.02;

    const treadTex = createTreadTexture(THREE, finish);
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa3a29c, roughness: 0.9 });
    const stringerMat = new THREE.MeshStandardMaterial({ color: 0xc2a472, roughness: 0.8 });
    const treadMat = new THREE.MeshStandardMaterial({
      map: treadTex,
      roughness: finish === "composite" ? 0.62 : 0.56,
    });
    const riserTrimMat = new THREE.MeshStandardMaterial({
      color: finish === "composite" ? 0xdad9d4 : 0xedeae2,
      roughness: 0.68,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      map: treadTex,
      color: 0xe6ddd0,
      roughness: 0.72,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.34, metalness: 0.78 });
    const railWoodMat = new THREE.MeshStandardMaterial({
      color: finish === "composite" ? 0x3c4046 : 0x9e6740,
      roughness: 0.62,
      transparent: true,
    });
    const balusterMat = new THREE.MeshStandardMaterial({
      color: 0x242629,
      roughness: 0.42,
      metalness: 0.48,
      transparent: true,
    });

    // Center stairs horizontally: X in [-totalRun/2, totalRun/2], Y upward from padH
    const xStart = -totalRun / 2 - 0.12;
    const basePadY = padH;

    // 1. Concrete Landing Pad at stair foot + Upper Deck Stub at stair top
    if (includeLandingPad) {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.92 * Math.max(scale, 0.8), padH, stairW + 0.24),
        concreteMat,
      );
      pad.position.set(xStart - 0.22, padH / 2, 0);
      pad.receiveShadow = true;
      pad.castShadow = true;
      dioramaRoot.add(pad);
    }

    // Upper deck landing header ledger (+X side)
    const deckEndX = xStart + totalRun;
    const upperDeckLen = 0.65;
    const rimH = Math.max(0.18, r * 1.1);
    const upperDeck = new THREE.Mesh(
      new THREE.BoxGeometry(upperDeckLen, rimH, stairW + 0.16),
      deckMat,
    );
    upperDeck.position.set(deckEndX + upperDeckLen / 2, basePadY + totalRise - rimH / 2, 0);
    upperDeck.castShadow = true;
    upperDeck.receiveShadow = true;
    dioramaRoot.add(upperDeck);

    // 2. Exact Notched Stringer Polygon (replicated for each stringer across stairWidth)
    const stShape = new THREE.Shape();
    // Bottom toe at (x=0, y=0) sitting cleanly on landing pad; steps climb rightward (+X, +Y)
    stShape.moveTo(0, 0);
    // First bottom riser reduced by treadT so finished step 1 height equals exact actualRiserMm!
    const firstDrop = Math.max(0.02, r - treadT);
    stShape.lineTo(0, firstDrop);
    stShape.lineTo(t, firstDrop);
    for (let i = 1; i < nTreads; i++) {
      const sx = i * t;
      const sy = i * r + firstDrop;
      stShape.lineTo(sx, sy);
      stShape.lineTo(sx + t, sy);
    }
    const lastStepTopY = (nTreads - 1) * r + firstDrop;
    const backPlumbDrop = Math.min(lastStepTopY, strWidth * 1.25);
    stShape.lineTo(totalRun, lastStepTopY - backPlumbDrop);
    const toeRunX = Math.min(totalRun * 0.45, strWidth * 1.2);
    stShape.lineTo(toeRunX, 0);
    stShape.closePath();

    const strGeo = new THREE.ExtrudeGeometry(stShape, {
      depth: strThick,
      bevelEnabled: false,
    });
    strGeo.translate(xStart, basePadY, -strThick / 2);

    const nStr = Math.max(2, Math.min(10, Math.round(stringerCount)));
    const hangerGeo = new THREE.BoxGeometry(0.045, Math.min(rimH * 0.8, 0.14), strThick + 0.018);
    for (let s = 0; s < nStr; s++) {
      const z = -stairW / 2 + strThick / 2 + ((stairW - strThick) * s) / (nStr - 1);
      const stMesh = new THREE.Mesh(strGeo, stringerMat);
      stMesh.position.z = z;
      stMesh.castShadow = true;
      stMesh.receiveShadow = true;
      dioramaRoot.add(stMesh);

      const hgr = new THREE.Mesh(hangerGeo, steelMat);
      hgr.position.set(deckEndX - 0.02, basePadY + lastStepTopY - 0.09, z);
      dioramaRoot.add(hgr);
    }

    // 3. Double-Board Treads + Optional Closed Risers (stepped cutaway on near side +Z when Cutaway: On!)
    const boardDepth = Math.max(0.04, (t - 0.008) / 2);
    const nosing = 0.022 * Math.max(scale, 0.8);
    const treadCutFrac = cutawayEnabled ? 0.62 : 1.0;
    const treadSpanZ = stairW * treadCutFrac;
    const treadCenterZ = -stairW / 2 + treadSpanZ / 2;

    const treadBoardGeo = new THREE.BoxGeometry(boardDepth + nosing * 0.4, treadT, treadSpanZ);
    const riserGeo = new THREE.BoxGeometry(0.02, r, treadSpanZ);

    for (let i = 0; i < nTreads; i++) {
      const sx = xStart + i * t;
      const topY = basePadY + firstDrop + i * r;

      // Two decking boards per tread step with 5mm gap
      const b1 = new THREE.Mesh(treadBoardGeo, treadMat);
      b1.position.set(sx + boardDepth / 2 - nosing * 0.35, topY + treadT / 2, treadCenterZ);
      b1.castShadow = true;
      b1.receiveShadow = true;
      dioramaRoot.add(b1);

      const b2 = new THREE.Mesh(treadBoardGeo, treadMat);
      b2.position.set(sx + t - boardDepth / 2, topY + treadT / 2, treadCenterZ);
      b2.castShadow = true;
      b2.receiveShadow = true;
      dioramaRoot.add(b2);

      if (closedRisers) {
        const rz = new THREE.Mesh(riserGeo, riserTrimMat);
        rz.position.set(sx - 0.01, topY - r / 2, treadCenterZ);
        rz.castShadow = true;
        dioramaRoot.add(rz);
      }
    }

    // 4. Optional Sloped Handrails + Balusters (back rail -Z & optional front rail +Z with smart camera auto-hide!)
    if (includeHandrail) {
      const railH = 0.9 * Math.max(scale, 0.8);
      const slopeAngle = Math.atan2(totalRise, totalRun);
      const slopeLen = Math.hypot(totalRun, totalRise);

      const buildSideRail = (zPos: number, nz: number) => {
        const grp = new THREE.Group();
        const rMat = railWoodMat.clone();
        const bMat = balusterMat.clone();

        const postGeo = new THREE.BoxGeometry(0.075, railH + 0.08, 0.075);
        const botPost = new THREE.Mesh(postGeo, rMat);
        botPost.position.set(xStart + 0.04, basePadY + (railH + 0.08) / 2, zPos);
        botPost.castShadow = true;
        grp.add(botPost);

        const topPost = new THREE.Mesh(postGeo, rMat);
        topPost.position.set(deckEndX + 0.04, basePadY + totalRise + (railH - 0.14) / 2, zPos);
        topPost.castShadow = true;
        grp.add(topPost);

        const midX = (xStart + deckEndX) / 2;
        const midYBot = basePadY + totalRise / 2;

        const topRail = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.08, 0.045, 0.078), rMat);
        topRail.position.set(midX, midYBot + railH - r * 0.4, zPos);
        topRail.rotation.z = slopeAngle;
        topRail.castShadow = true;
        grp.add(topRail);

        const botRail = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.036, 0.056), rMat);
        botRail.position.set(midX, midYBot + 0.12 - r * 0.4, zPos);
        botRail.rotation.z = slopeAngle;
        grp.add(botRail);

        const balN = Math.max(4, Math.floor(slopeLen / 0.13));
        const balGeo = new THREE.BoxGeometry(0.018, railH - 0.15, 0.018);
        for (let b = 1; b < balN; b++) {
          const frac = b / balN;
          const bx = xStart + 0.04 + (deckEndX - xStart) * frac;
          const by = basePadY + firstDrop + totalRise * frac - r * 0.6 + (railH + 0.06) / 2;
          const bal = new THREE.Mesh(balGeo, bMat);
          bal.position.set(bx, by, zPos);
          grp.add(bal);
        }

        dioramaRoot!.add(grp);
        autoHideRails.push({ group: grp, nz, materials: [rMat, bMat] });
      };

      // Far side (-Z) always gets railing when enabled
      buildSideRail(-stairW / 2 + 0.045, -1);
      // Near side (+Z) gets railing when 2 sides selected & either Cutaway is Off or camera orbits behind
      if (handrailSides === 2 && !cutawayEnabled) {
        buildSideRail(stairW / 2 - 0.045, 1);
      }
    }
  }

  function updateRailHide(dt: number, instant = false) {
    if (!camera || !controls || autoHideRails.length === 0) return;
    const vx = camera.position.x - controls.target.x;
    const vz = camera.position.z - controls.target.z;
    const len = Math.hypot(vx, vz) || 1;
    const dz = vz / len;
    for (const r of autoHideRails) {
      const dot = r.nz * dz;
      const shouldHide = dot > 0.35;
      const targetOp = shouldHide ? 0 : 1;
      for (const m of r.materials) {
        m.opacity = instant ? targetOp : m.opacity + (targetOp - m.opacity) * Math.min(1, dt * 11);
      }
      r.group.visible = r.materials[0]!.opacity > 0.04;
    }
  }

  function computeCameraGoal(preset: "cutaway" | "side") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { totalRun, totalRise, stairW } = getScale();
    const totalH = totalRise + (includeHandrail ? 0.9 : 0.25);
    const diag = Math.hypot(totalRun + 0.8, stairW);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "side") {
      const fov = 26;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distV = (totalH * 1.24) / (2 * Math.tan(vFovRad / 2));
      const distH = ((totalRun + 1.0) * 1.22) / (2 * Math.tan(hFovRad / 2));
      const dist = Math.max(distV, distH, 3.0);
      const target = new THREE.Vector3(0, totalRise * 0.55, 0);
      return { pos: new THREE.Vector3(0, totalRise * 0.55, dist), target, fov };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = totalH * 1.06 + diag * 0.28 + 0.2;
    const horizExtent = diag * 1.05 + 0.4;
    const distV = (vertExtent * 1.26) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.18) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 2.8);
    const dir = new THREE.Vector3(-0.62, 0.44, 0.82).normalize();
    const target = new THREE.Vector3(0, totalRise * 0.52, 0);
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
      updateRailHide(1, true);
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
      camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 100);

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
      keyLight.position.set(-5.5, 9.5, 6.4);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xd9e6f6, 0.36);
      rimLight.position.set(6, 5, -5);
      scene.add(rimLight);

      const shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 34),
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
      controls.maxDistance = 20;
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
        updateRailHide(dt, false);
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
    void totalRiseMm;
    void totalRunMm;
    void stairWidthMm;
    void riserCount;
    void treadCount;
    void actualRiserMm;
    void treadRunMm;
    void treadThicknessMm;
    void stringerStockWidthMm;
    void stringerCount;
    void mountType;
    void closedRisers;
    void includeHandrail;
    void handrailSides;
    void includeLandingPad;
    void cutawayEnabled;
    void finish;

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
        Side Profile
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "cedar", label: "Cedar Treads", bg: "#a4663e" },
          { id: "pine", label: "Treated Pine", bg: "#b09262" },
          { id: "composite", label: "Composite Slate", bg: "#6c7076" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {finish === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Stair finish: ${sw.label}`}
            onclick={() => (finish = sw.id as StairFinish)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Cut back near treads & railing to expose notched stringer geometry"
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
      aria-label="Interactive 3D notched stair stringer and tread model"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D staircase…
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
          <span class="h-2.5 w-2.5 rounded-xs bg-[#c2a472]"></span>
          {stringerCount} Stringers
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span
            class="h-2.5 w-2.5 rounded-xs"
            style={`background:${finish === "composite" ? "#6c7076" : finish === "pine" ? "#b09262" : "#a4663e"}`}
          ></span>
          {treadCount} Treads
        </span>
        {#if includeLandingPad}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#a3a29c]"></span>
            Concrete Pad
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
