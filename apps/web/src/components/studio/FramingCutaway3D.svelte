<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { FramingOpeningFrame, StudSize, WallType } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  let {
    wallLengthMm,
    wallHeightMm,
    studSize = "2x6",
    doubleTopPlate = true,
    studPositionsMm = [],
    openingFrames = [],
    includeSheathing = true,
    includeBlocking = false,
    includeSillGasket = true,
    includeHousewrap = true,
    includeInsulation = true,
    wallType = "exterior",
    cornerCount = 2,
  }: {
    wallLengthMm: number;
    wallHeightMm: number;
    studSize?: StudSize;
    doubleTopPlate?: boolean;
    studPositionsMm: number[];
    openingFrames: FramingOpeningFrame[];
    includeSheathing?: boolean;
    includeBlocking?: boolean;
    includeSillGasket?: boolean;
    includeHousewrap?: boolean;
    includeInsulation?: boolean;
    wallType?: WallType;
    cornerCount?: 0 | 1 | 2;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "front">("cutaway");
  let cutawayEnabled = $state(true);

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

  // Smooth camera transition state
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

  function createSpfLumberTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d9b784";
    ctx.fillRect(0, 0, 512, 128);
    for (let y = 0; y < 128; y++) {
      const wave = Math.sin(y * 0.25) * 7 + (seededRand(y * 4.7) - 0.5) * 14;
      ctx.fillStyle = `rgb(${Math.round(214 + wave)},${Math.round(179 + wave * 0.85)},${Math.round(126 + wave * 0.7)})`;
      ctx.fillRect(0, y, 512, 1);
    }
    for (let k = 0; k < 4; k++) {
      const kx = 55 + seededRand(k * 11.3) * 400;
      const ky = 22 + seededRand(k * 7.9) * 84;
      ctx.fillStyle = "rgba(130,84,42,0.34)";
      ctx.beginPath();
      ctx.ellipse(kx, ky, 13, 4.5, 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    cachedTextures.push(map);
    return map;
  }

  function createOsbTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#bfa06a";
    ctx.fillRect(0, 0, 256, 256);

    const flakes = ["#d2b47c", "#a78752", "#ceb07a", "#9c7b47", "#dcc28f"];
    for (let i = 0; i < 1400; i++) {
      const x = seededRand(i * 1.93) * 256;
      const y = seededRand(i * 2.83) * 256;
      const w = 6 + seededRand(i * 3.71) * 18;
      const h = 2.5 + seededRand(i * 4.91) * 6;
      const rot = seededRand(i * 5.63) * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = flakes[Math.floor(seededRand(i * 6.41) * flakes.length)]!;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
    // Panel seam lines
    ctx.strokeStyle = "rgba(85,62,32,0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 2);
    map.anisotropy = 4;
    cachedTextures.push(map);
    return map;
  }

  function createHousewrapTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f1f3f5";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(180,192,206,0.55)";
    ctx.lineWidth = 1;
    for (let g = 0; g <= 256; g += 32) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(256, g);
      ctx.stroke();
    }
    // Subtle architectural diamond/crosshair pattern
    ctx.fillStyle = "rgba(56,92,132,0.22)";
    ctx.fillRect(22, 118, 80, 3);
    ctx.fillRect(150, 56, 70, 3);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 2);
    cachedTextures.push(map);
    return map;
  }

  function createBattTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#e8a5b5";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const x = seededRand(i * 1.43) * 256;
      const y = seededRand(i * 2.91) * 256;
      ctx.fillStyle = seededRand(i * 4.13) > 0.5 ? "rgba(255,220,230,0.34)" : "rgba(186,112,132,0.22)";
      ctx.fillRect(x, y, 3, 2);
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

  function getWallScale(): { L: number; H: number; D: number; scale: number; slabH: number } {
    const rawL = Math.max(0.8, wallLengthMm / 1000);
    const rawH = Math.max(1.2, wallHeightMm / 1000);
    const maxDim = Math.max(rawL, rawH);
    const scale = maxDim > 7 ? 7 / maxDim : 1;
    const rawD = studSize === "2x6" ? 0.14 : 0.089;
    return {
      L: rawL * scale,
      H: rawH * scale,
      D: rawD * Math.max(scale, 0.85),
      scale,
      slabH: 0.085,
    };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();

    const { L, H, D, scale, slabH } = getWallScale();
    const tLumber = 0.0381 * Math.max(scale, 0.82); // 1.5" stud thickness
    const gasketH = includeSillGasket ? 0.01 : 0;
    const osbT = includeSheathing ? 0.014 : 0;
    const wrapT = includeSheathing && includeHousewrap ? 0.004 : 0;

    const timberMap = createSpfLumberTexture(THREE);
    const osbMap = createOsbTexture(THREE);
    const wrapMap = createHousewrapTexture(THREE);
    const battMap = createBattTexture(THREE);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa4a39e, roughness: 0.9 });
    const gasketMat = new THREE.MeshStandardMaterial({ color: 0x3a7ca5, roughness: 0.65 });
    const timberMat = new THREE.MeshStandardMaterial({ map: timberMap, roughness: 0.76 });
    const headerMat = new THREE.MeshStandardMaterial({ map: timberMap, color: 0xf0d6b2, roughness: 0.74 });
    const battMat = new THREE.MeshStandardMaterial({ map: battMap, roughness: 0.95 });
    const osbMat = new THREE.MeshStandardMaterial({ map: osbMap, roughness: 0.82 });
    const wrapMat = new THREE.MeshStandardMaterial({ map: wrapMap, roughness: 0.64 });

    // 1. Concrete foundation plinth strip
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(L + 0.34, slabH, D + 0.36),
      concreteMat,
    );
    slab.position.set(0, slabH / 2, 0);
    slab.receiveShadow = true;
    slab.castShadow = true;
    dioramaRoot.add(slab);

    let curY = slabH;

    // 2. Foam Sill Sealer Gasket
    if (includeSillGasket) {
      const gasket = new THREE.Mesh(new THREE.BoxGeometry(L, gasketH, D + 0.004), gasketMat);
      gasket.position.set(0, curY + gasketH / 2, 0);
      dioramaRoot.add(gasket);
      curY += gasketH;
    }

    const plateBottomY = curY;
    const topPlatesN = doubleTopPlate ? 2 : 1;
    const studBottomY = plateBottomY + tLumber;
    const studTopY = plateBottomY + H - topPlatesN * tLumber;
    const studH = Math.max(0.2, studTopY - studBottomY);

    // Helper to convert X in wall mm to 3D centered X
    const toX = (mm: number) => (mm / 1000) * scale - L / 2;

    // 3. Bottom & Top Plates
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: import("three").Material,
    ) => {
      if (w < 0.005 || h < 0.005 || d < 0.005) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      dioramaRoot!.add(m);
    };

    addBox(L, tLumber, D, 0, plateBottomY + tLumber / 2, 0, timberMat);
    for (let p = 0; p < topPlatesN; p++) {
      addBox(L, tLumber, D, 0, studTopY + tLumber * (p + 0.5), 0, timberMat);
    }

    // 4. Layout Studs (including 3-stud California corners)
    const studGeo = new THREE.BoxGeometry(tLumber, studH, D);
    const placedXs = new Set<number>();
    for (const smm of studPositionsMm) {
      const sx = Math.max(-L / 2 + tLumber / 2, Math.min(L / 2 - tLumber / 2, toX(smm) + tLumber / 2));
      const m = new THREE.Mesh(studGeo, timberMat);
      m.position.set(sx, studBottomY + studH / 2, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      dioramaRoot.add(m);
      placedXs.add(Math.round(sx * 100));
    }

    if (cornerCount >= 1) {
      const leftBack = new THREE.Mesh(new THREE.BoxGeometry(tLumber, studH, D * 0.65), timberMat);
      leftBack.position.set(-L / 2 + tLumber * 1.5, studBottomY + studH / 2, -D * 0.17);
      leftBack.castShadow = true;
      dioramaRoot.add(leftBack);
    }
    if (cornerCount >= 2) {
      const rightBack = new THREE.Mesh(new THREE.BoxGeometry(tLumber, studH, D * 0.65), timberMat);
      rightBack.position.set(L / 2 - tLumber * 1.5, studBottomY + studH / 2, -D * 0.17);
      rightBack.castShadow = true;
      dioramaRoot.add(rightBack);
    }

    // 5. Framed Openings: King studs, Jack studs, Doubled span-sized Headers, Sill, Cripples
    for (const op of openingFrames) {
      const opStartX = toX(op.offsetMm);
      const opW = (op.widthMm / 1000) * scale;
      const opH = (op.heightMm / 1000) * scale;
      const sillH = (op.sillHeightMm / 1000) * scale;
      const headerH = Math.min(studH * 0.35, (op.headerHeightMm / 1000) * Math.max(scale, 0.85));
      const opBottomY = studBottomY + sillH;
      const opTopY = Math.min(studTopY - tLumber, opBottomY + opH);
      const actualJackH = Math.max(0.1, opTopY - studBottomY);

      // King studs (left & right)
      addBox(tLumber, studH, D, opStartX - tLumber / 2, studBottomY + studH / 2, 0, timberMat);
      addBox(tLumber, studH, D, opStartX + opW + tLumber / 2, studBottomY + studH / 2, 0, timberMat);

      // Jack studs (trimmers carrying header)
      addBox(tLumber, actualJackH, D, opStartX + tLumber / 2, studBottomY + actualJackH / 2, 0, timberMat);
      addBox(tLumber, actualJackH, D, opStartX + opW - tLumber / 2, studBottomY + actualJackH / 2, 0, timberMat);

      // Doubled Header (2 plies across jack-to-jack span)
      const headerCenterY = Math.min(studTopY - headerH / 2, opTopY + headerH / 2);
      const plyD = (D - 0.01) / 2;
      addBox(opW, headerH, plyD, opStartX + opW / 2, headerCenterY, -D / 2 + plyD / 2, headerMat);
      addBox(opW, headerH, plyD, opStartX + opW / 2, headerCenterY, D / 2 - plyD / 2, headerMat);

      // Cripples above header
      const topCrippleBottom = headerCenterY + headerH / 2;
      const topCrippleH = studTopY - topCrippleBottom;
      if (topCrippleH > 0.025) {
        for (const cxMm of op.cripplesAboveX) {
          addBox(tLumber, topCrippleH, D, toX(cxMm) + tLumber / 2, topCrippleBottom + topCrippleH / 2, 0, timberMat);
        }
      }

      // Window rough sill & lower cripples
      if (op.kind === "window" && sillH > 0.04) {
        addBox(opW - tLumber * 2, tLumber, D, opStartX + opW / 2, opBottomY - tLumber / 2, 0, timberMat);
        const botCrippleH = opBottomY - tLumber - studBottomY;
        if (botCrippleH > 0.025) {
          for (const cxMm of op.cripplesBelowX) {
            addBox(tLumber, botCrippleH, D, toX(cxMm) + tLumber / 2, studBottomY + botCrippleH / 2, 0, timberMat);
          }
        }
      }
    }

    // 6. Mid-height Fire Blocking between clear bays
    if (includeBlocking && studPositionsMm.length > 1) {
      const sorted = [...studPositionsMm].sort((a, b) => a - b);
      const blockY = studBottomY + studH * 0.5;
      for (let i = 0; i < sorted.length - 1; i++) {
        const aMm = sorted[i]!;
        const bMm = sorted[i + 1]!;
        const midMm = (aMm + bMm) / 2;
        const hitsOpening = openingFrames.some(
          (o) => midMm > o.offsetMm - 40 && midMm < o.offsetMm + o.widthMm + 40,
        );
        if (hitsOpening) continue;
        const bx0 = toX(aMm) + tLumber;
        const bx1 = toX(bMm);
        const bw = bx1 - bx0;
        if (bw > 0.05) {
          addBox(bw, tLumber, D * 0.96, (bx0 + bx1) / 2, blockY, 0, timberMat);
        }
      }
    }

    // Helper for stepped exterior cutaway bands avoiding openings
    const addExteriorLayer = (
      covFrac: number,
      zCenter: number,
      thickness: number,
      mat: import("three").Material,
      inFillBaysOnly = false,
    ) => {
      const maxX = -L / 2 + L * covFrac;
      // Split horizontal span by openings so openings remain cleanly cut out!
      const blockedIntervals: Array<[number, number]> = openingFrames
        .map((op) => [toX(op.offsetMm), toX(op.offsetMm) + (op.widthMm / 1000) * scale] as [number, number])
        .sort((a, b) => a[0] - b[0]);

      // Build clear solid bands outside openings
      const spans: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
      let cursor = -L / 2;
      for (const [ox0, ox1] of blockedIntervals) {
        if (ox0 > cursor + 0.02 && cursor < maxX) {
          spans.push({ x0: cursor, x1: Math.min(ox0, maxX), y0: studBottomY, y1: studTopY });
        }
        // Header & sill wall segments inside the opening X span
        const matchingOp = openingFrames.find(
          (o) => Math.abs(toX(o.offsetMm) - ox0) < 0.01,
        );
        if (matchingOp && ox0 < maxX) {
          const sx1 = Math.min(ox1, maxX);
          const sillH = (matchingOp.sillHeightMm / 1000) * scale;
          const opH = (matchingOp.heightMm / 1000) * scale;
          const headerBandStart = Math.min(studTopY, studBottomY + sillH + opH);
          if (studTopY - headerBandStart > 0.04) {
            spans.push({ x0: ox0, x1: sx1, y0: headerBandStart, y1: studTopY });
          }
          if (matchingOp.kind === "window" && sillH > 0.04) {
            spans.push({ x0: ox0, x1: sx1, y0: studBottomY, y1: studBottomY + sillH });
          }
        }
        cursor = Math.max(cursor, ox1);
      }
      if (cursor < maxX - 0.02) {
        spans.push({ x0: cursor, x1: maxX, y0: studBottomY, y1: studTopY });
      }

      for (const sp of spans) {
        const w = sp.x1 - sp.x0;
        const h = sp.y1 - sp.y0;
        if (w < 0.03 || h < 0.03) continue;
        // Trim slightly back from studs & sills if cavity batt so stud faces and window sills read cleanly
        const adjW = inFillBaysOnly ? Math.max(0.02, w - 0.012) : w;
        const adjH = inFillBaysOnly ? Math.max(0.02, h - 0.016) : h;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(adjW, adjH, thickness), mat);
        mesh.position.set((sp.x0 + sp.x1) / 2, (sp.y0 + sp.y1) / 2, zCenter);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        dioramaRoot!.add(mesh);
      }
    };

    // 7. Cavity Batt Insulation (recessed inside bays; cutaway exposes right studs on Cutaway: On)
    if (includeInsulation) {
      addExteriorLayer(cutawayEnabled ? 0.46 : 1.0, 0, D * 0.82, battMat, true);
    }

    // 8. Exterior OSB Sheathing (on front-exterior +Z face, or back -Z? Let's place OSB & housewrap on the BACK -Z face OR FRONT +Z cutaway on the left so user sees BOTH interior framing & exterior sheathing at once!)
    // Placing sheathing/housewrap on the FRONT (+Z) left 42%/26% reveals the back exterior cleanly when orbiting while keeping framing fully visible on the right! Wait — even better: put sheathing + housewrap on +Z front face ONLY on left 40%/24%, OR put on back -Z full? No, cutaway front-to-back on +Z shows interior studs on the right and outer sheathing+wrap stepping over on the left!
    if (includeSheathing) {
      const osbFrac = cutawayEnabled ? 0.34 : 1.0;
      const osbZ = D / 2 + osbT / 2;
      addExteriorLayer(osbFrac, osbZ, osbT, osbMat);

      if (includeHousewrap) {
        const wrapFrac = cutawayEnabled ? 0.2 : 1.0;
        const wrapZ = D / 2 + osbT + wrapT / 2;
        addExteriorLayer(wrapFrac, wrapZ, wrapT, wrapMat);
      }
    }
  }

  function computeCameraGoal(preset: "cutaway" | "front") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { L, H, D, slabH } = getWallScale();
    const diag = Math.hypot(L, D + 0.3);
    const totalH = H + slabH + 0.15;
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
    const vertExtent = totalH * 1.06 + 0.3;
    const horizExtent = diag * 1.04 + 0.4;
    const distV = (vertExtent * 1.32) / (2 * Math.tan(vFovRad / 2));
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
    void studSize;
    void doubleTopPlate;
    void studPositionsMm;
    void openingFrames;
    void includeSheathing;
    void includeBlocking;
    void includeSillGasket;
    void includeHousewrap;
    void includeInsulation;
    void wallType;
    void cornerCount;
    void cutawayEnabled;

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
      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle stepped envelope cutaway revealing framing, batts, OSB, and housewrap"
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
      aria-label="Interactive 3D architectural wall framing cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D wall assembly…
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
          <span class="h-2.5 w-2.5 rounded-xs bg-[#d9b784]"></span>
          SPF Framing ({studSize})
        </span>
        {#if includeInsulation}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#e8a5b5]"></span>
            Batts
          </span>
        {/if}
        {#if includeSheathing}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#bfa06a]"></span>
            OSB
          </span>
        {/if}
        {#if includeSheathing && includeHousewrap}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-black/20 bg-[#f1f3f5]"></span>
            Housewrap
          </span>
        {/if}
        {#if includeSillGasket}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#3a7ca5]"></span>
            Sill Seal
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs sm:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
