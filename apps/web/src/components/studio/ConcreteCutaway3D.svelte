<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Download, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import { getUiStrings, type ConcreteShape } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { exportObject3DToGlb } from "../../lib/glb-export";
  import { prefersReducedMotion } from "../../lib/three-studio";

  let {
    shape = "slab",
    lengthMm,
    widthMm,
    thicknessMm,
    diameterMm = 300,
    depthMm = 1000,
    stepCount = 4,
    stepRunMm = 280,
    stepRiseMm = 180,
    landingDepthMm = 900,
    quantity = 1,
    includeSubBase = true,
    includeVaporBarrier = true,
    includeInsulation = false,
    insulationThicknessMm = 50,
    includeRebar = true,
    rebarSpacingMm = 450,
    includeFormwork = true,
    includeControlJoints = true,
    controlJointSpacingMm = 3000,
  }: {
    shape?: ConcreteShape;
    lengthMm: number;
    widthMm: number;
    thicknessMm: number;
    diameterMm?: number;
    depthMm?: number;
    stepCount?: number;
    stepRunMm?: number;
    stepRiseMm?: number;
    landingDepthMm?: number;
    quantity?: number;
    includeSubBase?: boolean;
    includeVaporBarrier?: boolean;
    includeInsulation?: boolean;
    insulationThicknessMm?: number;
    includeRebar?: boolean;
    rebarSpacingMm?: number;
    includeFormwork?: boolean;
    includeControlJoints?: boolean;
    controlJointSpacingMm?: number;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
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

  function createConcreteTextures(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#b5b4ae";
    ctx.fillRect(0, 0, 512, 512);

    const b = document.createElement("canvas");
    b.width = 512;
    b.height = 512;
    const bctx = b.getContext("2d")!;
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, 512, 512);

    // Subtle broom finish streaks
    for (let y = 0; y < 512; y += 2) {
      const v = 175 + Math.floor(seededRand(y * 1.91) * 14);
      ctx.fillStyle = `rgba(${v},${v - 1},${v - 3},0.22)`;
      ctx.fillRect(0, y, 512, 1);
    }

    // Aggregate speckles & pores
    for (let i = 0; i < 6500; i++) {
      const x = seededRand(i * 1.13) * 512;
      const y = seededRand(i * 2.71) * 512;
      const r = 0.6 + seededRand(i * 3.17) * 2.2;
      const shade = 148 + Math.floor(seededRand(i * 4.31) * 54);
      ctx.fillStyle = `rgba(${shade},${shade - 1},${shade - 4},0.55)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bv = 92 + Math.floor(seededRand(i * 4.31) * 72);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, r, r);
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2);

    cachedTextures.push(map, bumpMap);
    return { map, bumpMap };
  }

  function createGravelTextures(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#6c675e";
    ctx.fillRect(0, 0, 256, 256);

    const b = document.createElement("canvas");
    b.width = 256;
    b.height = 256;
    const bctx = b.getContext("2d")!;
    bctx.fillStyle = "#505050";
    bctx.fillRect(0, 0, 256, 256);

    const stones = ["#8f897e", "#767168", "#a49f94", "#5c5850", "#b3aea2", "#676158"];
    for (let i = 0; i < 2400; i++) {
      const x = seededRand(i * 2.31) * 256;
      const y = seededRand(i * 3.79) * 256;
      const rx = 2.2 + seededRand(i * 5.11) * 5.0;
      const ry = 1.8 + seededRand(i * 6.41) * 4.2;
      const rot = seededRand(i * 7.13) * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = stones[Math.floor(seededRand(i * 8.17) * stones.length)]!;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const bv = 110 + Math.floor(seededRand(i * 9.07) * 135);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.beginPath();
      bctx.arc(x, y, rx * 0.7, 0, Math.PI * 2);
      bctx.fill();
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(3, 3);

    cachedTextures.push(map, bumpMap);
    return { map, bumpMap };
  }

  function createFormTimberTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#cfa56d";
    ctx.fillRect(0, 0, 512, 128);

    for (let y = 0; y < 128; y++) {
      const wave = Math.sin(y * 0.25) * 8 + (seededRand(y * 4.1) - 0.5) * 14;
      const r = Math.min(255, Math.max(0, 204 + Math.round(wave)));
      const g = Math.min(255, Math.max(0, 160 + Math.round(wave * 0.85)));
      const bl = Math.min(255, Math.max(0, 102 + Math.round(wave * 0.65)));
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.fillRect(0, y, 512, 1);
    }

    // Subtle pine knots
    for (let k = 0; k < 4; k++) {
      const kx = 50 + seededRand(k * 13.7) * 412;
      const ky = 24 + seededRand(k * 9.3) * 80;
      ctx.fillStyle = "rgba(116,74,34,0.36)";
      ctx.beginPath();
      ctx.ellipse(kx, ky, 14, 5, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    cachedTextures.push(map);
    return map;
  }

  function createXpsTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#e8928e";
    ctx.fillRect(0, 0, 256, 256);

    // Subtle extruded foam cells & panel grid lines
    for (let i = 0; i < 1200; i++) {
      const x = seededRand(i * 1.7) * 256;
      const y = seededRand(i * 3.1) * 256;
      ctx.fillStyle = seededRand(i * 4.9) > 0.5 ? "rgba(255,220,218,0.22)" : "rgba(180,92,88,0.16)";
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = "rgba(148,68,64,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 126);
    ctx.strokeRect(1, 129, 254, 126);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    cachedTextures.push(map);
    return map;
  }

  function createSonotubeTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#b89062";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(92,62,32,0.34)";
    ctx.lineWidth = 3;
    for (let i = -256; i < 512; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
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

  function makeNotchedShape(
    THREE: typeof import("three"),
    L: number,
    W: number,
    cutX: number,
    cutZ: number,
  ): import("three").Shape {
    const hw = L / 2;
    const hd = W / 2;
    const s = new THREE.Shape();
    // Shape sits in XY and is rotatedX(-PI/2) so shape +Y maps to -Z, shape -Y maps to +Z.
    // Front-right cutaway corner in 3D is (+X, +Z), which corresponds to (+hw, -hd) in 2D shape coords.
    if (cutX <= 0.01 || cutZ <= 0.01) {
      s.moveTo(-hw, -hd);
      s.lineTo(hw, -hd);
      s.lineTo(hw, hd);
      s.lineTo(-hw, hd);
      s.closePath();
      return s;
    }
    const nx = Math.max(-hw + 0.15, hw - cutX);
    const ny = Math.min(hd - 0.15, -hd + cutZ);
    s.moveTo(-hw, -hd);
    s.lineTo(nx, -hd);
    s.lineTo(nx, ny);
    s.lineTo(hw, ny);
    s.lineTo(hw, hd);
    s.lineTo(-hw, hd);
    s.closePath();
    return s;
  }

  function extrudeLayer(
    THREE: typeof import("three"),
    L: number,
    W: number,
    height: number,
    cutX: number,
    cutZ: number,
    material: import("three").Material,
    yBottom: number,
  ): import("three").Mesh {
    const shape2d = makeNotchedShape(THREE, L, W, cutX, cutZ);
    const geom = new THREE.ExtrudeGeometry(shape2d, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geom.rotateX(-Math.PI / 2);
    // Normalize UVs in meters so textures scale naturally across slabs
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + L / 2) * 0.45, (pos.getZ(i) + W / 2) * 0.45);
      }
      uv.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.y = yBottom;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function getSceneBounds(): { spanX: number; spanZ: number; heightY: number } {
    if (shape === "column") {
      const shown = Math.min(Math.max(1, quantity), 8);
      const d = Math.max(0.15, Math.min(1.2, diameterMm / 1000));
      const h = Math.max(0.35, Math.min(2.2, depthMm / 1000));
      const cols = Math.min(4, shown);
      const rows = Math.ceil(shown / 4);
      const pitch = d * 1.9 + 0.18;
      return { spanX: cols * pitch + 0.5, spanZ: rows * pitch + 0.5, heightY: h + 0.35 };
    }
    if (shape === "steps") {
      const w = Math.max(0.6, Math.min(5, widthMm / 1000));
      const totalRun = (stepCount * stepRunMm + landingDepthMm) / 1000;
      const totalRise = (stepCount * stepRiseMm) / 1000;
      return { spanX: Math.max(1.2, totalRun + 0.6), spanZ: w + 0.6, heightY: totalRise + 0.35 };
    }
    // slab or footing (clamp very long footings visually for readable proportion while preserving true aspect up to 6:1)
    const rawL = Math.max(0.4, lengthMm / 1000);
    const rawW = Math.max(0.3, widthMm / 1000);
    const maxDim = Math.max(rawL, rawW);
    const scaleDown = maxDim > 7 ? 7 / maxDim : 1;
    return {
      spanX: Math.max(1.2, rawL * scaleDown),
      spanZ: Math.max(0.65, rawW * scaleDown),
      heightY: Math.max(0.55, (thicknessMm / 1000) * scaleDown + 0.45),
    };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();

    const concreteTex = createConcreteTextures(THREE);
    const gravelTex = createGravelTextures(THREE);
    const timberMap = createFormTimberTexture(THREE);
    const xpsMap = createXpsTexture(THREE);

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex.map,
      bumpMap: concreteTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.86,
      metalness: 0.02,
    });
    const gravelMat = new THREE.MeshStandardMaterial({
      map: gravelTex.map,
      bumpMap: gravelTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.96,
      metalness: 0.0,
    });
    const soilMat = new THREE.MeshStandardMaterial({
      color: 0x4b4036,
      roughness: 0.98,
      metalness: 0.0,
    });
    const vaporMat = new THREE.MeshStandardMaterial({
      color: 0x3b76a8,
      roughness: 0.34,
      metalness: 0.06,
    });
    const xpsMat = new THREE.MeshStandardMaterial({
      map: xpsMap,
      roughness: 0.72,
      metalness: 0.02,
    });
    const rebarMat = new THREE.MeshStandardMaterial({
      color: 0x4b5058,
      roughness: 0.44,
      metalness: 0.66,
    });
    const chairMat = new THREE.MeshStandardMaterial({
      color: 0x262626,
      roughness: 0.7,
      metalness: 0.1,
    });
    const formMat = new THREE.MeshStandardMaterial({
      map: timberMap,
      roughness: 0.76,
      metalness: 0.02,
    });
    const stakeMat = new THREE.MeshStandardMaterial({
      color: 0xa67c4c,
      roughness: 0.82,
      metalness: 0.02,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x4e4d49,
      roughness: 0.95,
    });

    if (shape === "slab" || shape === "footing") {
      const rawL = Math.max(0.6, lengthMm / 1000);
      const rawW = Math.max(0.35, widthMm / 1000);
      const maxDim = Math.max(rawL, rawW);
      const visScale = maxDim > 7 ? 7 / maxDim : 1;
      const L = rawL * visScale;
      const W = rawW * visScale;
      // Exaggerate vertical layer thickness slightly on very large slabs so cutaway layers remain crisp and legible
      const minReadableSlab = Math.max(0.095, Math.min(0.28, (thicknessMm / 1000) * Math.max(visScale, 0.75)));
      const soilH = 0.065;
      const gravelH = includeSubBase ? 0.095 : 0;
      const vaporH = shape === "slab" && includeVaporBarrier ? 0.008 : 0;
      const xpsH = shape === "slab" && includeInsulation ? Math.max(0.036, Math.min(0.08, (insulationThicknessMm / 1000) * 0.9)) : 0;
      const slabH = minReadableSlab;

      // Stepped cutaway sizes at front-right corner (+X, +Z)
      const cutBaseX = cutawayEnabled ? Math.min(L * 0.44, Math.max(0.45, L * 0.36)) : 0;
      const cutBaseZ = cutawayEnabled ? Math.min(W * 0.44, Math.max(0.32, W * 0.36)) : 0;

      // 0. Compacted subgrade soil base (full footprint + 6 cm apron)
      const soilMesh = new THREE.Mesh(
        new THREE.BoxGeometry(L + 0.14, soilH, W + 0.14),
        soilMat,
      );
      soilMesh.position.y = soilH / 2;
      soilMesh.castShadow = true;
      soilMesh.receiveShadow = true;
      dioramaRoot.add(soilMesh);

      let curY = soilH;

      // 1. Compacted crushed gravel sub-base (sticks out furthest at cutaway corner)
      if (includeSubBase) {
        const gravelMesh = extrudeLayer(THREE, L + 0.04, W + 0.04, gravelH, 0, 0, gravelMat, curY);
        dioramaRoot.add(gravelMesh);
        curY += gravelH;
      }

      // 2. Polyethylene vapor barrier (stepped back 22% of cut)
      if (shape === "slab" && includeVaporBarrier) {
        const vaporMesh = extrudeLayer(
          THREE,
          L,
          W,
          vaporH,
          cutBaseX * 0.28,
          cutBaseZ * 0.28,
          vaporMat,
          curY,
        );
        dioramaRoot.add(vaporMesh);
        curY += vaporH;
      }

      // 3. Rigid XPS foam insulation (stepped back 52% of cut)
      if (shape === "slab" && includeInsulation) {
        const xpsMesh = extrudeLayer(
          THREE,
          L,
          W,
          xpsH,
          cutBaseX * 0.56,
          cutBaseZ * 0.56,
          xpsMat,
          curY,
        );
        dioramaRoot.add(xpsMesh);
        curY += xpsH;
      }

      // 4. Steel rebar grid + chairs (exposed in the cutaway zone!)
      const rebarY = curY + Math.min(slabH * 0.48, 0.055);
      if (includeRebar) {
        const rebarR = 0.0085;
        const inset = 0.06;
        const spacingVis = Math.max(0.22, Math.min(0.6, (rebarSpacingMm / 1000) * Math.max(visScale, 0.65)));
        const rebarCutX = cutBaseX * 0.42;
        const rebarCutZ = cutBaseZ * 0.42;

        if (shape === "slab") {
          const nx = Math.max(2, Math.min(18, Math.floor((L - inset * 2) / spacingVis) + 1));
          const nz = Math.max(2, Math.min(18, Math.floor((W - inset * 2) / spacingVis) + 1));
          const barGeoX = new THREE.CylinderGeometry(rebarR, rebarR, 1, 8);
          barGeoX.rotateZ(Math.PI / 2);
          const barGeoZ = new THREE.CylinderGeometry(rebarR, rebarR, 1, 8);
          barGeoZ.rotateX(Math.PI / 2);

          // Bars running along X
          for (let iz = 0; iz < nz; iz++) {
            const z = -W / 2 + inset + ((W - inset * 2) * iz) / (nz - 1);
            const inFrontCut = cutawayEnabled && z > W / 2 - rebarCutZ;
            const endX = inFrontCut ? L / 2 - rebarCutX : L / 2 - inset;
            const startX = -L / 2 + inset;
            const len = endX - startX;
            if (len < 0.1) continue;
            const bar = new THREE.Mesh(barGeoX, rebarMat);
            bar.scale.set(len, 1, 1);
            bar.position.set((startX + endX) / 2, rebarY, z);
            bar.castShadow = true;
            dioramaRoot.add(bar);
          }

          // Bars running along Z
          for (let ix = 0; ix < nx; ix++) {
            const x = -L / 2 + inset + ((L - inset * 2) * ix) / (nx - 1);
            const inRightCut = cutawayEnabled && x > L / 2 - rebarCutX;
            const endZ = inRightCut ? W / 2 - rebarCutZ : W / 2 - inset;
            const startZ = -W / 2 + inset;
            const len = endZ - startZ;
            if (len < 0.1) continue;
            const bar = new THREE.Mesh(barGeoZ, rebarMat);
            bar.scale.set(1, 1, len);
            bar.position.set(x, rebarY + rebarR * 1.4, (startZ + endZ) / 2);
            bar.castShadow = true;
            dioramaRoot.add(bar);
          }

          // Rebar chairs under exposed cutaway intersections
          const chairH = Math.max(0.025, rebarY - curY);
          const chairGeo = new THREE.CylinderGeometry(0.012, 0.024, chairH, 6);
          for (let ix = 0; ix < nx; ix += 2) {
            for (let iz = 0; iz < nz; iz += 2) {
              const x = -L / 2 + inset + ((L - inset * 2) * ix) / (nx - 1);
              const z = -W / 2 + inset + ((W - inset * 2) * iz) / (nz - 1);
              if (cutawayEnabled && x > L / 2 - rebarCutX && z > W / 2 - rebarCutZ) continue;
              // Only place chairs where visible or along edges/cutaway to keep draw calls lean
              const nearCut = x > L / 2 - cutBaseX - 0.1 && z > W / 2 - cutBaseZ - 0.1;
              if (!nearCut) continue;
              const chair = new THREE.Mesh(chairGeo, chairMat);
              chair.position.set(x, curY + chairH / 2, z);
              dioramaRoot.add(chair);
            }
          }
        } else {
          // Footing: 2 continuous longitudinal rebar rods + transverse tie bars
          const barLen = L - inset * 2;
          const barGeo = new THREE.CylinderGeometry(rebarR * 1.15, rebarR * 1.15, barLen, 8);
          barGeo.rotateZ(Math.PI / 2);
          for (const zOff of [-W * 0.24, W * 0.24]) {
            const bar = new THREE.Mesh(barGeo, rebarMat);
            bar.position.set(0, rebarY, zOff);
            bar.castShadow = true;
            dioramaRoot.add(bar);
          }
          const tieCount = Math.max(3, Math.min(16, Math.floor(L / 0.45)));
          const tieGeo = new THREE.CylinderGeometry(rebarR * 0.8, rebarR * 0.8, W * 0.62, 6);
          tieGeo.rotateX(Math.PI / 2);
          for (let i = 0; i < tieCount; i++) {
            const x = -L / 2 + 0.12 + ((L - 0.24) * i) / (tieCount - 1);
            const tie = new THREE.Mesh(tieGeo, rebarMat);
            tie.position.set(x, rebarY + rebarR * 1.5, 0);
            dioramaRoot.add(tie);
          }
        }
      }

      // 5. Poured concrete slab (stepped back full cutBaseX/Z in cutaway mode)
      const slabMesh = extrudeLayer(
        THREE,
        L,
        W,
        slabH,
        cutBaseX,
        cutBaseZ,
        concreteMat,
        curY,
      );
      dioramaRoot.add(slabMesh);

      // 6. Saw-cut control joint grid lines on top of slab
      const slabTopY = curY + slabH;
      if (shape === "slab" && includeControlJoints) {
        const jSpacingVis = Math.max(0.55, (controlJointSpacingMm / 1000) * visScale);
        const cutsAlongW = Math.max(0, Math.ceil(L / jSpacingVis) - 1);
        const cutsAlongL = Math.max(0, Math.ceil(W / jSpacingVis) - 1);
        const jointW = 0.008;
        const jointH = 0.004;

        for (let i = 1; i <= cutsAlongW; i++) {
          const x = -L / 2 + (L * i) / (cutsAlongW + 1);
          const inRightCut = cutawayEnabled && x > L / 2 - cutBaseX;
          const endZ = inRightCut ? W / 2 - cutBaseZ : W / 2;
          const len = endZ - (-W / 2);
          if (len < 0.05) continue;
          const groove = new THREE.Mesh(new THREE.BoxGeometry(jointW, jointH, len), jointMat);
          groove.position.set(x, slabTopY + 0.001, (-W / 2 + endZ) / 2);
          dioramaRoot.add(groove);
        }

        for (let i = 1; i <= cutsAlongL; i++) {
          const z = -W / 2 + (W * i) / (cutsAlongL + 1);
          const inFrontCut = cutawayEnabled && z > W / 2 - cutBaseZ;
          const endX = inFrontCut ? L / 2 - cutBaseX : L / 2;
          const len = endX - (-L / 2);
          if (len < 0.05) continue;
          const groove = new THREE.Mesh(new THREE.BoxGeometry(len, jointH, jointW), jointMat);
          groove.position.set((-L / 2 + endX) / 2, slabTopY + 0.001, z);
          dioramaRoot.add(groove);
        }
      }

      // 7. Wooden perimeter formwork boards + wooden stakes (open on cutaway corner so layers shine!)
      if (includeFormwork) {
        const boardT = 0.038;
        const boardH = slabH + 0.024;
        const boardY = curY + boardH / 2 - 0.012;

        // Back board (-Z, full length)
        const backForm = new THREE.Mesh(new THREE.BoxGeometry(L + boardT * 2, boardH, boardT), formMat);
        backForm.position.set(0, boardY, -W / 2 - boardT / 2);
        backForm.castShadow = true;
        backForm.receiveShadow = true;
        dioramaRoot.add(backForm);

        // Left board (-X, full width)
        const leftForm = new THREE.Mesh(new THREE.BoxGeometry(boardT, boardH, W), formMat);
        leftForm.position.set(-L / 2 - boardT / 2, boardY, 0);
        leftForm.castShadow = true;
        leftForm.receiveShadow = true;
        dioramaRoot.add(leftForm);

        // Front board (+Z, stops before cutaway corner)
        const frontLen = cutawayEnabled ? Math.max(0.2, L - cutBaseX) : L + boardT * 2;
        const frontForm = new THREE.Mesh(new THREE.BoxGeometry(frontLen, boardH, boardT), formMat);
        frontForm.position.set(
          cutawayEnabled ? -L / 2 - boardT + frontLen / 2 : 0,
          boardY,
          W / 2 + boardT / 2,
        );
        frontForm.castShadow = true;
        frontForm.receiveShadow = true;
        dioramaRoot.add(frontForm);

        // Right board (+X, stops before cutaway corner)
        const rightLen = cutawayEnabled ? Math.max(0.2, W - cutBaseZ) : W;
        const rightForm = new THREE.Mesh(new THREE.BoxGeometry(boardT, boardH, rightLen), formMat);
        rightForm.position.set(
          L / 2 + boardT / 2,
          boardY,
          cutawayEnabled ? -W / 2 + rightLen / 2 : 0,
        );
        rightForm.castShadow = true;
        rightForm.receiveShadow = true;
        dioramaRoot.add(rightForm);

        // Wooden stakes spaced around outer perimeter
        const stakeGeo = new THREE.BoxGeometry(0.036, boardH + 0.14, 0.036);
        const addStake = (x: number, z: number) => {
          const stake = new THREE.Mesh(stakeGeo, stakeMat);
          stake.position.set(x, curY + (boardH + 0.14) / 2 - 0.08, z);
          stake.castShadow = true;
          dioramaRoot?.add(stake);
        };
        const stakeSpacing = Math.max(0.55, Math.min(1.1, L / 4));
        for (let x = -L / 2 + 0.18; x <= L / 2 - 0.12; x += stakeSpacing) {
          addStake(x, -W / 2 - boardT - 0.018);
          if (!cutawayEnabled || x < L / 2 - cutBaseX - 0.08) {
            addStake(x, W / 2 + boardT + 0.018);
          }
        }
        for (let z = -W / 2 + 0.2; z <= W / 2 - 0.14; z += stakeSpacing) {
          addStake(-L / 2 - boardT - 0.018, z);
          if (!cutawayEnabled || z < W / 2 - cutBaseZ - 0.08) {
            addStake(L / 2 + boardT + 0.018, z);
          }
        }
      }
    } else if (shape === "column") {
      // Concrete Sonotube piers with cutaway front pier showing vertical rebar cage
      const sonoMap = createSonotubeTexture(THREE);
      const sonoMat = new THREE.MeshStandardMaterial({
        map: sonoMap,
        roughness: 0.84,
        side: THREE.DoubleSide,
      });

      const shown = Math.min(Math.max(1, quantity), 8);
      const cols = Math.min(4, shown);
      const rows = Math.ceil(shown / 4);
      const r = Math.max(0.09, Math.min(0.45, diameterMm / 2000));
      const h = Math.max(0.4, Math.min(1.6, depthMm / 1000));
      const pitch = r * 3.8 + 0.22;
      const baseW = cols * pitch + 0.24;
      const baseD = rows * pitch + 0.24;

      // Ground earth plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(baseW, 0.07, baseD), soilMat);
      plinth.position.y = 0.035;
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      dioramaRoot.add(plinth);

      for (let i = 0; i < shown; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = (col - (cols - 1) / 2) * pitch;
        const cz = (row - (rows - 1) / 2) * pitch;

        // Gravel base pad under each pier
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.35, r * 1.45, 0.07, 24),
          gravelMat,
        );
        pad.position.set(cx, 0.07 + 0.035, cz);
        pad.receiveShadow = true;
        pad.castShadow = true;
        dioramaRoot.add(pad);

        // Cutaway hero on front-right pier
        const isCutHero = cutawayEnabled && i === shown - 1;
        if (isCutHero) {
          // 270-degree cutaway concrete cylinder exposing vertical rebar cage inside
          const cutCol = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r, h, 28, 1, false, Math.PI * 0.5, Math.PI * 1.5),
            concreteMat,
          );
          cutCol.position.set(cx, 0.14 + h / 2, cz);
          cutCol.castShadow = true;
          cutCol.receiveShadow = true;
          dioramaRoot.add(cutCol);

          // Inner flat cut faces to cap the 90-degree wedge cleanly
          const faceA = new THREE.Mesh(new THREE.PlaneGeometry(r, h), concreteMat);
          faceA.position.set(cx + r / 2, 0.14 + h / 2, cz);
          faceA.material = concreteMat.clone();
          (faceA.material as import("three").MeshStandardMaterial).side = THREE.DoubleSide;
          dioramaRoot.add(faceA);

          const faceB = new THREE.Mesh(new THREE.PlaneGeometry(r, h), faceA.material);
          faceB.rotation.y = Math.PI / 2;
          faceB.position.set(cx, 0.14 + h / 2, cz + r / 2);
          dioramaRoot.add(faceB);

          // Vertical rebar cage (4 rods + horizontal hoops)
          const cageR = r * 0.62;
          const rodGeo = new THREE.CylinderGeometry(0.008, 0.008, h * 0.94, 8);
          for (let k = 0; k < 4; k++) {
            const ang = (k * Math.PI) / 2 + Math.PI / 4;
            const rod = new THREE.Mesh(rodGeo, rebarMat);
            rod.position.set(cx + Math.cos(ang) * cageR, 0.14 + h * 0.49, cz + Math.sin(ang) * cageR);
            dioramaRoot.add(rod);
          }
          const hoopCount = Math.max(3, Math.floor(h / 0.25));
          const hoopGeo = new THREE.TorusGeometry(cageR, 0.006, 6, 20);
          hoopGeo.rotateX(Math.PI / 2);
          for (let j = 0; j < hoopCount; j++) {
            const hoop = new THREE.Mesh(hoopGeo, rebarMat);
            hoop.position.set(cx, 0.2 + ((h - 0.16) * j) / Math.max(1, hoopCount - 1), cz);
            dioramaRoot.add(hoop);
          }

          // Cardboard Sonotube upper sleeve (cut open to match)
          const tube = new THREE.Mesh(
            new THREE.CylinderGeometry(r + 0.008, r + 0.008, h * 0.36, 28, 1, true, Math.PI * 0.5, Math.PI * 1.5),
            sonoMat,
          );
          tube.position.set(cx, 0.14 + h * 0.82, cz);
          dioramaRoot.add(tube);
        } else {
          const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), concreteMat);
          colMesh.position.set(cx, 0.14 + h / 2, cz);
          colMesh.castShadow = true;
          colMesh.receiveShadow = true;
          dioramaRoot.add(colMesh);

          const tube = new THREE.Mesh(
            new THREE.CylinderGeometry(r + 0.007, r + 0.007, h * 0.34, 28, 1, true),
            sonoMat,
          );
          tube.position.set(cx, 0.14 + h * 0.83, cz);
          dioramaRoot.add(tube);
        }
      }
    } else {
      // Concrete entry steps + optional top landing + gravel sub-base + cheek formwork
      const w = Math.max(0.7, Math.min(4.5, widthMm / 1000));
      const run = Math.max(0.2, Math.min(0.45, stepRunMm / 1000));
      const rise = Math.max(0.12, Math.min(0.24, stepRiseMm / 1000));
      const landing = Math.max(0, Math.min(2.4, landingDepthMm / 1000));
      const stepsN = Math.max(1, Math.min(12, Math.round(stepCount)));
      const totalRun = stepsN * run + landing;
      const totalRise = stepsN * rise;

      // Earth + gravel plinth
      const earthH = 0.06;
      const gravelH = includeSubBase ? 0.09 : 0;
      const earth = new THREE.Mesh(new THREE.BoxGeometry(totalRun + 0.24, earthH, w + 0.24), soilMat);
      earth.position.y = earthH / 2;
      earth.receiveShadow = true;
      dioramaRoot.add(earth);

      if (includeSubBase) {
        const grav = new THREE.Mesh(new THREE.BoxGeometry(totalRun + 0.12, gravelH, w + 0.12), gravelMat);
        grav.position.y = earthH + gravelH / 2;
        grav.receiveShadow = true;
        grav.castShadow = true;
        dioramaRoot.add(grav);
      }

      const baseY = earthH + gravelH;
      // Build stepped solid concrete profile in XY (X = run, Y = rise), extrude along Z (width)
      const prof = new THREE.Shape();
      prof.moveTo(-totalRun / 2, 0);
      prof.lineTo(totalRun / 2, 0);
      prof.lineTo(totalRun / 2, rise);
      for (let i = 1; i <= stepsN; i++) {
        const xLeft = totalRun / 2 - i * run;
        prof.lineTo(xLeft, i * rise);
        if (i < stepsN) {
          prof.lineTo(xLeft, (i + 1) * rise);
        }
      }
      if (landing > 0.01) {
        prof.lineTo(-totalRun / 2, totalRise);
      }
      prof.closePath();

      const stepsGeo = new THREE.ExtrudeGeometry(prof, {
        depth: w,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      stepsGeo.translate(0, 0, -w / 2);
      const stepsMesh = new THREE.Mesh(stepsGeo, concreteMat);
      stepsMesh.position.y = baseY;
      stepsMesh.castShadow = true;
      stepsMesh.receiveShadow = true;
      dioramaRoot.add(stepsMesh);

      // Cheek wooden formwork on back (-Z) side only when cutaway is enabled (both sides when cutaway off)
      if (includeFormwork) {
        const cheekGeo = new THREE.BoxGeometry(totalRun + 0.04, totalRise + 0.04, 0.036);
        const backCheek = new THREE.Mesh(cheekGeo, formMat);
        backCheek.position.set(0, baseY + (totalRise + 0.04) / 2, -w / 2 - 0.022);
        backCheek.castShadow = true;
        dioramaRoot.add(backCheek);

        if (!cutawayEnabled) {
          const frontCheek = new THREE.Mesh(cheekGeo, formMat);
          frontCheek.position.set(0, baseY + (totalRise + 0.04) / 2, w / 2 + 0.022);
          frontCheek.castShadow = true;
          dioramaRoot.add(frontCheek);
        }
      }
    }
  }

  function computeCameraGoal(preset: "cutaway" | "top") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { spanX, spanZ, heightY } = getSceneBounds();
    const diag = Math.hypot(spanX, spanZ);
    const aspect =
      containerEl && containerEl.clientHeight > 0
        ? containerEl.clientWidth / containerEl.clientHeight
        : 1.5;

    if (preset === "top") {
      const fov = 22;
      const vFovRad = (fov * Math.PI) / 180;
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const distZ = (spanZ * 1.24) / (2 * Math.tan(vFovRad / 2));
      const distX = (spanX * 1.24) / (2 * Math.tan(hFovRad / 2));
      const h = Math.max(distX, distZ, 3.0);
      return {
        pos: new THREE.Vector3(0, h, 0.002),
        target: new THREE.Vector3(0, heightY * 0.25, 0),
        fov,
      };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = diag * 0.48 + heightY * 1.15 + 0.28;
    const horizExtent = diag * 1.08 + 0.35;
    const distV = (vertExtent * 1.32) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.2) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 2.7);
    const dir = new THREE.Vector3(0.76, 0.62, 0.78).normalize();
    const target = new THREE.Vector3(0, heightY * 0.22, 0);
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

      const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.15);
      keyLight.position.set(5.5, 9.5, 6.2);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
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
      controls.minDistance = 1.1;
      controls.maxDistance = 24;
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

  const ui = $derived(getUiStrings(regionStore.uiLang));

  async function handleExportGlb() {
    if (!dioramaRoot) return;
    await exportObject3DToGlb(dioramaRoot, `rookberry-concrete-${shape}.glb`);
  }

  $effect(() => {
    void shape;
    void lengthMm;
    void widthMm;
    void thicknessMm;
    void diameterMm;
    void depthMm;
    void stepCount;
    void stepRunMm;
    void stepRiseMm;
    void landingDepthMm;
    void quantity;
    void includeSubBase;
    void includeVaporBarrier;
    void includeInsulation;
    void insulationThicknessMm;
    void includeRebar;
    void rebarSpacingMm;
    void includeFormwork;
    void includeControlJoints;
    void controlJointSpacingMm;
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
  <!-- Top Studio Toolbar (never overlaps 3D model or mobile headers) -->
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
      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle stepped assembly cutaway"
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
        title="Export interactive 3D concrete model as .GLB"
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
      aria-label="Interactive 3D architectural concrete assembly cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D concrete cutaway…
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
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs border border-black/25 bg-[#b5b4ae]"></span>
          Concrete
        </span>
        {#if includeRebar && (shape === "slab" || shape === "footing" || shape === "column")}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-white/25 bg-[#4b5058]"></span>
            Rebar
          </span>
        {/if}
        {#if includeInsulation && shape === "slab"}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#e8928e]"></span>
            XPS Foam
          </span>
        {/if}
        {#if includeVaporBarrier && shape === "slab"}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#3b76a8]"></span>
            Vapor Poly
          </span>
        {/if}
        {#if includeSubBase && shape !== "column"}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-white/20 bg-[#767168]"></span>
            Gravel Base
          </span>
        {/if}
        {#if includeFormwork && shape !== "column"}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#cfa56d]"></span>
            Formwork
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs sm:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
