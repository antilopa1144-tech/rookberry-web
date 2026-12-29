<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { Box, DoorOpen, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import { cabinetFrontGeometry, type CabinetBoxInput } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type CabinetFinish = "birch" | "walnut" | "white";

  let {
    input,
  }: {
    input: CabinetBoxInput;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "front">("cutaway");
  let doorsOpen = $state(false);
  let full = $state(false);
  let slideLeft = $state(false);
  let exploded = $state(false);
  let finish = $state<CabinetFinish>("birch");

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let cabinetRoot: import("three").Group | null = null;
  let cachedTextures: import("three").Texture[] = [];
  let envRenderTarget: import("three").WebGLRenderTarget | null = null;

  // Animated assembly parts & door pivots
  let explodeTargets: Array<{
    obj: import("three").Object3D;
    base: import("three").Vector3;
    offset: import("three").Vector3;
  }> = [];
  let doorPivots: Array<{
    pivot: import("three").Group;
    openAngle: number;
    origin: number;
    travel: number;
    right: boolean;
  }> = [];
  let explodeVal = 0;
  let doorVal = 0;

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

  function createWoodTexture(THREE: typeof import("three"), pal: CabinetFinish) {
    const cfg: Record<CabinetFinish, { base: [number, number, number]; grain: [number, number, number] }> = {
      birch: { base: [224, 194, 148], grain: [192, 158, 112] },
      walnut: { base: [122, 82, 54], grain: [76, 48, 30] },
      white: { base: [238, 237, 232], grain: [226, 224, 219] },
    };
    const { base, grain } = cfg[pal];
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
    ctx.fillRect(0, 0, 512, 512);

    const strength = pal === "white" ? 0.06 : 0.24;
    for (let x = 0; x < 512; x += 2) {
      const wave = Math.sin(x * 0.14) * 0.5 + (seededRand(x * 3.7) - 0.5) * 0.85;
      const t = Math.max(0, Math.min(1, 0.25 + wave * strength));
      const r = Math.round(base[0] * (1 - t) + grain[0] * t);
      const g = Math.round(base[1] * (1 - t) + grain[1] * t);
      const b = Math.round(base[2] * (1 - t) + grain[2] * t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      for (let y = 0; y <= 512; y += 8) {
        const shift = Math.sin(y / 110 + x / 70)*3 + Math.sin(y / 25 + x / 40)*0.7;
        ctx.lineTo(x + shift, y);
      }
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    cachedTextures.push(map);
    return map;
  }

  function createEdgeBandTexture(THREE: typeof import("three"), pal: CabinetFinish) {
    if (pal !== "birch") return null;
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d9ba8b";
    ctx.fillRect(0, 0, 64, 64);
    // Multi-ply Baltic birch edge laminations
    for (let i = 0; i < 64; i += 6) {
      ctx.fillStyle = i % 12 === 0 ? "#a98253" : "#e5cb9f";
      ctx.fillRect(i, 0, 3, 64);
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

  function getBoxBounds() {
    const rawW = Math.max(0.25, input.widthMm / 1000);
    const rawH = Math.max(0.25, input.heightMm / 1000);
    const rawD = Math.max(0.15, input.depthMm / 1000);
    const maxDim = Math.max(rawW, rawH, rawD);
    const scale = maxDim > 2.4 ? 2.4 / maxDim : maxDim < 0.8 ? 0.95 / maxDim : 1;
    return {
      W: rawW * scale,
      H: rawH * scale,
      D: rawD * scale,
      scale,
    };
  }

  function buildCabinet() {
    if (!threeMod || !cabinetRoot) return;
    const THREE = threeMod;
    clearGroup(cabinetRoot);
    disposeCachedTextures();
    explodeTargets = [];
    doorPivots = [];

    const { W, H, D, scale } = getBoxBounds();
    const T = input.materialThicknessMm * scale / 1000;
    const toeH = input.toeKickHeightMm * scale / 1000;
    const backT = input.backStyle === "none" ? 0 : Math.max(0.005, (input.backThicknessMm / 1000) * scale);
    const isTopOver = input.joinery === "top_over";
    const dividers = Math.max(0, Math.min(3, Math.round(input.dividerCount)));
    const shelvesPerBay = Math.max(0, Math.min(10, Math.round(input.shelfCount)));
    const front = cabinetFrontGeometry(input);
    const doorCount = front.count;
    const mm = scale / 1000;
    const reveal = front.reveal * mm;

    const mainTex = createWoodTexture(THREE, finish);
    const edgeTex = createEdgeBandTexture(THREE, finish);

    const panelMat = new THREE.MeshStandardMaterial({
      map: mainTex,
      roughness: finish === "white" ? 0.44 : 0.62,
      metalness: 0.02,
    });
    const edgeMat = edgeTex
      ? new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 0.7 })
      : panelMat;
    const backMat = new THREE.MeshStandardMaterial({
      map: mainTex,
      color: finish === "walnut" ? 0x6a4932 : finish === "white" ? 0xf2f1ec : 0xdec69c,
      roughness: 0.78,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xc2c7ce,
      roughness: 0.26,
      metalness: 0.85,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      map: mainTex,
      color: finish === "white" ? 0xf7f6f2 : 0xfefefe,
      roughness: finish === "white" ? 0.36 : 0.56,
    });

    const addPart = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      offX: number,
      offY: number,
      offZ: number,
      mat: import("three").Material | import("three").Material[] = panelMat,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      cabinetRoot!.add(m);
      explodeTargets.push({
        obj: m,
        base: new THREE.Vector3(x, y, z),
        offset: new THREE.Vector3(offX, offY, offZ),
      });
      return m;
    };

    const sideH = isTopOver ? H - 2 * T : H;
    const sideY = isTopOver ? T + sideH / 2 : H / 2;
    const horizW = isTopOver ? W : Math.max(0.05, W - 2 * T);

    // 1. Left & Right Side Panels
    addPart(T, sideH, D, -W / 2 + T / 2, sideY, 0, -0.22, 0, 0, [panelMat,panelMat,edgeMat,edgeMat,edgeMat,edgeMat]);
    addPart(T, sideH, D, W / 2 - T / 2, sideY, 0, 0.22, 0, 0, [panelMat,panelMat,edgeMat,edgeMat,edgeMat,edgeMat]);

    // 2. Bottom Panel
    const bottomY = toeH + T / 2;
    addPart(horizW, T, D, 0, bottomY, 0, 0, -0.1, 0, panelMat);

    // 3. Top Panel OR Front/Rear Base Stretchers
    if (input.style === "base_cabinet") {
      const stretcherD = (input.marketStandard === "us" ? 101.6 : 100)*mm;
      addPart(horizW, T, stretcherD, 0, H - T / 2, D / 2 - stretcherD / 2, 0, 0.2, 0.06, panelMat);
      addPart(horizW, T, stretcherD, 0, H - T / 2, -D / 2 + stretcherD / 2, 0, 0.2, -0.06, panelMat);
    } else {
      addPart(horizW, T, D, 0, H - T / 2, 0, 0, 0.22, 0, panelMat);
    }

    // 4. Toe Kick Front & Rear Plinth Rails
    if (toeH > 0.01) {
      const kickW = Math.max(0.05, W - 2 * T);
      const kickRecess = Math.min(D * 0.2, 0.065 * scale);
      addPart(kickW, toeH, T, 0, toeH / 2, D / 2 - kickRecess - T / 2, 0, -0.16, 0.12, panelMat);
      addPart(kickW, toeH, T, 0, toeH / 2, -D / 2 + T / 2, 0, -0.16, -0.06, panelMat);
    }

    // 5. Vertical Dividers
    const innerBotY = toeH + T;
    const innerTopY = H - T;
    const innerClearH = Math.max(0.06, innerTopY - innerBotY);
    const innerDepth = Math.max(0.05, D - (input.backStyle === "inset_rabbet" ? backT : 0));
    const innerBackZ = -D / 2 + (input.backStyle === "inset_rabbet" ? backT : 0);

    const bayCount = dividers + 1;
    const innerTotalW = Math.max(0.05, W - 2 * T - dividers * T);
    const bayW = innerTotalW / bayCount;

    for (let d = 1; d <= dividers; d++) {
      const dx = -W / 2 + T + d * bayW + (d - 0.5) * T;
      addPart(T, innerClearH, innerDepth - 2*mm, dx, innerBotY + innerClearH / 2, innerBackZ + (innerDepth - 2*mm) / 2, 0, 0, 0.14, panelMat);
    }

    // 6. Adjustable Shelves + Metallic 5mm Shelf Pins
    const shelfD = Math.max(0.06, innerDepth - 12*mm);
    const shelfZ = innerBackZ + shelfD / 2;
    const pinGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.014, 8);
    pinGeo.rotateZ(Math.PI / 2);

    for (let b = 0; b < bayCount; b++) {
      const bxCenter = -W / 2 + T + b * (bayW + T) + bayW / 2;
      const shelfW = Math.max(0.04, bayW - 2*mm);
      for (let s = 1; s <= shelvesPerBay; s++) {
        const sy = innerBotY + (innerClearH * s) / (shelvesPerBay + 1);
        addPart(shelfW, T, shelfD, bxCenter, sy, shelfZ, 0, 0, 0.18 + s * 0.03, panelMat);

        // 4 pins under each shelf
        for (const pxOff of [-shelfW / 2 + 0.006, shelfW / 2 - 0.006]) {
          for (const pzOff of [-shelfD * 0.35, shelfD * 0.35]) {
            const pin = new THREE.Mesh(pinGeo, metalMat);
            pin.position.set(bxCenter + pxOff, sy - T / 2 - 0.004, shelfZ + pzOff);
            cabinetRoot.add(pin);
            explodeTargets.push({
              obj: pin,
              base: pin.position.clone(),
              offset: new THREE.Vector3(0, 0, 0.18 + s * 0.03),
            });
          }
        }
      }
    }

    // 7. Back Panel (inset rabbet or overlay)
    if (input.backStyle !== "none") {
      const isOverlay = input.backStyle === "overlay";
      const backW = isOverlay ? W - 2*mm : Math.max(0.05, W - 2 * T + 10*mm);
      const backH = isOverlay ? H - toeH - 2*mm : Math.max(0.06, H - toeH - 2 * T + 10*mm);
      const backY = toeH + (isOverlay ? backH / 2 + mm : T + backH / 2 - 5*mm);
      const backZ = isOverlay ? -D / 2 - backT / 2 : -D / 2 + backT / 2 + 0.002;
      addPart(backW, backH, backT, 0, backY, backZ, 0, 0, -0.26, backMat);
    }

    // 8. Frameless Overlay Doors (interactive hinge pivots + pulls + internal Euro hinge cups!)
    if (doorCount > 0) {
      const doorW = front.width * mm;
      const doorH = front.height * mm;
      const doorY = (H + toeH) / 2;
      const doorZ = D / 2 + T / 2 + 3 * mm;
      if (front.sliding) {
        for (const sign of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(front.span * mm, 5 * mm, 2*T + 10*mm), metalMat);
          rail.position.set(0, doorY + sign * (doorH / 2 + 2.5 * mm), D / 2 + T + 5*mm);
          cabinetRoot.add(rail);
        }
      }
      const cupGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.01, 16);
      cupGeo.rotateX(Math.PI / 2);

      for (let i = 0; i < doorCount; i++) {
        // Alternate hinges left/right so doors open outward naturally like real cabinetry
        const hingeOnRight = i % 2 === 1 && doorCount > 1;
        const doorCenterX = -W / 2 + reveal + i * (front.sliding ? front.travel * mm : doorW + reveal) + doorW / 2;
        const pivotX = hingeOnRight ? doorCenterX + doorW / 2 : doorCenterX - doorW / 2;
        const localCenterX = hingeOnRight ? -doorW / 2 : doorW / 2;

        const pivot = new THREE.Group();
        pivot.position.set(pivotX, doorY, doorZ + (front.sliding && i === 0 ? T + 4*mm : 0));

        const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, T), doorMat);
        doorMesh.position.set(localCenterX, 0, 0);
        doorMesh.castShadow = true;
        doorMesh.receiveShadow = true;
        pivot.add(doorMesh);

        // Brushed steel vertical bar pull on latch side of door
        const pullH = Math.min(doorH * 0.28, 0.16);
        const pullX = front.sliding ? (hingeOnRight ? -24 : 24)*mm : hingeOnRight ? -doorW + 0.028 : doorW - 0.028;
        const pullY = input.style === "wall_cabinet" ? -doorH / 2 + pullH / 2 + 0.035 : doorH / 2 - pullH / 2 - 0.035;
        const pull = new THREE.Mesh(front.sliding ? new THREE.BoxGeometry(16*mm, pullH, mm) : new THREE.CylinderGeometry(0.005, 0.005, pullH, 10), metalMat);
        pull.position.set(pullX, front.sliding ? 0 : pullY, T / 2 + (front.sliding ? 0 : 0.016));
        pull.castShadow = true;
        pivot.add(pull);

        // Metallic 35 mm Euro Hinge Cups visible on the inside of the door when opened
        const hingesN = front.sliding ? 0 : doorH / scale <= 1.0 ? 2 : doorH / scale <= 1.6 ? 3 : 4;
        const cupX = hingeOnRight ? -0.026 : 0.026;
        for (let h = 0; h < hingesN; h++) {
          const frac = h / (hingesN - 1);
          const cy = -doorH / 2 + 0.075 + frac * Math.max(0.05, doorH - 0.15);
          const cup = new THREE.Mesh(cupGeo, metalMat);
          cup.position.set(cupX, cy, -T / 2 - 0.002);
          pivot.add(cup);
        }

        cabinetRoot.add(pivot);
        doorPivots.push({
          pivot,
          origin: pivotX, travel: front.travel * mm, right: hingeOnRight,
          openAngle: front.sliding ? 0 : hingeOnRight ? (Math.PI * 0.48) : -(Math.PI * 0.48),
        });
        explodeTargets.push({
          obj: pivot,
          base: pivot.position.clone(),
          offset: new THREE.Vector3(0, 0, 0.34),
        });
      }
    }
  }

  function poseDoors() {
    for (const dp of doorPivots) {
      dp.pivot.rotation.y = dp.openAngle * Math.abs(doorVal);
      dp.pivot.position.x = dp.origin + dp.travel * (dp.right ? Math.min(0, doorVal) : Math.max(0, doorVal));
    }
  }

  function computeCameraGoal(preset: "cutaway" | "front") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { W, H, D } = getBoxBounds();
    const diag = Math.hypot(W, D);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "front") {
      const fov = 26;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distV = (H * 1.28) / (2 * Math.tan(vFovRad / 2));
      const distH = (W * 1.32) / (2 * Math.tan(hFovRad / 2));
      const dist = Math.max(distV, distH, 1.8);
      const target = new THREE.Vector3(0, H * 0.5, 0);
      return { pos: new THREE.Vector3(0, H * 0.5, dist), target, fov };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = H * 1.08 + diag * 0.28 + 0.16;
    const horizExtent = diag * 1.28 + 0.32;
    const distV = (vertExtent * 1.26) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.2) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 2.0);
    const dir = new THREE.Vector3(0.68, 0.38, 0.86).normalize();
    const target = new THREE.Vector3(0, H * 0.48, 0);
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
      camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 80);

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

      const hemi = new THREE.HemisphereLight(0xfffdf8, 0xcbd2db, 0.8);
      hemi.position.set(0, 6, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.12);
      keyLight.position.set(4.5, 7.5, 5.2);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xd9e6f6, 0.36);
      rimLight.position.set(-4.5, 4, -4);
      scene.add(rimLight);

      const shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 24),
        new THREE.ShadowMaterial({ opacity: 0.16 }),
      );
      shadowCatcher.rotation.x = -Math.PI / 2;
      shadowCatcher.position.y = -0.001;
      shadowCatcher.receiveShadow = true;
      scene.add(shadowCatcher);

      cabinetRoot = new THREE.Group();
      scene.add(cabinetRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 0.9;
      controls.maxDistance = 14;
      controls.maxPolarAngle = Math.PI / 2 - 0.02;
      controls.addEventListener("start", () => {
        camAnimActive = false;
      });

      buildCabinet();
      flyToPreset("cutaway", true);

      resizeObserver = new ResizeObserver(() => {
        if (!containerEl || !renderer || !camera || !scene) return;
        const cw = Math.max(260, containerEl.clientWidth);
        const ch = Math.max(280, containerEl.clientHeight);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
        flyToPreset(cameraPreset, true);
        renderer.render(scene, camera);
      });
      resizeObserver.observe(containerEl);

      themeObserver = new MutationObserver(() => { applySceneBackdrop(); if (renderer && scene && camera) renderer.render(scene, camera); });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });

      loading = false;

      let lastTime = performance.now();
      let dirty = true;
      controls.addEventListener("change", () => { dirty = true; });
      const renderLoop = (now: number) => {
        if (disposed) return;
        animFrameId = requestAnimationFrame(renderLoop);
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (!containerEl?.getClientRects().length || document.hidden) return;
        // Smooth Exploded View interpolation
        const expGoal = exploded ? 1 : 0;
        if (Math.abs(explodeVal - expGoal) > 0.001) {
          dirty = true;
          explodeVal += (expGoal - explodeVal) * Math.min(1, dt * 8);
          for (const item of explodeTargets) {
            item.obj.position.copy(item.base).addScaledVector(item.offset, explodeVal);
          }
        }

        // Smooth Door Open/Close hinge swing
        const doorGoal = doorsOpen ? (slideLeft && input.frontMode === "sliding" ? -1 : 1) : 0;
        if (Math.abs(doorVal - doorGoal) > 0.001) {
          dirty = true;
          doorVal += (doorGoal - doorVal) * Math.min(1, dt * 8);

        }

        poseDoors();
        if (camAnimActive && camera && controls && camStartPos && camTargetPos && targetStart && targetEnd) {
          dirty = true;
          camAnimT = Math.min(1, camAnimT + dt * 2.4);
          const ease = 1 - Math.pow(1 - camAnimT, 3);
          camera.position.lerpVectors(camStartPos, camTargetPos, ease);
          controls.target.lerpVectors(targetStart, targetEnd, ease);
          camera.fov = fovStart + (fovEnd - fovStart) * ease;
          camera.updateProjectionMatrix();
          if (camAnimT >= 1) camAnimActive = false;
        }

        controls?.update();
        if (dirty && renderer && scene && camera) {
          dirty = false;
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
    void input;
    void finish;

    if (threeMod && cabinetRoot && !disposed) {
      buildCabinet();
      // Preserve current exploded/door state instantaneously on rebuild
      if (untrack(() => exploded)) {
        explodeVal = 1;
        for (const item of explodeTargets) {
          item.obj.position.copy(item.base).addScaledVector(item.offset, 1);
        }
      } else {
        explodeVal = 0;
      }
      doorVal = untrack(() => doorsOpen ? (slideLeft && input.frontMode === "sliding" ? -1 : 1) : 0);
      poseDoors();
      flyToPreset(untrack(() => cameraPreset), true);
      if (renderer && scene && camera) renderer.render(scene, camera);
    }
  });

  onDestroy(() => {
    disposed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    if (cabinetRoot) clearGroup(cabinetRoot);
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

<svelte:window onkeydown={e => { if (e.key === "Escape") full = false; }} />
<div class:full class="model overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[#f4f5f7] dark:bg-[#181614]">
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
      <button type="button" class="px-2 font-semibold" onclick={() => full = !full}>{full ? "Exit full screen" : "Full screen"}</button>
      {#if input.includeDoors && input.frontMode === "sliding"}
        {#each ["Open left", "Closed", "Open right"] as name,i}
          <button type="button" class="rounded-xl border px-2 aria-pressed:bg-amber-300 aria-pressed:text-black" aria-pressed={doorsOpen ? i === (slideLeft ? 2 : 0) : i === 1}
            onclick={() => { slideLeft = i === 2; doorsOpen = i !== 1; }}>{name}</button>
        {/each}
      {:else if input.includeDoors}
        <button
          type="button"
          style="min-height:28px"
          onclick={() => (doorsOpen = !doorsOpen)}
          class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {doorsOpen
            ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
            : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          <DoorOpen class="h-3.5 w-3.5" />
          {doorsOpen ? "Close Doors" : "Open Doors"}
        </button>
      {/if}

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (exploded = !exploded)}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {exploded
          ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Layers class="h-3.5 w-3.5" />
        Exploded: {exploded ? "On" : "Off"}
      </button>

      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "birch", label: "Birch Ply", bg: "#e0c294" },
          { id: "walnut", label: "Warm Walnut", bg: "#7a5236" },
          { id: "white", label: "Matte White", bg: "#eeede8" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {finish === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Cabinet finish: ${sw.label}`}
            onclick={() => (finish = sw.id as CabinetFinish)}
          ></button>
        {/each}
      </div>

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
  <div class="stage relative h-[340px] w-full sm:h-[400px]">
    <div
      bind:this={containerEl}
      class="h-full w-full select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D cabinet box and joinery viewer"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D cabinet model…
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
        <span>{input.joinery === "dado" ? "Dado Groove" : input.joinery === "top_over" ? "Top/Bot Over" : "Butt Joint"}</span>
        <span>·</span>
        <span>{input.shelfCount} {input.shelfCount === 1 ? "shelf" : "shelves"}/bay</span>
        {#if input.includeDoors}
          <span>·</span>
          <span>{input.doorCount} {input.frontMode === "sliding" ? "sliding" : "overlay"} door{input.doorCount === 1 ? "" : "s"}</span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs sm:inline">
        Drag to orbit · Pinch or scroll to zoom
      </span>
    </div>
  </div>
</div>

<style>
  .model button {min-height:44px!important;min-width:44px}
  .model .stage :global(canvas) {touch-action:none!important}
  .model.full {position:fixed;inset:0;z-index:9999;margin:0!important;display:flex;flex-direction:column;overflow:auto}
  .full .stage {flex:1;min-height:240px}
  :global(body:has(.model.full)) {overflow:hidden}
  @media (orientation:landscape) and (max-height:520px) {
    .model.full {flex-direction:row}
    .full > div:first-child {width:220px;overflow:auto}
  }
</style>
