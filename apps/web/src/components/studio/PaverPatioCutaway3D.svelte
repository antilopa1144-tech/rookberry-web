<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Box, Eye, Layers, RotateCcw } from "@lucide/svelte";
  import type { PaverPattern } from "@kerfkit/core";
  import { prefersReducedMotion } from "../../lib/three-studio";

  type PaverTone = "terracotta" | "charcoal" | "sandstone";

  let {
    patioLengthMm,
    patioWidthMm,
    paverLengthMm = 200,
    paverWidthMm = 100,
    paverThicknessMm = 60,
    jointGapMm = 4,
    pattern = "running_bond",
    baseDepthMm = 100,
    sandDepthMm = 30,
    adjacentToHouse = true,
    includeGeotextile = true,
    includeSupplies = true,
    includeBorderCourse = true,
  }: {
    patioLengthMm: number;
    patioWidthMm: number;
    paverLengthMm?: number;
    paverWidthMm?: number;
    paverThicknessMm?: number;
    jointGapMm?: number;
    pattern?: PaverPattern;
    baseDepthMm?: number;
    sandDepthMm?: number;
    adjacentToHouse?: boolean;
    includeGeotextile?: boolean;
    includeSupplies?: boolean;
    includeBorderCourse?: boolean;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let cutawayEnabled = $state(true);
  let paverTone = $state<PaverTone>("terracotta");

  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let paverInstancedMesh: import("three").InstancedMesh | null = null;
  let houseWallGroup: import("three").Group | null = null;
  let houseWallMats: import("three").MeshStandardMaterial[] = [];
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

  function createGravelTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#76726b";
    ctx.fillRect(0, 0, 256, 256);
    const stones = ["#99948b", "#646059", "#aaa49a", "#57544d", "#878279"];
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = stones[Math.floor(seededRand(i * 4.3) * stones.length)]!;
      ctx.beginPath();
      ctx.arc(seededRand(i * 1.7) * 256, seededRand(i * 2.9) * 256, 1.5 + seededRand(i * 5.1) * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    cachedTextures.push(map);
    return map;
  }

  function createSandTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d9c296";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2800; i++) {
      const s = 185 + Math.floor(seededRand(i * 3.7) * 52);
      ctx.fillStyle = `rgb(${s},${s - 20},${s - 56})`;
      ctx.fillRect(seededRand(i * 1.1) * 256, seededRand(i * 2.3) * 256, 2, 2);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    cachedTextures.push(map);
    return map;
  }

  function createBeveledUnitBox(THREE: typeof import("three")): import("three").BufferGeometry {
    const shape = new THREE.Shape();
    const hw = 0.5;
    const hd = 0.5;
    const r = 0.03;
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
      depth: 0.88,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    geom.center();
    return geom;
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
    mat: import("three").Material,
    yBottom: number,
  ): import("three").Mesh {
    const s = makeNotchedShape(THREE, L, W, cutX, cutZ);
    const geom = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + L / 2) * 0.45, (pos.getZ(i) + W / 2) * 0.45);
      }
      uv.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = yBottom;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function getScale(): { L: number; W: number; scale: number } {
    const rawL = Math.max(1.0, patioLengthMm / 1000);
    const rawW = Math.max(1.0, patioWidthMm / 1000);
    const maxDim = Math.max(rawL, rawW);
    const scale = maxDim > 6.5 ? 6.5 / maxDim : 1;
    return { L: rawL * scale, W: rawW * scale, scale };
  }

  function buildDiorama() {
    if (!threeMod || !dioramaRoot) return;
    const THREE = threeMod;
    clearGroup(dioramaRoot);
    disposeCachedTextures();
    paverInstancedMesh = null;
    houseWallGroup = null;
    houseWallMats = [];

    const { L, W, scale } = getScale();
    const soilH = 0.06;
    const geoH = includeGeotextile ? 0.008 : 0;
    const gravelH = Math.max(0.06, Math.min(0.22, (baseDepthMm / 1000) * Math.max(scale, 0.72)));
    const sandH = Math.max(0.025, Math.min(0.065, (sandDepthMm / 1000) * Math.max(scale, 0.75)));
    const paverH = Math.max(0.036, Math.min(0.075, (paverThicknessMm / 1000) * Math.max(scale, 0.75)));

    const cutBaseX = cutawayEnabled ? Math.min(L * 0.44, Math.max(0.65, L * 0.36)) : 0;
    const cutBaseZ = cutawayEnabled ? Math.min(W * 0.44, Math.max(0.55, W * 0.36)) : 0;

    const gravelTex = createGravelTexture(THREE);
    const sandTex = createSandTexture(THREE);

    const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4036, roughness: 0.96 });
    const geoMat = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.92 });
    const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 });
    const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.9 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8e96a0, roughness: 0.35, metalness: 0.75 });

    // 1. Subgrade Soil
    const soil = new THREE.Mesh(new THREE.BoxGeometry(L + 0.16, soilH, W + 0.16), soilMat);
    soil.position.y = soilH / 2;
    soil.receiveShadow = true;
    soil.castShadow = true;
    dioramaRoot.add(soil);
    let curY = soilH;

    // 2. Non-woven Geotextile Fabric (stepped 0% — extends furthest out in cutaway)
    if (includeGeotextile) {
      dioramaRoot.add(extrudeLayer(THREE, L + 0.08, W + 0.08, geoH, 0, 0, geoMat, curY));
      curY += geoH;
    }

    // 3. Compacted Crushed Limestone / Road Base (stepped back 25% of cut)
    dioramaRoot.add(
      extrudeLayer(THREE, L + 0.02, W + 0.02, gravelH, cutBaseX * 0.28, cutBaseZ * 0.28, gravelMat, curY),
    );
    curY += gravelH;

    // 4. Screeded Bedding Sand + Polymeric Sand base (stepped back 58% of cut)
    dioramaRoot.add(
      extrudeLayer(THREE, L, W, sandH, cutBaseX * 0.58, cutBaseZ * 0.58, sandMat, curY),
    );
    const paverBottomY = curY + sandH;

    // 5. Architectural House Wall backdrop along -Z when adjacentToHouse
    if (adjacentToHouse) {
      const wg = new THREE.Group();
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xe6e2da,
        roughness: 0.88,
        transparent: true,
        opacity: 1,
      });
      const wallH = paverBottomY + paverH + 0.88;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(L + 0.24, wallH, 0.14), wallMat);
      wall.position.set(0, wallH / 2, -W / 2 - 0.08);
      wall.receiveShadow = true;
      wall.castShadow = true;
      wg.add(wall);
      dioramaRoot.add(wg);
      houseWallGroup = wg;
      houseWallMats = [wallMat];
    }

    // 6. Rigid Edge Restraint & Spikes along exposed outer perimeter (trimmed back in cutaway zone)
    if (includeSupplies) {
      const edgeH = 0.032;
      const edgeW = 0.045;
      const addEdge = (cx: number, cz: number, lenX: number, lenZ: number) => {
        if (lenX < 0.05 || lenZ < 0.05) return;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(lenX, edgeH, lenZ), edgeMat);
        bar.position.set(cx, curY + sandH + edgeH / 2 - 0.008, cz);
        dioramaRoot!.add(bar);
      };
      const leftLen = W;
      addEdge(-L / 2 - edgeW / 2, 0, edgeW, leftLen);
      const frontLen = cutawayEnabled ? Math.max(0.2, L - cutBaseX - 0.05) : L;
      addEdge(-L / 2 + frontLen / 2, W / 2 + edgeW / 2, frontLen, edgeW);
      const rightLen = cutawayEnabled ? Math.max(0.2, W - cutBaseZ - 0.05) : W;
      addEdge(L / 2 + edgeW / 2, -W / 2 + rightLen / 2, edgeW, rightLen);
      if (!adjacentToHouse) {
        addEdge(0, -W / 2 - edgeW / 2, L, edgeW);
      }

      // Metallic landscape spikes poking cleanly out of base edge restraint
      const spikeGeo = new THREE.CylinderGeometry(0.006, 0.004, 0.08, 6);
      for (let x = -L / 2 + 0.25; x < (cutawayEnabled ? L / 2 - cutBaseX - 0.1 : L / 2); x += 0.65) {
        const sp = new THREE.Mesh(spikeGeo, steelMat);
        sp.position.set(x, curY + sandH - 0.015, W / 2 + edgeW * 0.55);
        dioramaRoot.add(sp);
      }
    }

    // 7. Single InstancedMesh of Interlocking Paver Units
    const pLen = Math.max(0.06, (paverLengthMm / 1000) * scale);
    const pWid = Math.max(0.04, (paverWidthMm / 1000) * scale);
    const gap = Math.max(0.003, (jointGapMm / 1000) * scale);
    const borderInset = includeBorderCourse ? pWid + gap : 0;

    interface PaverPlacement {
      cx: number;
      cz: number;
      lx: number;
      lz: number;
      rotY: number;
      isBorder: boolean;
      seed: number;
    }
    const items: PaverPlacement[] = [];
    const maxCutX = L / 2 - cutBaseX;
    const maxCutZ = W / 2 - cutBaseZ;

    const pushIfOutsideCut = (cx: number, cz: number, lx: number, lz: number, rotY: number, isBorder: boolean) => {
      if (cutawayEnabled && cx > maxCutX && cz > maxCutZ) return;
      if (items.length >= 2600) return;
      items.push({ cx, cz, lx, lz, rotY, isBorder, seed: items.length + 1 });
    };

    // Border soldier bricks along exposed sides
    if (includeBorderCourse) {
      const pitchW = pWid + gap;
      // Front edge (+Z)
      for (let x = -L / 2 + pWid / 2; x <= L / 2 - pWid / 2; x += pitchW) {
        pushIfOutsideCut(x, W / 2 - pLen / 2, pWid, pLen, 0, true);
      }
      // Left edge (-X)
      for (let z = -W / 2 + pWid / 2; z <= W / 2 - pLen - pWid / 2; z += pitchW) {
        pushIfOutsideCut(-L / 2 + pLen / 2, z, pLen, pWid, 0, true);
      }
      // Right edge (+X)
      for (let z = -W / 2 + pWid / 2; z <= W / 2 - pLen - pWid / 2; z += pitchW) {
        pushIfOutsideCut(L / 2 - pLen / 2, z, pLen, pWid, 0, true);
      }
    }

    // Interior field pavers clipped inside borderInset
    const xStart = -L / 2 + (includeBorderCourse ? pLen + gap : 0);
    const xEnd = L / 2 - (includeBorderCourse ? pLen + gap : 0);
    const zStart = -W / 2 + (!adjacentToHouse && includeBorderCourse ? borderInset : 0);
    const zEnd = W / 2 - (includeBorderCourse ? pLen + gap : 0);

    // If too many tiny bricks (>2400) for massive 25m patio, gently stride visually while keeping crisp proportions
    const rawCols = Math.ceil((xEnd - xStart) / (pLen + gap));
    const rawRows = Math.ceil((zEnd - zStart) / (pWid + gap));
    const visScale = rawCols * rawRows > 2200 ? Math.sqrt((rawCols * rawRows) / 2200) : 1;
    const uLen = pLen * visScale;
    const uWid = pWid * visScale;

    if (pattern === "herringbone_45" || pattern === "herringbone_90") {
      const pitch = uWid + gap;
      const stepX = pattern === "herringbone_45" ? uWid * 1.42 : uWid + gap;
      const stepZ = pattern === "herringbone_45" ? uWid * 1.42 : uWid + gap;
      const rotBase = pattern === "herringbone_45" ? Math.PI / 4 : 0;
      let rowI = 0;
      for (let z = zStart + pitch / 2; z <= zEnd - pitch / 2; z += stepZ) {
        let colI = 0;
        for (let x = xStart + pitch / 2; x <= xEnd - pitch / 2; x += stepX) {
          const isVertical = (rowI + colI) % 2 === 1;
          pushIfOutsideCut(x, z, uLen, uWid, rotBase + (isVertical ? Math.PI / 2 : 0), false);
          colI++;
        }
        rowI++;
      }
    } else if (pattern === "basketweave") {
      const cellSize = uLen + gap;
      let rz = 0;
      for (let z = zStart; z <= zEnd - uWid; z += cellSize) {
        let cx = 0;
        for (let x = xStart; x <= xEnd - uWid; x += cellSize) {
          const horizPair = (rz + cx) % 2 === 0;
          if (horizPair) {
            pushIfOutsideCut(x + uLen / 2, z + uWid / 2, uLen, uWid, 0, false);
            if (z + uWid * 1.5 < zEnd) {
              pushIfOutsideCut(x + uLen / 2, z + uWid * 1.5 + gap, uLen, uWid, 0, false);
            }
          } else {
            pushIfOutsideCut(x + uWid / 2, z + uLen / 2, uWid, uLen, 0, false);
            if (x + uWid * 1.5 < xEnd) {
              pushIfOutsideCut(x + uWid * 1.5 + gap, z + uLen / 2, uWid, uLen, 0, false);
            }
          }
          cx++;
        }
        rz++;
      }
    } else {
      // Running Bond or Stack Bond
      const pitchZ = uWid + gap;
      const pitchX = uLen + gap;
      let r = 0;
      for (let z = zStart + uWid / 2; z <= zEnd - uWid / 2; z += pitchZ) {
        const staggerOff = pattern === "running_bond" && r % 2 === 1 ? pitchX * 0.5 : 0;
        for (let x = xStart - staggerOff; x < xEnd; x += pitchX) {
          const bx0 = Math.max(xStart, x);
          const bx1 = Math.min(xEnd, x + uLen);
          const len = bx1 - bx0;
          if (len < 0.025) continue;
          pushIfOutsideCut((bx0 + bx1) / 2, z, len, uWid, 0, false);
        }
        r++;
      }
    }

    if (items.length > 0) {
      const unitGeom = createBeveledUnitBox(THREE);
      const toneBases: Record<PaverTone, [number, number, number]> = {
        terracotta: [0.68, 0.36, 0.28],
        charcoal: [0.32, 0.33, 0.35],
        sandstone: [0.76, 0.67, 0.52],
      };
      const baseRgb = toneBases[paverTone];
      const paverMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.02,
      });
      const inst = new THREE.InstancedMesh(unitGeom, paverMat, items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        dummy.position.set(it.cx, paverBottomY + paverH / 2, it.cz);
        dummy.rotation.set(0, it.rotY, 0);
        dummy.scale.set(it.lx, paverH, it.lz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        const jitter = 0.9 + seededRand(it.seed * 3.17) * 0.2;
        if (it.isBorder) {
          col.setRGB(
            paverTone === "charcoal" ? 0.58 * jitter : 0.26 * jitter,
            paverTone === "charcoal" ? 0.55 * jitter : 0.25 * jitter,
            paverTone === "charcoal" ? 0.5 * jitter : 0.24 * jitter,
          );
        } else {
          col.setRGB(
            Math.min(1, baseRgb[0] * jitter),
            Math.min(1, baseRgb[1] * jitter),
            Math.min(1, baseRgb[2] * jitter),
          );
        }
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      paverInstancedMesh = inst;
      dioramaRoot.add(inst);
    }
  }

  function updateWallHide(dt: number, instant = false) {
    if (!camera || !controls || !houseWallGroup || houseWallMats.length === 0) return;
    const vx = camera.position.x - controls.target.x;
    const vz = camera.position.z - controls.target.z;
    const len = Math.hypot(vx, vz) || 1;
    const dz = vz / len;
    const isTop = camera.position.y - controls.target.y > len * 2.1;
    const shouldHide = !isTop && dz < -0.25;
    const targetOp = shouldHide ? 0 : 1;
    for (const m of houseWallMats) {
      m.opacity = instant ? targetOp : m.opacity + (targetOp - m.opacity) * Math.min(1, dt * 11);
    }
    houseWallGroup.visible = houseWallMats[0]!.opacity > 0.04;
  }

  function computeCameraGoal(preset: "cutaway" | "top") {
    if (!threeMod) return null;
    const THREE = threeMod;
    const { L, W } = getScale();
    const diag = Math.hypot(L, W);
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
      const h = Math.max(distX, distZ, 3.2);
      return { pos: new THREE.Vector3(0, h, 0.002), target: new THREE.Vector3(0, 0.15, 0), fov };
    }

    const fov = 32;
    const vFovRad = (fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const vertExtent = diag * 0.44 + (adjacentToHouse ? 0.9 : 0.4) + 0.24;
    const horizExtent = diag * 1.04 + 0.35;
    const distV = (vertExtent * 1.28) / (2 * Math.tan(vFovRad / 2));
    const distH = (horizExtent * 1.18) / (2 * Math.tan(hFovRad / 2));
    const dist = Math.max(distV, distH, 2.8);
    const dir = new THREE.Vector3(0.76, 0.58, 0.78).normalize();
    const target = new THREE.Vector3(0, 0.22, 0);
    return { pos: target.clone().addScaledVector(dir, dist), target, fov };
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
      updateWallHide(1, true);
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
      controls.maxDistance = 22;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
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
        updateWallHide(dt, false);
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
    void patioLengthMm;
    void patioWidthMm;
    void paverLengthMm;
    void paverWidthMm;
    void paverThicknessMm;
    void jointGapMm;
    void pattern;
    void baseDepthMm;
    void sandDepthMm;
    void adjacentToHouse;
    void includeGeotextile;
    void includeSupplies;
    void includeBorderCourse;
    void cutawayEnabled;
    void paverTone;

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
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
        {#each [
          { id: "terracotta", label: "Terracotta Brick", bg: "#ad5c47" },
          { id: "charcoal", label: "Charcoal Cobble", bg: "#525459" },
          { id: "sandstone", label: "Warm Sandstone", bg: "#c2ab85" },
        ] as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {paverTone === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={`Paver stone tone: ${sw.label}`}
            onclick={() => (paverTone = sw.id as PaverTone)}
          ></button>
        {/each}
      </div>

      <button
        type="button"
        style="min-height:28px"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        title="Toggle 5-layer base cutaway"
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
      aria-label="Interactive 3D paver patio base and pattern cutaway"
    ></div>

    {#if loading}
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f4f5f7]/85 dark:bg-[#181614]/85 backdrop-blur-xs">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-brass)] border-t-transparent"></div>
        <span class="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Building 3D paver cutaway…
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
          <span
            class="h-2.5 w-2.5 rounded-xs"
            style={`background:${paverTone === "charcoal" ? "#525459" : paverTone === "sandstone" ? "#c2ab85" : "#ad5c47"}`}
          ></span>
          Pavers
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#d9c296]"></span>
          Sand
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-xs bg-[#76726b]"></span>
          Gravel Base
        </span>
        {#if includeGeotextile}
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs border border-white/25 bg-[#222428]"></span>
            Geotextile
          </span>
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs lg:inline">
        Drag to orbit · Scroll to zoom
      </span>
    </div>
  </div>
</div>
