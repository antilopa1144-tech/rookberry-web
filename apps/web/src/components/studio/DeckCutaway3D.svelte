<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Download, Eye, Layers, RotateCcw, Scissors } from "@lucide/svelte";
  import { getUiStrings, type DeckFramingSummary, type DeckPlacement } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { exportObject3DToGlb } from "../../lib/glb-export";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type DeckFinish = "cedar" | "pine" | "composite";

  let {
    runLengthMm,
    crossWidthMm,
    gapMm = 4,
    placements = [],
    joistPositionsMm = [],
    framingSummary,
    materialKind = "wood",
    includeFraming = true,
    includeJoistTape = true,
    includeFascia = true,
    includeRailing = false,
  }: {
    runLengthMm: number;
    crossWidthMm: number;
    gapMm?: number;
    placements: DeckPlacement[];
    joistPositionsMm: number[];
    framingSummary: DeckFramingSummary;
    materialKind?: "wood" | "composite";
    includeFraming?: boolean;
    includeJoistTape?: boolean;
    includeFascia?: boolean;
    includeRailing?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  const ui = $derived(getUiStrings(regionStore.uiLang));

  async function handleExportGlb() {
    if (!dioramaRoot) return;
    await exportObject3DToGlb(dioramaRoot, "rookberry-deck-cutaway.glb");
  }

  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let visualMode = $state<"realism" | "cutmap">("realism");
  let cutawayEnabled = $state(true);
  let deckFinish = $state<DeckFinish>("cedar");

  const wholeCount = $derived(placements.filter((p) => !p.cut).length);
  const cutCount = $derived(placements.length - wholeCount);

  // Sync default visual finish when user switches between wood and composite presets
  let lastMaterialKind = "";
  $effect(() => {
    if (materialKind !== lastMaterialKind) {
      lastMaterialKind = materialKind;
      deckFinish = materialKind === "composite" ? "composite" : "cedar";
    }
  });

  // Non-reactive Three.js handles
  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let boardInstancedMesh: import("three").InstancedMesh | null = null;
  let boardMetaList: Array<{ cut: boolean; seed: number }> = [];
  let autoHideSides: Array<{
    group: import("three").Group;
    nx: number;
    nz: number;
    materials: import("three").MeshStandardMaterial[];
  }> = [];
  let cachedTextures: import("three").Texture[] = [];
  let envRenderTarget: import("three").WebGLRenderTarget | null = null;

  let animFrameId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let themeObserver: MutationObserver | null = null;
  let disposed = false;

  // Smooth camera transition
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

  function createBeveledBoardUnitBox(THREE: typeof import("three")): import("three").BufferGeometry {
    const shape = new THREE.Shape();
    const hw = 0.5;
    const hd = 0.5;
    const r = 0.016;
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.9,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    geom.center();

    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) + 0.5, pos.getZ(i) + 0.5);
      }
      uv.needsUpdate = true;
    }
    return geom;
  }

  function createDeckBoardTextures(THREE: typeof import("three"), finish: DeckFinish) {
    const palettes: Record<DeckFinish, { base: [number, number, number]; grain: [number, number, number]; groove: boolean }> = {
      cedar: { base: [164, 102, 62], grain: [120, 68, 38], groove: false },
      pine: { base: [176, 146, 98], grain: [132, 104, 64], groove: false },
      composite: { base: [110, 114, 118], grain: [84, 88, 92], groove: true },
    };
    const pal = palettes[finish];

    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = `rgb(${pal.base[0]},${pal.base[1]},${pal.base[2]})`;
    ctx.fillRect(0, 0, 512, 128);

    const b = document.createElement("canvas");
    b.width = 512;
    b.height = 128;
    const bctx = b.getContext("2d")!;
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, 512, 128);

    for (let y = 0; y < 128; y++) {
      const wave = Math.sin(y * 0.28) * 0.5 + (seededRand(y * 3.17) - 0.5) * 0.9;
      const t = Math.max(0, Math.min(1, 0.28 + wave * 0.32));
      const r = Math.round(pal.base[0] * (1 - t) + pal.grain[0] * t);
      const g = Math.round(pal.base[1] * (1 - t) + pal.grain[1] * t);
      const bl = Math.round(pal.base[2] * (1 - t) + pal.grain[2] * t);
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.fillRect(0, y, 512, 1);

      const bv = Math.round(115 + wave * 28);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, 512, 1);
    }

    if (pal.groove) {
      // Composite micro-embossed grain streaks
      for (let i = 0; i < 650; i++) {
        const x = seededRand(i * 1.9) * 512;
        const y = seededRand(i * 2.7) * 128;
        const len = 18 + seededRand(i * 3.3) * 60;
        ctx.fillStyle = "rgba(62,66,70,0.28)";
        ctx.fillRect(x, y, len, 1.5);
      }
    } else {
      // Natural knots
      for (let k = 0; k < 3; k++) {
        const kx = 60 + seededRand(k * 17.3) * 390;
        const ky = 22 + seededRand(k * 11.7) * 84;
        ctx.fillStyle = "rgba(72,42,20,0.34)";
        ctx.beginPath();
        ctx.ellipse(kx, ky, 15, 5, 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

    cachedTextures.push(map, bumpMap);
    return { map, bumpMap };
  }

  function createPtTimberTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#b89b6a";
    ctx.fillRect(0, 0, 512, 128);
    for (let y = 0; y < 128; y++) {
      const w = (seededRand(y * 5.3) - 0.5) * 16 + Math.sin(y * 0.22) * 7;
      ctx.fillStyle = `rgb(${Math.round(182 + w)},${Math.round(154 + w * 0.85)},${Math.round(104 + w * 0.7)})`;
      ctx.fillRect(0, y, 512, 1);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    cachedTextures.push(map);
    return map;
  }

  function createConcretePierTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#9d9b96";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1200; i++) {
      const s = 132 + Math.floor(seededRand(i * 3.7) * 44);
      ctx.fillStyle = `rgb(${s},${s - 1},${s - 3})`;
      ctx.fillRect(seededRand(i * 1.1) * 128, seededRand(i * 2.3) * 128, 2, 2);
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

  function getDeckScale(): { L: number; W: number; scale: number; deckTopY: number } {
    const rawL = Math.max(1.2, runLengthMm / 1000);
    const rawW = Math.max(1.0, crossWidthMm / 1000);
    const maxDim = Math.max(rawL, rawW);
    const scale = maxDim > 7.5 ? 7.5 / maxDim : 1;
    const elevVis = Math.max(0.45, Math.min(1.6, (framingSummary.deckElevationMm / 1000) * Math.max(scale, 0.72)));
    return { L: rawL * scale, W: rawW * scale, scale, deckTopY: elevVis };
  }

  function applyBoardVisualMode() {
    if (!threeMod || !boardInstancedMesh) return;
    const THREE = threeMod;
    const mat = boardInstancedMesh.material as import("three").MeshStandardMaterial;

    if (visualMode === "cutmap") {
      mat.map = null;
      mat.bumpMap = null;
      mat.roughness = 0.82;
      mat.metalness = 0.02;
      mat.needsUpdate = true;
      const wholeCol = new THREE.Color(0x529a76);
      const cutCol = new THREE.Color(0xd96b27);
      const tmp = new THREE.Color();
      for (let i = 0; i < boardMetaList.length; i++) {
        const meta = boardMetaList[i]!;
        tmp.copy(meta.cut ? cutCol : wholeCol);
        const shade = 0.95 + seededRand(meta.seed * 7.3) * 0.1;
        tmp.multiplyScalar(shade);
        boardInstancedMesh.setColorAt(i, tmp);
      }
    } else {
      const tex = createDeckBoardTextures(THREE, deckFinish);
      mat.map = tex.map;
      mat.bumpMap = tex.bumpMap;
      mat.bumpScale = 0.005;
      mat.roughness = deckFinish === "composite" ? 0.64 : 0.56;
      mat.metalness = 0.02;
      mat.needsUpdate = true;
      const tmp = new THREE.Color();
      for (let i = 0; i < boardMetaList.length; i++) {
        const meta = boardMetaList[i]!;
        const v = 0.94 + seededRand(meta.seed * 5.9) * 0.12;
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
    autoHideSides = [];

    const { L, W, scale, deckTopY } = getDeckScale();
    const boardH = 0.028;
    const tapeH = includeJoistTape ? 0.004 : 0;
    const joistH = 0.175;
    const joistT = 0.042;
    const beamH = 0.21;
    const beamPlyT = 0.042;
    const pierH = 0.11;
    const soilH = 0.06;

    const boardBottomY = deckTopY - boardH;
    const joistTopY = boardBottomY - tapeH;
    const joistBottomY = joistTopY - joistH;
    const beamTopY = joistBottomY;
    const beamBottomY = Math.max(soilH + pierH + 0.08, beamTopY - beamH);
    const postBottomY = soilH + pierH;
    const postH = Math.max(0.08, beamBottomY - postBottomY);

    const ptMap = createPtTimberTexture(THREE);
    const pierMap = createConcretePierTexture(THREE);

    const soilMat = new THREE.MeshStandardMaterial({ color: 0x4c5443, roughness: 0.96 });
    const pierMat = new THREE.MeshStandardMaterial({ map: pierMap, roughness: 0.88 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.36, metalness: 0.72 });
    const ptMat = new THREE.MeshStandardMaterial({ map: ptMap, roughness: 0.78 });
    const beamMat = new THREE.MeshStandardMaterial({ map: ptMap, color: 0xe8d9be, roughness: 0.8 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.42, metalness: 0.08 });
    const fasciaMat = new THREE.MeshStandardMaterial({
      color: deckFinish === "composite" ? 0x676b70 : deckFinish === "pine" ? 0x9f8150 : 0x8d5232,
      roughness: 0.64,
    });
    const railWoodMat = new THREE.MeshStandardMaterial({
      color: deckFinish === "composite" ? 0x3b3f44 : 0x9c653e,
      roughness: 0.62,
    });
    const balusterMat = new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.44, metalness: 0.48 });

    // Stepped front-right cutaway zone (+X, +Z) revealing joists, butyl tape, beams, posts & piers
    const cutBoardX = cutawayEnabled ? Math.min(L * 0.46, Math.max(0.85, L * 0.38)) : 0;
    const cutBoardZ = cutawayEnabled ? Math.min(W * 0.48, Math.max(0.75, W * 0.4)) : 0;

    // 1. Subtle compacted lawn/grade base pad
    const grade = new THREE.Mesh(new THREE.BoxGeometry(L + 0.34, soilH, W + 0.34), soilMat);
    grade.position.y = soilH / 2;
    grade.receiveShadow = true;
    dioramaRoot.add(grade);

    // 2. Substructure: Piers, Post Bases, 4x4 Posts, Doubled Support Beams, Ledger, Joists, Hangers & Butyl Tape
    if (includeFraming) {
      const postW = 0.092;
      const pierR = 0.135;

      // Piers, steel post bases, and vertical 4x4 posts
      const pierGeo = new THREE.CylinderGeometry(pierR, pierR * 1.06, pierH, 20);
      const baseGeo = new THREE.BoxGeometry(postW + 0.022, 0.036, postW + 0.022);
      const postGeo = new THREE.BoxGeometry(postW, postH, postW);

      for (const byMm of framingSummary.beamPositionsCrossMm) {
        const bz = (byMm / 1000) * scale - W / 2;
        for (const pxMm of framingSummary.postPositionsRunMm) {
          const px = (pxMm / 1000) * scale - L / 2;

          const pier = new THREE.Mesh(pierGeo, pierMat);
          pier.position.set(px, soilH + pierH / 2, bz);
          pier.castShadow = true;
          pier.receiveShadow = true;
          dioramaRoot.add(pier);

          const bracket = new THREE.Mesh(baseGeo, steelMat);
          bracket.position.set(px, postBottomY + 0.018, bz);
          dioramaRoot.add(bracket);

          const post = new THREE.Mesh(postGeo, ptMat);
          post.position.set(px, postBottomY + postH / 2, bz);
          post.castShadow = true;
          post.receiveShadow = true;
          dioramaRoot.add(post);
        }

        // Doubled 2x10 support beam (2 plies side-by-side)
        for (const plyOff of [-beamPlyT / 2 - 0.002, beamPlyT / 2 + 0.002]) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(L - 0.04, beamH, beamPlyT), beamMat);
          beam.position.set(0, beamBottomY + beamH / 2, bz + plyOff);
          beam.castShadow = true;
          beam.receiveShadow = true;
          dioramaRoot.add(beam);
        }

        // Butyl tape along beam top
        if (includeJoistTape) {
          const beamTape = new THREE.Mesh(new THREE.BoxGeometry(L - 0.04, tapeH, beamPlyT * 2 + 0.01), tapeMat);
          beamTape.position.set(0, beamTopY + tapeH / 2, bz);
          dioramaRoot.add(beamTape);
        }
      }

      // House ledger board + aluminum Z-flashing + clean architectural house wall stub (-Z)
      if (framingSummary.attachedToHouse) {
        const ledger = new THREE.Mesh(new THREE.BoxGeometry(L, joistH, joistT), ptMat);
        ledger.position.set(0, joistBottomY + joistH / 2, -W / 2 + joistT / 2);
        ledger.castShadow = true;
        dioramaRoot.add(ledger);

        const flash = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, 0.014, joistT + 0.02), steelMat);
        flash.position.set(0, joistTopY + 0.004, -W / 2 + joistT / 2);
        dioramaRoot.add(flash);

        // Architectural house backdrop wall (auto-hides if user orbits behind house)
        const wallGroup = new THREE.Group();
        const wallH = deckTopY + 0.85;
        const wallMat = new THREE.MeshStandardMaterial({
          color: 0xe9e6df,
          roughness: 0.88,
          transparent: true,
          opacity: 1,
        });
        const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(L + 0.28, wallH, 0.14), wallMat);
        wallMesh.position.set(0, soilH + wallH / 2, -W / 2 - 0.08);
        wallMesh.receiveShadow = true;
        wallMesh.castShadow = true;
        wallGroup.add(wallMesh);

        // Sliding patio door frame accent on house wall for immediate scale
        const doorW = Math.min(L * 0.45, 1.8);
        const doorH = Math.min(0.72, wallH - deckTopY - 0.06);
        if (doorH > 0.25) {
          const frameMat = new THREE.MeshStandardMaterial({
            color: 0x2e3136,
            roughness: 0.45,
            transparent: true,
            opacity: 1,
          });
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0x9cb4c7,
            roughness: 0.18,
            metalness: 0.15,
            transparent: true,
            opacity: 0.72,
          });
          const frame = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.03), frameMat);
          frame.position.set(-L * 0.12, deckTopY + doorH / 2 + 0.04, -W / 2 - 0.008);
          wallGroup.add(frame);

          const pane = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.09, doorH - 0.09, 0.035), glassMat);
          pane.position.set(-L * 0.12, deckTopY + doorH / 2 + 0.04, -W / 2 - 0.005);
          wallGroup.add(pane);
          autoHideSides.push({ group: wallGroup, nx: 0, nz: -1, materials: [wallMat, frameMat, glassMat] });
        } else {
          autoHideSides.push({ group: wallGroup, nx: 0, nz: -1, materials: [wallMat] });
        }
        dioramaRoot.add(wallGroup);
      } else {
        // Freestanding back rim joist
        const backRim = new THREE.Mesh(new THREE.BoxGeometry(L, joistH, joistT), ptMat);
        backRim.position.set(0, joistBottomY + joistH / 2, -W / 2 + joistT / 2);
        backRim.castShadow = true;
        dioramaRoot.add(backRim);
      }

      // Front rim joist (trimmed back slightly only when cutaway exposes joist ends)
      const frontRimLen = cutawayEnabled ? Math.max(0.4, L - cutBoardX * 0.55) : L;
      const frontRim = new THREE.Mesh(new THREE.BoxGeometry(frontRimLen, joistH, joistT), ptMat);
      frontRim.position.set(
        cutawayEnabled ? -L / 2 + frontRimLen / 2 : 0,
        joistBottomY + joistH / 2,
        W / 2 - joistT / 2,
      );
      frontRim.castShadow = true;
      dioramaRoot.add(frontRim);

      // Perpendicular joists + galvanized joist hangers + matte-black butyl joist tape strips
      const joistSpan = W - joistT * 2;
      const joistGeo = new THREE.BoxGeometry(joistT, joistH, joistSpan);
      const tapeGeo = new THREE.BoxGeometry(joistT + 0.006, tapeH, joistSpan);
      const hangerGeo = new THREE.BoxGeometry(joistT + 0.018, joistH * 0.72, 0.036);

      // Cap rendered joists cleanly at 36 max for giant decks while preserving spacing visually
      const step = joistPositionsMm.length > 36 ? Math.ceil(joistPositionsMm.length / 36) : 1;
      for (let i = 0; i < joistPositionsMm.length; i += step) {
        const jx = Math.max(-L / 2 + joistT / 2, Math.min(L / 2 - joistT / 2, (joistPositionsMm[i]! / 1000) * scale - L / 2));

        const joist = new THREE.Mesh(joistGeo, ptMat);
        joist.position.set(jx, joistBottomY + joistH / 2, 0);
        joist.castShadow = true;
        joist.receiveShadow = true;
        dioramaRoot.add(joist);

        if (includeJoistTape) {
          const strip = new THREE.Mesh(tapeGeo, tapeMat);
          strip.position.set(jx, joistTopY + tapeH / 2, 0);
          dioramaRoot.add(strip);
        }

        // Joist hanger at ledger (-Z)
        const hBack = new THREE.Mesh(hangerGeo, steelMat);
        hBack.position.set(jx, joistBottomY + joistH * 0.36, -W / 2 + joistT + 0.018);
        dioramaRoot.add(hBack);
      }

      // Perimeter fascia trim boards covering outer rim joists
      if (includeFascia) {
        const fasciaT = 0.022;
        const fasciaH = joistH + boardH + 0.015;
        const fasciaY = joistBottomY + fasciaH / 2 - 0.006;

        // Left fascia (-X)
        const leftFascia = new THREE.Mesh(new THREE.BoxGeometry(fasciaT, fasciaH, W + fasciaT), fasciaMat);
        leftFascia.position.set(-L / 2 - fasciaT / 2, fasciaY, 0);
        leftFascia.castShadow = true;
        dioramaRoot.add(leftFascia);

        // Front fascia (+Z, stops before cutaway corner)
        const frontFasciaLen = cutawayEnabled ? Math.max(0.3, L - cutBoardX * 0.65) : L + fasciaT * 2;
        const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(frontFasciaLen, fasciaH, fasciaT), fasciaMat);
        frontFascia.position.set(
          cutawayEnabled ? -L / 2 - fasciaT + frontFasciaLen / 2 : 0,
          fasciaY,
          W / 2 + fasciaT / 2,
        );
        frontFascia.castShadow = true;
        dioramaRoot.add(frontFascia);

        // Right fascia (+X, stops before cutaway corner)
        const rightFasciaLen = cutawayEnabled ? Math.max(0.3, W - cutBoardZ * 0.72) : W + fasciaT;
        const rightFascia = new THREE.Mesh(new THREE.BoxGeometry(fasciaT, fasciaH, rightFasciaLen), fasciaMat);
        rightFascia.position.set(
          L / 2 + fasciaT / 2,
          fasciaY,
          cutawayEnabled ? -W / 2 + rightFasciaLen / 2 : 0,
        );
        rightFascia.castShadow = true;
        dioramaRoot.add(rightFascia);
      }
    }

    // 3. Decking boards rendered via a single InstancedMesh with anti-tiling shader
    const gapM = Math.max(0.003, (gapMm / 1000) * scale);
    const activeBoards: Array<{
      cx: number;
      cz: number;
      len: number;
      wid: number;
      cut: boolean;
      seed: number;
    }> = [];

    for (let idx = 0; idx < placements.length; idx++) {
      const p = placements[idx]!;
      let x0 = (p.xMm / 1000) * scale - L / 2;
      let x1 = ((p.xMm + p.lengthMm) / 1000) * scale - L / 2;
      const z0 = (p.yMm / 1000) * scale - W / 2;
      const z1 = ((p.yMm + p.widthMm) / 1000) * scale - W / 2;
      const cz = (z0 + z1) / 2;

      // Stepped cutaway trimming at front-right corner (+X, +Z) so joists & butyl tape shine underneath!
      if (cutawayEnabled && cz > W / 2 - cutBoardZ) {
        const rowDepthFrac = (cz - (W / 2 - cutBoardZ)) / Math.max(0.01, cutBoardZ);
        // Create an organic architectural stair-step across the exposed boards
        const stepTrim = cutBoardX * (0.45 + 0.55 * Math.ceil(rowDepthFrac * 4) / 4);
        const maxX = L / 2 - stepTrim;
        if (x0 >= maxX - 0.04) continue;
        x1 = Math.min(x1, maxX);
      }

      const len = Math.max(0.03, x1 - x0 - gapM * 0.5);
      const wid = Math.max(0.02, z1 - z0);
      if (len < 0.03) continue;

      activeBoards.push({
        cx: (x0 + x1) / 2,
        cz,
        len,
        wid,
        cut: p.cut,
        seed: idx + 1,
      });
    }

    if (activeBoards.length > 0) {
      const unitGeom = createBeveledBoardUnitBox(THREE);
      const uvShifts = new Float32Array(activeBoards.length * 3);
      for (let i = 0; i < activeBoards.length; i++) {
        uvShifts[i * 3] = seededRand(i * 3.17 + 1.1);
        uvShifts[i * 3 + 1] = seededRand(i * 5.23 + 2.3);
        uvShifts[i * 3 + 2] = seededRand(i * 7.41 + 3.7) > 0.5 ? 1.0 : 0.0;
      }
      unitGeom.setAttribute("aUvShift", new THREE.InstancedBufferAttribute(uvShifts, 3));

      const boardMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.56,
        metalness: 0.02,
      });
      boardMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>\nattribute vec3 aUvShift;\nvarying vec3 vUvShift;`,
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>\nvUvShift = aUvShift;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vUvShift;`)
          .replace(
            "#include <map_fragment>",
            `#ifdef USE_MAP
              vec2 rUv = vUvShift.z > 0.5 ? vec2(1.0 - vMapUv.x, 1.0 - vMapUv.y) : vMapUv;
              vec4 sampledDiffuseColor = texture2D( map, rUv + vUvShift.xy );
              diffuseColor *= sampledDiffuseColor;
            #endif`,
          );
      };

      const inst = new THREE.InstancedMesh(unitGeom, boardMat, activeBoards.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      boardMetaList = [];
      for (let i = 0; i < activeBoards.length; i++) {
        const b = activeBoards[i]!;
        dummy.position.set(b.cx, boardBottomY + boardH / 2, b.cz);
        dummy.rotation.set(
          (seededRand(b.seed * 9.1) - 0.5) * 0.003,
          0,
          (seededRand(b.seed * 11.3) - 0.5) * 0.002,
        );
        dummy.scale.set(b.len, boardH, b.wid);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        boardMetaList.push({ cut: b.cut, seed: b.seed });
      }
      inst.instanceMatrix.needsUpdate = true;
      boardInstancedMesh = inst;
      dioramaRoot.add(inst);
      applyBoardVisualMode();
    }

    // 4. Optional Guardrail Assembly with smart camera-facing auto-hide
    if (includeRailing) {
      const railH = 0.92 * Math.max(scale, 0.78);
      const sidesCount = framingSummary.railingSides || 3;

      const addRailingSegment = (
        x0: number,
        z0: number,
        x1: number,
        z1: number,
        nx: number,
        nz: number,
      ) => {
        const segLen = Math.hypot(x1 - x0, z1 - z0);
        if (segLen < 0.25) return;
        const grp = new THREE.Group();
        const rMat = railWoodMat.clone();
        rMat.transparent = true;
        const bMat = balusterMat.clone();
        bMat.transparent = true;

        const postsN = Math.max(2, Math.ceil(segLen / 1.55) + 1);
        const postGeo = new THREE.BoxGeometry(0.075, railH + 0.04, 0.075);
        for (let i = 0; i < postsN; i++) {
          const t = i / (postsN - 1);
          const pm = new THREE.Mesh(postGeo, rMat);
          pm.position.set(x0 + (x1 - x0) * t, deckTopY + railH / 2, z0 + (z1 - z0) * t);
          pm.castShadow = true;
          grp.add(pm);
        }

        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        const topRail = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? segLen : 0.082, 0.042, alongX ? 0.082 : segLen),
          rMat,
        );
        topRail.position.set((x0 + x1) / 2, deckTopY + railH, (z0 + z1) / 2);
        topRail.castShadow = true;
        grp.add(topRail);

        const botRail = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? segLen : 0.056, 0.036, alongX ? 0.056 : segLen),
          rMat,
        );
        botRail.position.set((x0 + x1) / 2, deckTopY + 0.095, (z0 + z1) / 2);
        grp.add(botRail);

        const balN = Math.max(2, Math.floor(segLen / 0.125));
        const balGeo = new THREE.BoxGeometry(0.018, railH - 0.12, 0.018);
        for (let j = 1; j < balN; j++) {
          const t = j / balN;
          const bm = new THREE.Mesh(balGeo, bMat);
          bm.position.set(x0 + (x1 - x0) * t, deckTopY + 0.095 + (railH - 0.12) / 2, z0 + (z1 - z0) * t);
          grp.add(bm);
        }

        dioramaRoot!.add(grp);
        autoHideSides.push({ group: grp, nx, nz, materials: [rMat, bMat] });
      };

      const inset = 0.04;
      // Front edge (+Z)
      if (sidesCount >= 1) {
        addRailingSegment(-L / 2 + inset, W / 2 - inset, L / 2 - inset, W / 2 - inset, 0, 1);
      }
      // Left edge (-X)
      if (sidesCount >= 2) {
        addRailingSegment(-L / 2 + inset, -W / 2 + inset, -L / 2 + inset, W / 2 - inset, -1, 0);
      }
      // Right edge (+X)
      if (sidesCount >= 3) {
        addRailingSegment(L / 2 - inset, -W / 2 + inset, L / 2 - inset, W / 2 - inset, 1, 0);
      }
      // Back edge (-Z, freestanding only)
      if (sidesCount >= 4 && !framingSummary.attachedToHouse) {
        addRailingSegment(-L / 2 + inset, -W / 2 + inset, L / 2 - inset, -W / 2 + inset, 0, -1);
      }
    }
  }

  function updateAutoHideSides(dt: number, instant = false) {
    if (!camera || !controls || autoHideSides.length === 0) return;
    const vx = camera.position.x - controls.target.x;
    const vz = camera.position.z - controls.target.z;
    const len = Math.hypot(vx, vz) || 1;
    const dx = vx / len;
    const dz = vz / len;
    const isTop = camera.position.y - controls.target.y > len * 2.1;

    for (const side of autoHideSides) {
      const dot = side.nx * dx + side.nz * dz;
      const shouldHide = !isTop && dot > 0.2;
      const targetOp = shouldHide ? 0 : 1;
      for (const m of side.materials) {
        const maxOp = m.color.getHex() === 0x9cb4c7 ? 0.72 : 1;
        const desired = targetOp * maxOp;
        m.opacity = instant ? desired : m.opacity + (desired - m.opacity) * Math.min(1, dt * 11);
      }
      side.group.visible = side.materials[0]!.opacity > 0.04;
    }
  }

  function computeCameraGoal(preset: "cutaway" | "top") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { L, W, deckTopY } = getDeckScale();
    const diag = Math.hypot(L, W);
    const totalH = deckTopY + (includeRailing || framingSummary.attachedToHouse ? 0.92 : 0.15);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "top") {
      const fov = 22;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distZ = (W * 1.24) / (2 * Math.tan(vFovRad / 2));
      const distX = (L * 1.24) / (2 * Math.tan(hFovRad / 2));
      const h = Math.max(distX, distZ, 3.6);
      return {
        pos: new THREE.Vector3(0, h, 0.002),
        target: new THREE.Vector3(0, deckTopY * 0.5, 0),
        fov,
      };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = diag * 0.42 + totalH * 0.95 + 0.2;
    const horizExtent = diag * 1.04 + 0.35;
    const distV = (vertExtent * 1.24) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.18) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 3.0);
    const dir = new THREE.Vector3(0.76, 0.54, 0.78).normalize();
    const target = new THREE.Vector3(0, deckTopY * 0.55, 0);
    return {
      pos: target.clone().addScaledVector(dir, dist),
      target,
      fov,
    };
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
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
      updateAutoHideSides(1, true);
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
      keyLight.position.set(6, 9.5, 6.4);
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
      controls.minDistance = 1.4;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.addEventListener("start", () => {
        camAnimActive = false;
      });

      buildDiorama();
      flyToPreset("cutaway", true);

      resizeObserver = new ResizeObserver(() => {
        if (!containerEl || !renderer || !camera) return;
        const cw = Math.max(260, containerEl.clientWidth);
        const ch = Math.max(280, containerEl.clientHeight);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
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
        updateAutoHideSides(dt, false);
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

  // Rebuild geometry when dimensions or framing change
  $effect(() => {
    void runLengthMm;
    void crossWidthMm;
    void gapMm;
    void placements;
    void joistPositionsMm;
    void framingSummary;
    void includeFraming;
    void includeJoistTape;
    void includeFascia;
    void includeRailing;
    void cutawayEnabled;

    if (threeMod && dioramaRoot && !disposed) {
      buildDiorama();
      flyToPreset(cameraPreset, true);
    }
  });

  // Fast instant material/color update when switching Realism <-> Cut Map or finish swatch
  $effect(() => {
    void visualMode;
    void deckFinish;
    if (threeMod && boardInstancedMesh && !disposed) {
      applyBoardVisualMode();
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
  <!-- Top Studio Toolbar (canonical tokens, zero mobile collisions) -->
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
        Top View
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

      {#if visualMode === "realism"}
        <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
          {#each [
            { id: "cedar", label: "Cedar", bg: "#a4663e" },
            { id: "pine", label: "Treated Pine", bg: "#b09262" },
            { id: "composite", label: "Composite Slate", bg: "#6e7276" },
          ] as sw (sw.id)}
            <button
              type="button"
              style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
              class="rounded-full border transition-transform {deckFinish === sw.id
                ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
                : 'border-black/25 opacity-85 hover:opacity-100'}"
              title={sw.label}
              aria-label={`Deck finish: ${sw.label}`}
              onclick={() => (deckFinish = sw.id as DeckFinish)}
            ></button>
          {/each}
        </div>
      {/if}

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle stepped deck & joist cutaway"
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {cutawayEnabled
          ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Layers class="h-3.5 w-3.5" />
        Cutaway: {cutawayEnabled ? "On" : "Off"}
      </button>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => void handleExportGlb()}
        title="Export interactive 3D deck model as .GLB"
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-brass)]"
      >
        <Download class="h-3 w-3 text-[var(--accent-brass)]" />
        {ui.exportGlb}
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
      aria-label="Interactive 3D architectural deck cutaway model"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D deck cutaway…
        </span>
      </div>
    {/if}

    {#if webglError}
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--bg-surface)] p-6 text-center">
        <p class="text-sm font-semibold text-[var(--text-primary)]">3D WebGL preview unavailable</p>
        <p class="max-w-sm text-xs text-[var(--text-secondary)]">{webglError}</p>
      </div>
    {/if}

    <!-- Bottom Legend Overlay -->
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
            <span class="h-2.5 w-2.5 rounded-xs bg-[#a4663e]"></span>
            Decking
          </span>
          {#if includeFraming}
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2.5 w-2.5 rounded-xs bg-[#b89b6a]"></span>
              Joists &amp; Beams
            </span>
            {#if includeJoistTape}
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs border border-white/35 bg-[#1d1f22]"></span>
                Butyl Tape
              </span>
            {/if}
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2.5 w-2.5 rounded-xs border border-black/20 bg-[#9d9b96]"></span>
              Piers ({framingSummary.pierCount})
            </span>
          {/if}
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs sm:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
