<script lang="ts">
  import { onDestroy, onMount, untrack, type Snippet } from "svelte";
  import { Box, Download, Eye, Layers, RotateCcw, Scissors } from "@lucide/svelte";
  import { formatMm, getUiStrings } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { exportObject3DToGlb } from "../../lib/glb-export";
  import { prefersReducedMotion } from "../../lib/three-studio";

  export interface FloorCutawayPiece {
    cxMm: number;
    cyMm: number;
    lengthMm: number;
    widthMm: number;
    rotationRad: number;
    whole: boolean;
  }

  type SurfaceMode = "wood" | "tile";
  type WoodFinish = "oak" | "walnut" | "ash";
  type TileFinish = "porcelain" | "travertine" | "slate";

  let {
    surfaceMode = "wood",
    roomLengthMm,
    roomWidthMm,
    roomShape = "rect",
    cutoutLengthMm = 0,
    cutoutWidthMm = 0,
    pieces = [],
    perimeterGapMm = 0,
    jointGapMm = 1.8,
    finishThicknessMm = 10,
    includeUnderlayment = true, editor, truncated=false, fallback,
  }: {
    surfaceMode?: SurfaceMode;
    roomLengthMm: number;
    roomWidthMm: number;
    roomShape?: "rect" | "l_shape";
    cutoutLengthMm?: number;
    cutoutWidthMm?: number;
    pieces: FloorCutawayPiece[];
    perimeterGapMm?: number;
    jointGapMm?: number;
    finishThicknessMm?: number;
    includeUnderlayment?: boolean; editor?:Snippet; truncated?:boolean; fallback?:()=>void;
  } = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let loading = $state(true);
  let webglError = $state<string | null>(null);
  const ui = $derived(getUiStrings(regionStore.uiLang));

  async function handleExportGlb() {
    if (!dioramaRoot) return;
    await exportObject3DToGlb(dioramaRoot, `rookberry-${surfaceMode}-cutaway.glb`);
  }

  let cameraPreset = $state<"cutaway" | "top">("cutaway");
  let visualMode = $state<"realism" | "cutmap">("realism");
  let cutawayEnabled = $state(false);
  let woodFinish = $state<WoodFinish>("oak");
  let tileFinish = $state<TileFinish>("porcelain");

  const wholeCount = $derived(pieces.filter((p) => p.whole).length);
  const cutCount = $derived(pieces.length - wholeCount);

  // Runtime Three.js handles (non-reactive to avoid Svelte proxy overhead on WebGL objects)
  let threeMod: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let dioramaRoot: import("three").Group | null = null;
  let borderMaterial: import("three").MeshStandardMaterial | null = null;
  let pieceInstancedMesh: import("three").InstancedMesh | null = null;
  let pieceMetaList: Array<{ whole: boolean; seed: number }> = [];
  let wallEntries: Array<{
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
    const dark = isDarkTheme();
    const bgHex = dark ? 0x181614 : 0xf4f5f7;
    scene.background = new threeMod.Color(bgHex);
  }

  // Build a crisp unit box (1 × 1 × 1, centered at 0) with micro-beveled top edges
  // so specular light catches every individual plank/tile seam realistically.
  function createBeveledUnitBox(THREE: typeof import("three")): import("three").BufferGeometry {
    const shape = new THREE.Shape();
    const hw = 0.5;
    const hd = 0.5;
    const r = 0.014;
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
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 2,
    });
    // Extrude is along +Z; rotate so depth runs along +Y and center cleanly to [-0.5, 0.5]
    geom.rotateX(-Math.PI / 2);
    geom.center();

    // Normalize top-face UVs into [0, 1] so wood grain & stone veins map cleanly per plank
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        uv.setXY(i, px + 0.5, pz + 0.5);
      }
      uv.needsUpdate = true;
    }
    return geom;
  }

  // Procedural high-detail porous concrete CanvasTexture + BumpMap
  function createConcreteTextures(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#9b9a96";
    ctx.fillRect(0, 0, 256, 256);

    const b = document.createElement("canvas");
    b.width = 256;
    b.height = 256;
    const bctx = b.getContext("2d")!;
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 3600; i++) {
      const x = seededRand(i * 1.13) * 256;
      const y = seededRand(i * 2.71) * 256;
      const r = 0.6 + seededRand(i * 3.17) * 2.1;
      const shade = 126 + Math.floor(seededRand(i * 4.31) * 52);
      ctx.fillStyle = `rgb(${shade},${shade - 1},${shade - 3})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bVal = 95 + Math.floor(seededRand(i * 4.31) * 70);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(x, y, r, r);
    }
    // Fine dark air pores along concrete screed edges
    for (let i = 0; i < 240; i++) {
      const x = seededRand(i * 9.1) * 256;
      const y = seededRand(i * 5.7) * 256;
      const r = 0.8 + seededRand(i * 7.3) * 1.6;
      ctx.fillStyle = "rgba(72,70,66,0.55)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = "#262626";
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.colorSpace = THREE.SRGBColorSpace;

    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);

    cachedTextures.push(map, bump);
    return { map, bump };
  }

  // Procedural conifer-green acoustic underlayment OR notched trowel thinset mortar
  function createMiddleLayerTextures(THREE: typeof import("three"), isTile: boolean) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;

    const b = document.createElement("canvas");
    b.width = 256;
    b.height = 256;
    const bctx = b.getContext("2d")!;

    if (isTile) {
      // Realistic gray cementitious thinset mortar with curved notched trowel ridges
      ctx.fillStyle = "#8a8780";
      ctx.fillRect(0, 0, 256, 256);
      bctx.fillStyle = "#606060";
      bctx.fillRect(0, 0, 256, 256);

      for (let y = 0; y < 256; y += 12) {
        const grad = ctx.createLinearGradient(0, y, 0, y + 12);
        grad.addColorStop(0, "#686660");
        grad.addColorStop(0.35, "#a4a199");
        grad.addColorStop(0.7, "#939088");
        grad.addColorStop(1, "#62605b");
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, 256, 12);

        const bgrad = bctx.createLinearGradient(0, y, 0, y + 12);
        bgrad.addColorStop(0, "#1c1c1c");
        bgrad.addColorStop(0.45, "#ececec");
        bgrad.addColorStop(1, "#1c1c1c");
        bctx.fillStyle = bgrad;
        bctx.fillRect(0, y, 256, 12);
      }
      // Subtle sandy mortar speckle
      for (let i = 0; i < 1200; i++) {
        const x = seededRand(i * 3.1) * 256;
        const y = seededRand(i * 6.7) * 256;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.09)" : "rgba(40,40,40,0.12)";
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    } else {
      // Architectural conifer-green acoustic wood-fiber / IXPE underlayment
      ctx.fillStyle = "#3f7d62";
      ctx.fillRect(0, 0, 256, 256);
      bctx.fillStyle = "#7a7a7a";
      bctx.fillRect(0, 0, 256, 256);

      // Subtle diamond/grid embossing & fiber flecks
      ctx.strokeStyle = "rgba(26, 62, 46, 0.32)";
      ctx.lineWidth = 1;
      for (let i = -256; i < 512; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i + 256, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
      }
      for (let i = 0; i < 1400; i++) {
        const x = seededRand(i * 2.1) * 256;
        const y = seededRand(i * 4.9) * 256;
        ctx.fillStyle = i % 2 === 0 ? "rgba(116, 178, 146, 0.25)" : "rgba(24, 58, 43, 0.22)";
        ctx.fillRect(x, y, 2, 1.2);
        bctx.fillStyle = i % 2 === 0 ? "#9e9e9e" : "#555555";
        bctx.fillRect(x, y, 2, 2);
      }
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(isTile ? 8 : 5, isTile ? 8 : 5);
    map.colorSpace = THREE.SRGBColorSpace;

    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(isTile ? 8 : 5, isTile ? 8 : 5);

    cachedTextures.push(map, bump);
    return { map, bump };
  }

  // Procedural multi-map wood grain (cathedral fibers, pores, soft knots) OR porcelain stone
  function createFinishTextures(
    THREE: typeof import("three"),
    mode: SurfaceMode,
    finish: WoodFinish | TileFinish,
  ) {
    const c = document.createElement("canvas");
    const b = document.createElement("canvas");
    const r = document.createElement("canvas");

    if (mode === "wood") {
      c.width = 512;
      c.height = 128;
      b.width = 512;
      b.height = 128;
      r.width = 512;
      r.height = 128;

      const ctx = c.getContext("2d")!;
      const bctx = b.getContext("2d")!;
      const rctx = r.getContext("2d")!;

      const palettes: Record<WoodFinish, { base: string; dark: string; light: string }> = {
        oak: { base: "#c89f72", dark: "#9c7248", light: "#ddb98e" },
        walnut: { base: "#78533b", dark: "#4e3322", light: "#946a4d" },
        ash: { base: "#d6cab8", dark: "#b5a690", light: "#e5dccd" },
      };
      const pal = palettes[(finish as WoodFinish) || "oak"] ?? palettes.oak;

      ctx.fillStyle = pal.base;
      ctx.fillRect(0, 0, 512, 128);
      bctx.fillStyle = "#888888";
      bctx.fillRect(0, 0, 512, 128);
      rctx.fillStyle = "#7a7a7a";
      rctx.fillRect(0, 0, 512, 128);

      // Flowing longitudinal wood grain streaks + cathedral wave modulation
      for (let y = 0; y < 128; y++) {
        const wave = Math.sin(y * 0.24) * 0.5 + Math.sin(y * 0.61) * 0.3;
        const alpha = 0.08 + Math.abs(wave) * 0.14;
        ctx.fillStyle = wave > 0 ? pal.dark : pal.light;
        ctx.globalAlpha = alpha;
        ctx.fillRect(0, y, 512, 1.5);
      }
      ctx.globalAlpha = 1;

      // Fine fiber lines & organic wood pores
      for (let i = 0; i < 420; i++) {
        const x = seededRand(i * 3.7) * 512;
        const y = seededRand(i * 8.3) * 128;
        const len = 28 + seededRand(i * 1.9) * 140;
        ctx.strokeStyle = i % 3 === 0 ? pal.light : pal.dark;
        ctx.globalAlpha = 0.18 + seededRand(i * 5.1) * 0.16;
        ctx.lineWidth = 0.7 + seededRand(i * 2.3) * 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(
          x + len * 0.33,
          y + (seededRand(i * 4.4) - 0.5) * 4,
          x + len * 0.66,
          y + (seededRand(i * 6.2) - 0.5) * 4,
          x + len,
          y,
        );
        ctx.stroke();

        bctx.strokeStyle = i % 2 === 0 ? "#666666" : "#a4a4a4";
        bctx.globalAlpha = 0.35;
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x + len, y);
        bctx.stroke();

        rctx.strokeStyle = i % 2 === 0 ? "#a8a8a8" : "#5e5e5e";
        rctx.globalAlpha = 0.28;
        rctx.beginPath();
        rctx.moveTo(x, y);
        rctx.lineTo(x + len, y);
        rctx.stroke();
      }
      ctx.globalAlpha = 1;
      bctx.globalAlpha = 1;
      rctx.globalAlpha = 1;

      // Two subtle organic wood knots
      for (let k = 0; k < 2; k++) {
        const kx = 90 + k * 270;
        const ky = 38 + k * 48;
        const grad = ctx.createRadialGradient(kx, ky, 1, kx, ky, 14);
        grad.addColorStop(0, pal.dark);
        grad.addColorStop(0.5, pal.base);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      // Porcelain / Travertine / Slate ceramic tile texture
      c.width = 256;
      c.height = 256;
      b.width = 256;
      b.height = 256;
      r.width = 256;
      r.height = 256;

      const ctx = c.getContext("2d")!;
      const bctx = b.getContext("2d")!;
      const rctx = r.getContext("2d")!;

      const palettes: Record<TileFinish, { base: string; vein: string; cloud: string }> = {
        porcelain: { base: "#e6e2da", vein: "#cbc4b8", cloud: "#f2efe9" },
        travertine: { base: "#d9ccb7", vein: "#b9a78c", cloud: "#e7decb" },
        slate: { base: "#5b6066", vein: "#41454a", cloud: "#727880" },
      };
      const pal = palettes[(finish as TileFinish) || "porcelain"] ?? palettes.porcelain;

      ctx.fillStyle = pal.base;
      ctx.fillRect(0, 0, 256, 256);
      bctx.fillStyle = "#808080";
      bctx.fillRect(0, 0, 256, 256);
      rctx.fillStyle = "#5c5c5c";
      rctx.fillRect(0, 0, 256, 256);

      // Soft mineral clouds
      for (let i = 0; i < 45; i++) {
        const x = seededRand(i * 4.3) * 256;
        const y = seededRand(i * 9.1) * 256;
        const rad = 18 + seededRand(i * 2.2) * 44;
        const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
        grad.addColorStop(0, i % 2 === 0 ? pal.cloud : pal.vein);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate stone mineral veins
      ctx.globalAlpha = 0.32;
      for (let v = 0; v < 12; v++) {
        const y0 = seededRand(v * 7.7) * 256;
        ctx.strokeStyle = pal.vein;
        ctx.lineWidth = 0.8 + seededRand(v * 3.1) * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.bezierCurveTo(
          85,
          y0 + (seededRand(v * 5.2) - 0.5) * 40,
          170,
          y0 + (seededRand(v * 8.1) - 0.5) * 40,
          256,
          y0 + (seededRand(v * 2.9) - 0.5) * 30,
        );
        ctx.stroke();

        bctx.strokeStyle = "#6c6c6c";
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(0, y0);
        bctx.lineTo(256, y0 + (seededRand(v * 2.9) - 0.5) * 30);
        bctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

    const rough = new THREE.CanvasTexture(r);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;

    cachedTextures.push(map, bump, rough);
    return { map, bump, rough };
  }

  // Build 2D footprint Shape in room coordinates (x in [-L/2, L/2], z in [-W/2, W/2])
  // with optional front-right (+X, +Z) diagonal cutaway chamfer for the stepped floor pie.
  function createFootprintShape(
    THREE: typeof import("three"),
    L: number,
    W: number,
    isL: boolean,
    cutL: number,
    cutW: number,
    chamferDist: number,
  ): import("three").Shape {
    const x0 = -L / 2;
    const x1 = L / 2;
    const z0 = -W / 2;
    const z1 = W / 2;

    // Shape lies in XY where shape.x = world X and shape.y = -world Z (so rotateX(-PI/2) aligns +Z!)
    const pts: Array<[number, number]> = [];
    if (isL && cutL > 0.2 && cutW > 0.2) {
      const notchX = x1 - cutL;
      const notchZ = z1 - cutW;
      // Front-right corner on an L-shape is (notchX, z1) or (x1, notchZ)
      const c = Math.min(chamferDist, Math.min(notchX - x0, notchZ - z0) * 0.45);
      pts.push([x0, z0]);
      pts.push([x1, z0]);
      pts.push([x1, notchZ - (c > 0 ? c * 0.5 : 0)]);
      if (c > 0) pts.push([x1 - c * 0.5, notchZ]);
      pts.push([notchX, notchZ]);
      pts.push([notchX, z1 - c]);
      if (c > 0) pts.push([notchX - c, z1]);
      pts.push([x0, z1]);
    } else {
      const c = Math.min(chamferDist, Math.min(L, W) * 0.35);
      pts.push([x0, z0]);
      pts.push([x1, z0]);
      if (c > 0.01) {
        pts.push([x1, z1 - c]);
        pts.push([x1 - c, z1]);
      } else {
        pts.push([x1, z1]);
      }
      pts.push([x0, z1]);
    }

    const shape = new THREE.Shape();
    shape.moveTo(pts[0]![0], -pts[0]![1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i]![0], -pts[i]![1]);
    }
    shape.closePath();
    return shape;
  }

  let dirty=true;
  let joints:import("three").LineSegments | null=null;
  let full=$state(false);
  let showWalls=$state(true);
  let info=$state("");
  let marker:import("three").Mesh | null=null;
  type Point=import("three").Vector2;
  const polygons=new Map<FloorCutawayPiece,Point[][]>();
  let visiblePieces:FloorCutawayPiece[]=[];
  let surfaceY=0;
  let pressed:{x:number;y:number;id:number}|null=null;
  function clearPick(){
    dirty=true;
    if(marker){
      marker.removeFromParent();
      marker.geometry.dispose();
      (marker.material as import("three").Material).dispose();
      marker=null;
    }
    info="";
  }
  function faceLoops(p:FloorCutawayPiece){
    const T=threeMod!;
    return polygons.get(p)??[[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
        new T.Vector2(a!*p.lengthMm/2000,b!*p.widthMm/2000).rotateAround(new T.Vector2(),p.rotationRad)
          .add(new T.Vector2((p.cxMm-roomLengthMm/2)/1000,(p.cyMm-roomWidthMm/2)/1000)))];
  }
  function down(e:PointerEvent){
    pressed=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
  }
  function move(e:PointerEvent){
    if(pressed&&Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>6)pressed=null;
  }
  function inspect(e:PointerEvent){
    move(e);
    if(!pressed||pressed.id!==e.pointerId||!camera||!renderer||!threeMod||!scene)return;
    pressed=null;
    clearPick();
    const T=threeMod,r=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera);
    const pos=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-surfaceY),new T.Vector3());
    if(!pos)return;
    const x=(pos.x+roomLengthMm/2000)*1000,y=(pos.z+roomWidthMm/2000)*1000;
    if(x<perimeterGapMm||y<perimeterGapMm||x>roomLengthMm-perimeterGapMm||y>roomWidthMm-perimeterGapMm)return;
    if(roomShape==="l_shape"&&x>roomLengthMm-cutoutLengthMm-perimeterGapMm&&y>roomWidthMm-cutoutWidthMm-perimeterGapMm)return;
    for(const p of visiblePieces){
      const dx=x-p.cxMm,dy=y-p.cyMm,c=Math.cos(p.rotationRad),s=Math.sin(p.rotationRad);
      if(Math.abs(dx*c+dy*s)>p.lengthMm/2||Math.abs(dy*c-dx*s)>p.widthMm/2)continue;
      const polys=faceLoops(p);
      const shapes=polys.map(poly=>new T.Shape(poly.map(v=>new T.Vector2(v.x,-v.y))));
      marker=new T.Mesh(new T.ShapeGeometry(shapes),new T.MeshBasicMaterial({color:0xffb03a,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false}));
      marker.rotation.x=-Math.PI/2;marker.position.y=surfaceY+.004;scene.add(marker);
      const fmt=(n:number)=>formatMm(n,regionStore.unitSystem,{style:"inches-only",metricUnit:"mm"});
      const area=polys.reduce((n,poly)=>n+Math.abs(T.ShapeUtils.area(poly)),0);
      const dims=polygons.has(p)?(regionStore.unitSystem==="metric"?area.toFixed(4)+" m²":(area/.09290304).toFixed(3)+" sq ft")+" visible face":fmt(p.lengthMm)+" × "+fmt(p.widthMm);
      info=(p.whole?"Whole":"Cut")+" "+(surfaceMode==="tile"?"tile":"plank")+" #"+(pieces.indexOf(p)+1)+" · "+dims;
      break;
    }
  }
  function zoom(factor:number){
    if(!camera||!controls)return;
    camAnimActive=false;
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
    controls.update();
  }

  function clearDiorama() {
    clearPick();polygons.clear();visiblePieces=[];
    if(joints){
      joints.removeFromParent();joints.geometry.dispose();
      (joints.material as import("three").Material).dispose();joints=null;
    }
    if (!dioramaRoot || !threeMod) return;

    dioramaRoot.traverse((obj) => {
      const mesh = obj as import("three").Mesh;
      if (mesh instanceof threeMod!.InstancedMesh) mesh.dispose();
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    dioramaRoot.clear();
    borderMaterial = null;
    for (const tex of cachedTextures) {
      tex.dispose();
    }
    cachedTextures = [];
    pieceInstancedMesh = null;
    pieceMetaList = [];
    wallEntries = [];
  }

  function applyPieceColors() {
    if (!pieceInstancedMesh || !threeMod) return;
    const THREE = threeMod;
    const col = new THREE.Color();
    const mat = pieceInstancedMesh.material as import("three").MeshStandardMaterial;

    dirty=true;
    borderMaterial?.color.setHex(visualMode === "cutmap" ? 0xe56824 : 0xffffff);
    if (visualMode === "cutmap") {
      mat.roughness = 0.82;
      for (let i = 0; i < pieceMetaList.length; i++) {
        const meta = pieceMetaList[i]!;
        if (meta.whole) {
          // Calm architectural slate-emerald (distinct from green underlayment)
          const delta = (seededRand(meta.seed * 7.1) - 0.5) * 0.04;
          col.setHex(0x3f846b).offsetHSL(0, 0, delta);
        } else {
          // High-contrast signal amber-orange for cut border pieces
          const delta = (seededRand(meta.seed * 7.1) - 0.5) * 0.04;
          col.setHex(0xe56824).offsetHSL(0, 0, delta);
        }
        pieceInstancedMesh.setColorAt(i, col);
      }
    } else {
      mat.roughness = surfaceMode === "wood" ? 0.54 : 0.48;
      for (let i = 0; i < pieceMetaList.length; i++) {
        const meta = pieceMetaList[i]!;
        // Subtle organic ±5% luminance & warmth variation per board/tile
        const lumDelta = (seededRand(meta.seed * 13.7) - 0.5) * 0.09;
        const hueDelta = (seededRand(meta.seed * 5.3) - 0.5) * 0.015;
        col.setRGB(1, 1, 1).offsetHSL(hueDelta, 0, lumDelta);
        pieceInstancedMesh.setColorAt(i, col);
      }
    }
    if (pieceInstancedMesh.instanceColor) {
      pieceInstancedMesh.instanceColor.needsUpdate = true;
    }
  }

  function rebuildDiorama() {
    if (!dioramaRoot || !threeMod || disposed) return;
    const THREE = threeMod;
    clearDiorama();

    const L = Math.max(0.001, roomLengthMm / 1000);
    const W = Math.max(0.001, roomWidthMm / 1000);
    const isL = roomShape === "l_shape" && cutoutLengthMm > 0 && cutoutWidthMm > 0;
    const cutL = isL ? cutoutLengthMm / 1000 : 0;
    const cutW = isL ? cutoutWidthMm / 1000 : 0;

    const slabH = 0.09; // 90 mm porous concrete screed
    const midH = surfaceMode === "tile" ? 0.0055 : includeUnderlayment ? 0.0045 : 0;
    const finH = Math.max(0.007, finishThicknessMm / 1000);
    const gapM = surfaceMode === "tile" ? 0 : Math.max(0.0012, jointGapMm / 1000);

    const minDim = Math.min(L, W);
    const underlayChamfer = cutawayEnabled ? Math.min(0.68, minDim * 0.2) : 0;
    const finishChamfer = cutawayEnabled ? Math.min(1.18, minDim * 0.34) : 0;

    // 1. LAYER 1 — CONCRETE SCREED SLAB (90 mm)
    const concreteTex = createConcreteTextures(THREE);
    const slabShape = createFootprintShape(THREE, L, W, isL, cutL, cutW, 0);
    const slabGeom = new THREE.ExtrudeGeometry(slabShape, {
      depth: slabH,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    slabGeom.rotateX(-Math.PI / 2);
    const slabMat = new THREE.MeshStandardMaterial({
      map: concreteTex.map,
      bumpMap: concreteTex.bump,
      bumpScale: 0.006,
      roughness: 0.92,
      metalness: 0.02,
    });
    const slabMesh = new THREE.Mesh(slabGeom, slabMat);
    slabMesh.receiveShadow = true;
    slabMesh.castShadow = true;
    dioramaRoot.add(slabMesh);

    // 2. LAYER 2 — GREEN UNDERLAYMENT (Flooring) OR NOTCHED GRAY THINSET MORTAR (Tile)
    if (midH > 0) {
      const midTex = createMiddleLayerTextures(THREE, surfaceMode === "tile");
      const midShape = createFootprintShape(THREE, L, W, isL, cutL, cutW, underlayChamfer);
      const midGeom = new THREE.ExtrudeGeometry(midShape, {
        depth: midH,
        bevelEnabled: false,
      });
      midGeom.rotateX(-Math.PI / 2);
      const midMat = new THREE.MeshStandardMaterial({
        map: midTex.map,
        bumpMap: midTex.bump,
        bumpScale: surfaceMode === "tile" ? 0.012 : 0.004,
        roughness: surfaceMode === "tile" ? 0.88 : 0.78,
        metalness: 0.02,
      });
      const midMesh = new THREE.Mesh(midGeom, midMat);
      midMesh.position.y = slabH;
      midMesh.receiveShadow = true;
      midMesh.castShadow = true;
      dioramaRoot.add(midMesh);
    }

    // Tile Grout Recessed Bed (visible inside every 2-4 mm tile seam!)
    if (surfaceMode === "tile") {
      const groutShape = createFootprintShape(THREE, L, W, isL, cutL, cutW, finishChamfer * 0.96);
      const groutGeom = new THREE.ExtrudeGeometry(groutShape, {
        depth: Math.max(0.002, finH - 0.0022),
        bevelEnabled: false,
      });
      groutGeom.rotateX(-Math.PI / 2);
      const groutColor =
        tileFinish === "slate" ? 0x2f3134 : tileFinish === "travertine" ? 0x8e8271 : 0x9b958b;
      const groutMat = new THREE.MeshStandardMaterial({
        color: groutColor,
        roughness: 0.96,
        metalness: 0,
      });
      const groutMesh = new THREE.Mesh(groutGeom, groutMat);
      groutMesh.position.y = slabH + midH;
      groutMesh.receiveShadow = true;
      dioramaRoot.add(groutMesh);
    }

    // 3. LAYER 3 — FINISH PLANKS OR TILES (SINGLE InstancedMesh WITH MICRO-BEVEL + ANTI-TILING!)
    const activeCornerX = isL ? L / 2 - cutL : L / 2;
    const activeCornerZ = W / 2;
    const filteredPieces = pieces.filter((p) => {
      if (!cutawayEnabled || finishChamfer <= 0.01) return true;
      const wx = p.cxMm / 1000 - L / 2;
      const wz = p.cyMm / 1000 - W / 2;
      // Diagonal front-right cutaway step-back line: (activeCornerX - wx) + (activeCornerZ - wz) < finishChamfer
      const distFromCorner = (activeCornerX - wx) + (activeCornerZ - wz);
      if (wx <= activeCornerX + 0.05 && wz <= activeCornerZ + 0.05 && distFromCorner < finishChamfer) {
        return false;
      }
      return true;
    });

    visiblePieces=filteredPieces;surfaceY=slabH+midH+finH;
    if (filteredPieces.length > 0) {
      const unitGeom = createBeveledUnitBox(THREE);
      const uvOffsets = new Float32Array(filteredPieces.length * 4);
      for (let i = 0; i < filteredPieces.length; i++) {
        const s = i + 1;
        uvOffsets[i * 4 + 0] = seededRand(s * 17.3); // u offset
        uvOffsets[i * 4 + 1] = seededRand(s * 29.1); // v offset
        uvOffsets[i * 4 + 2] = surfaceMode === "wood" && seededRand(s * 41.7) > 0.5 ? -1 : 1; // u flip
        uvOffsets[i * 4 + 3] = seededRand(s * 53.9) > 0.5 ? -1 : 1; // v flip
      }
      unitGeom.setAttribute("aUvTransform", new THREE.InstancedBufferAttribute(uvOffsets, 4));

      const finTex = createFinishTextures(
        THREE,
        surfaceMode,
        surfaceMode === "wood" ? woodFinish : tileFinish,
      );
      const finMat = new THREE.MeshStandardMaterial({
        map: finTex.map,
        bumpMap: finTex.bump,
        bumpScale: surfaceMode === "wood" ? 0.003 : 0.0022,
        roughnessMap: finTex.rough,
        roughness: surfaceMode === "wood" ? 0.54 : 0.48,
        metalness: 0.02,
      });

      // Anti-tiling UV shift/flip per instance right inside MeshStandardMaterial's vertex shader
      finMat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          `attribute vec4 aUvTransform;\n` +
          shader.vertexShader.replace(
            "#include <uv_vertex>",
            `#include <uv_vertex>
            #ifdef USE_MAP
              vMapUv = vec2(
                vMapUv.x * aUvTransform.z + aUvTransform.x,
                vMapUv.y * aUvTransform.w + aUvTransform.y
              );
            #endif`,
          );
      };

      const instMesh = new THREE.InstancedMesh(unitGeom, finMat, filteredPieces.length);
      instMesh.castShadow = true;
      instMesh.receiveShadow = true;

      const dummy = new THREE.Object3D();
      // Clip angled cuts and inside corners before extrusion so exported meshes fit too.
      const border: import("three").Shape[] = [];
      const edgeX = L / 2 - perimeterGapMm / 1000;
      const edgeZ = W / 2 - perimeterGapMm / 1000;
      const topBaseY = slabH + midH + finH / 2;
      pieceMetaList = [];

      for (let i = 0; i < filteredPieces.length; i++) {
        const p = filteredPieces[i]!;
        const px = p.cxMm / 1000 - L / 2;
        const pz = p.cyMm / 1000 - W / 2;
        const sx = Math.max(p.lengthMm * 0.0009, p.lengthMm / 1000 - gapM);
        const sz = Math.max(p.widthMm * 0.0009, p.widthMm / 1000 - gapM);
        if (!p.whole && (isL || Math.abs(Math.sin(2 * p.rotationRad)) > 0.01)) {
          const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z]) =>
            new THREE.Vector2(x! * sx / 2, z! * sz / 2)
              .rotateAround(new THREE.Vector2(), p.rotationRad).add(new THREE.Vector2(px, pz)));
          const clip = (right: number, top: number, bottom: number) => {
            let poly = corners;
            for (const [axis, limit, sign] of [
              ["x", -edgeX, -1], ["x", right, 1], ["y", top, -1], ["y", bottom, 1]
            ] as const) {
              poly = poly.flatMap((a, j) => {
                const b = poly[(j + 1) % poly.length]!;
                const inside = (a[axis] - limit) * sign <= 0;
                const points = inside ? [a] : [];
                if (inside !== ((b[axis] - limit) * sign <= 0)) {
                  points.push(a.clone().lerp(b, (limit - a[axis]) / (b[axis] - a[axis])));
                }
                return points;
              });
            }
            if (poly.length >= 3 && Math.abs(THREE.ShapeUtils.area(poly)) > 1e-12) {
              if(!polygons.has(p))polygons.set(p,[]);
              polygons.get(p)!.push(poly);
              border.push(new THREE.Shape(poly.map(v => new THREE.Vector2(v.x, -v.y))));
            }
          };
          clip(edgeX, -edgeZ, edgeZ - cutW);
          if (isL) clip(edgeX - cutL, edgeZ - cutW, edgeZ);
          continue;
        }

        dummy.position.set(px, topBaseY, pz);
        // Subtle ±0.12° micro-tilt per board so specular light shimmers naturally across planks
        const tiltX = (seededRand((i + 1) * 3.9) - 0.5) * 0.0042;
        const tiltZ = (seededRand((i + 1) * 6.1) - 0.5) * 0.0042;
        const flip180 = surfaceMode === "wood" && seededRand((i + 1) * 11.3) > 0.5 ? Math.PI : 0;
        dummy.rotation.set(tiltX, -p.rotationRad + flip180, tiltZ);
        dummy.scale.set(sx, finH, sz);
        dummy.updateMatrix();
        instMesh.setMatrixAt(pieceMetaList.length, dummy.matrix);
        pieceMetaList.push({ whole: p.whole, seed: i + 1 });
      }
      // A single line batch keeps seams legible at room scale, without changing fabrication sizes.
      const edges:number[]=[];
      for(const p of filteredPieces){
        const loops=faceLoops(p);
        for(const loop of loops)loop.forEach((v,j)=>{
          const end=loop[(j+1)%loop.length]!;
          edges.push(v.x,surfaceY+.002,v.y,end.x,surfaceY+.002,end.y);
        });
      }
      const lines=new THREE.BufferGeometry();
      lines.setAttribute("position",new THREE.Float32BufferAttribute(edges,3));
      joints=new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:0x362a21,transparent:true,opacity:surfaceMode==="wood" ? .33 : .47,depthWrite:false}));
      scene?.add(joints);
      instMesh.count = pieceMetaList.length;
      if (border.length) {
        borderMaterial = finMat.clone();
        const geometry = new THREE.ExtrudeGeometry(border, { depth: finH, bevelEnabled: false });
        geometry.rotateX(-Math.PI / 2);
        const trim = new THREE.Mesh(geometry, borderMaterial);
        trim.position.y = slabH + midH;
        trim.receiveShadow = true;
        dioramaRoot.add(trim);
      }
      instMesh.instanceMatrix.needsUpdate = true;
      pieceInstancedMesh = instMesh;
      dioramaRoot.add(instMesh);
      applyPieceColors();
    }

    // 4. DOLLHOUSE CUTAWAY CONTEXT WALLS (~1.0 m tall, 120 mm thick, baseboard, top section cap & doorway!)
    const wallH = 1.02;
    const wallT = 0.12;
    const baseY = slabH;
    const baseTrimH = 0.085;
    const baseTrimT = 0.016;

    const addWallSegment = (
      x: number,
      z: number,
      segLen: number,
      alongZ: boolean,
      nx: number,
      nz: number,
      withDoorway = false,
    ) => {
      const grp = new THREE.Group();
      const plasterMat = new THREE.MeshStandardMaterial({
        color: 0xece7de,
        roughness: 0.88,
        metalness: 0.0,
        transparent: true,
        opacity: 1,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x3b3733,
        roughness: 0.9,
        metalness: 0.05,
        transparent: true,
        opacity: 1,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xf7f4ee,
        roughness: 0.45,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
      });
      const studMat = new THREE.MeshStandardMaterial({
        color: 0xc9a06c,
        roughness: 0.8,
        transparent: true,
        opacity: 1,
      });

      const mats = [plasterMat, capMat, trimMat, studMat];

      const buildSolidSpan = (centerOffset: number, spanLen: number) => {
        if (spanLen < 0.05) return;
        const bw = alongZ ? wallT : spanLen;
        const bd = alongZ ? spanLen : wallT;
        const wx = alongZ ? x : x + centerOffset;
        const wz = alongZ ? z + centerOffset : z;

        // Main wall body
        const bodyGeom = new THREE.BoxGeometry(bw, wallH, bd);
        const bodyMesh = new THREE.Mesh(bodyGeom, plasterMat);
        bodyMesh.position.set(wx, baseY + wallH / 2, wz);
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        grp.add(bodyMesh);

        // Architectural dark cross-section cap on top of cutaway wall
        const capGeom = new THREE.BoxGeometry(bw + 0.002, 0.012, bd + 0.002);
        const capMesh = new THREE.Mesh(capGeom, capMat);
        capMesh.position.set(wx, baseY + wallH + 0.006, wz);
        grp.add(capMesh);

        // Timber framing studs visible along the cut-wall top section (every ~400 mm!)
        const studSpacing = 0.42;
        const studCount = Math.max(1, Math.floor(spanLen / studSpacing));
        for (let s = 0; s < studCount; s++) {
          const offset = -spanLen / 2 + (s + 0.5) * (spanLen / studCount);
          const studGeom = new THREE.BoxGeometry(
            alongZ ? wallT * 0.65 : 0.045,
            0.015,
            alongZ ? 0.045 : wallT * 0.65,
          );
          const studMesh = new THREE.Mesh(studGeom, studMat);
          studMesh.position.set(
            alongZ ? wx : wx + offset,
            baseY + wallH + 0.007,
            alongZ ? wz + offset : wz,
          );
          grp.add(studMesh);
        }

        // Interior baseboard along floor perimeter
        const innerOffset = (wallT / 2 + baseTrimT / 2) * -1;
        const trimGeom = new THREE.BoxGeometry(
          alongZ ? baseTrimT : spanLen,
          baseTrimH,
          alongZ ? spanLen : baseTrimT,
        );
        const trimMesh = new THREE.Mesh(trimGeom, trimMat);
        trimMesh.position.set(
          wx + nx * innerOffset,
          baseY + midH + finH + baseTrimH / 2,
          wz + nz * innerOffset,
        );
        trimMesh.receiveShadow = true;
        grp.add(trimMesh);
      };

      if (withDoorway && segLen > 1.7) {
        // Leave a realistic 0.90 m doorway cutout offset neatly on the back wall
        const doorW = 0.9;
        const leftLen = (segLen - doorW) * 0.38;
        const rightLen = segLen - doorW - leftLen;
        buildSolidSpan(-segLen / 2 + leftLen / 2, leftLen);
        buildSolidSpan(segLen / 2 - rightLen / 2, rightLen);

        // Door jamb casings on both sides of the opening
        const jambX1 = -segLen / 2 + leftLen;
        const jambX2 = jambX1 + doorW;
        for (const jPos of [jambX1, jambX2]) {
          const jGeom = new THREE.BoxGeometry(
            alongZ ? wallT + 0.016 : 0.032,
            wallH + 0.01,
            alongZ ? 0.032 : wallT + 0.016,
          );
          const jMesh = new THREE.Mesh(jGeom, studMat);
          jMesh.position.set(
            alongZ ? x : x + jPos,
            baseY + wallH / 2,
            alongZ ? z + jPos : z,
          );
          grp.add(jMesh);
        }
      } else {
        buildSolidSpan(0, segLen);
      }

      dioramaRoot!.add(grp);
      wallEntries.push({ group: grp, nx, nz, materials: mats });
    };

    // North wall (-Z, with doorway for human scale!)
    addWallSegment(0, -W / 2 - wallT / 2, L + wallT * 2, false, 0, -1, true);
    // West wall (-X)
    addWallSegment(-L / 2 - wallT / 2, 0, W, true, -1, 0, false);
    // East wall (+X) & South wall (+Z) — auto-hidden when camera faces them from front-right!
    if (!isL) {
      addWallSegment(L / 2 + wallT / 2, 0, W, true, 1, 0, false);
      addWallSegment(0, W / 2 + wallT / 2, L + wallT * 2, false, 0, 1, false);
    } else {
      const eastLen = W - cutW;
      const southLen = L - cutL;
      addWallSegment(L / 2 + wallT / 2, -W / 2 + eastLen / 2, eastLen, true, 1, 0, false);
      addWallSegment(-L / 2 + southLen / 2, W / 2 + wallT / 2, southLen + wallT, false, 0, 1, false);
    }

    // 5. STUDIO CONTACT SHADOW PLANE (floating architectural diorama look)
    const shadowPlaneGeom = new THREE.PlaneGeometry(Math.max(L, W) * 4.5, Math.max(L, W) * 4.5);
    shadowPlaneGeom.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.18 });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeom, shadowMat);
    shadowPlane.position.y = -0.002;
    shadowPlane.receiveShadow = true;
    dioramaRoot.add(shadowPlane);
  }

  function updateWallVisibility(dt: number, snap = false) {
    if (!camera || !controls) return;
    const camDirX = camera.position.x - controls.target.x;
    const camDirZ = camera.position.z - controls.target.z;
    const horizLen = Math.hypot(camDirX, camDirZ);
    const isTopDown = cameraPreset === "top" || horizLen < 0.45;

    for (const entry of wallEntries) {
      const dot =
        horizLen > 0.01 ? (entry.nx * camDirX + entry.nz * camDirZ) / horizLen : 1;
      const shouldHide = !showWalls || isTopDown || dot > 0.14;
      const targetOpacity = shouldHide ? 0 : 1;
      const curr = entry.materials[0]?.opacity ?? 1;
      if(Math.abs(targetOpacity-curr)>.001)dirty=true;
      const next = snap ? targetOpacity : curr + (targetOpacity - curr) * Math.min(1, dt * 12);
      for (const m of entry.materials) {
        m.opacity = next;
        m.depthWrite = next > 0.5;
      }
      entry.group.visible = next > 0.03;
    }
  }

  function flyToPreset(preset: "cutaway" | "top", instant = false) {
    dirty=true;
    cameraPreset = preset;
    instant = instant || prefersReducedMotion();
    if (!camera || !controls || !threeMod) return;
    const THREE = threeMod;
    const L = Math.max(0.001, roomLengthMm / 1000);
    const W = Math.max(0.001, roomWidthMm / 1000);
    const aspect = Math.max(0.25, camera.aspect || 1.6);

    let goalPos: import("three").Vector3;
    let goalTarget: import("three").Vector3;
    let goalFov: number;
    if (preset === "top") {
      // Strictly vertical axis-aligned top-down blueprint view (North = up, zero 45° skew!)
      goalFov = 18;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(goalFov / 2));
      const reqHForW = (W * 0.66) / halfTan;
      const reqHForL = (L * 0.62) / (halfTan * aspect);
      const heightNeeded = Math.max(3.8, reqHForW, reqHForL);
      goalPos = new THREE.Vector3(0, heightNeeded, 0.002);
      goalTarget = new THREE.Vector3(0, 0.08, 0);
    } else {
      // Architectural isometric 45° cutaway with generous vertical breathing room for 1.0 m dollhouse walls
      goalFov = 32;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(goalFov / 2));
      const diag = Math.hypot(L, W);
      const verticalExtent = diag * 0.42 + 1.25;
      const dist = Math.max(3.8, (verticalExtent * 0.78) / halfTan, (L+W)*.405/(halfTan*aspect*1.12));
      goalPos = new THREE.Vector3(dist * 0.72, dist * 0.64, dist * 0.72);
      goalTarget = new THREE.Vector3(0, 0.28, 0);
    }

    if (instant) {
      camera.position.copy(goalPos);
      camera.fov = goalFov;
      camera.updateProjectionMatrix();
      controls.target.copy(goalTarget);
      controls.update();
      updateWallVisibility(1, true);
      camAnimActive = false;
      return;
    }

    camStartPos = camera.position.clone();
    camTargetPos = goalPos;
    targetStart = controls.target.clone();
    targetEnd = goalTarget;
    fovStart = camera.fov;
    fovEnd = goalFov;
    camAnimT = 0;
    camAnimActive = true;
  }

  onMount(() => {
    let active = true;

    async function initThree() {
      try {
        const [THREE, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
          import("three"),
          import("three/examples/jsm/controls/OrbitControls.js"),
          import("three/examples/jsm/environments/RoomEnvironment.js"),
        ]);
        if (!active || disposed || !containerEl) return;

        threeMod = THREE;

        const width = Math.max(280, containerEl.clientWidth || 640);
        const height = Math.max(280, containerEl.clientHeight || 420);

        const webgl = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: "high-performance",
        });
        webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        webgl.setSize(width, height);
        webgl.shadowMap.enabled = true;
        webgl.shadowMap.type = THREE.PCFShadowMap;
        webgl.toneMapping = THREE.ACESFilmicToneMapping;
        webgl.toneMappingExposure = 0.96;
        containerEl.appendChild(webgl.domElement);
        renderer = webgl;
        webgl.domElement.addEventListener("pointerdown",down);
        webgl.domElement.addEventListener("pointermove",move);
        webgl.domElement.addEventListener("pointerup",inspect);

        const scn = new THREE.Scene();
        scene = scn;
        applySceneBackdrop();

        // Studio PBR Environment Reflections (zero external HDRI downloads!)
        const pmrem = new THREE.PMREMGenerator(webgl);
        const roomEnv = new RoomEnvironment();
        envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
        scn.environment = envRenderTarget.texture;
        scn.environmentIntensity = 0.3;
        roomEnv.dispose();
        pmrem.dispose();

        // Studio Lighting: Balanced Soft Hemisphere + Shadow-Casting Key Light + Cool Rim Fill
        const hemi = new THREE.HemisphereLight(0xfffaf2, 0x7c8088, 0.78);
        scn.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.12);
        keyLight.position.set(4.5, 7.6, 6.2);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 28;
        const shadowRange = 6.5;
        keyLight.shadow.camera.left = -shadowRange;
        keyLight.shadow.camera.right = shadowRange;
        keyLight.shadow.camera.top = shadowRange;
        keyLight.shadow.camera.bottom = -shadowRange;
        keyLight.shadow.bias = -0.0004;
        keyLight.shadow.radius = 3.5;
        scn.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xd9e6f7, 0.42);
        rimLight.position.set(-5.0, 4.5, -4.5);
        scn.add(rimLight);

        const cam = new THREE.PerspectiveCamera(32, width / height, 0.05, 1500);
        camera = cam;

        const ctrl = new OrbitControls(cam, webgl.domElement);
        ctrl.enableDamping = true;
        ctrl.dampingFactor = 0.07;
        ctrl.maxPolarAngle = Math.PI / 2 - 0.04;
        ctrl.minDistance = 1.1;
        ctrl.maxDistance = 1200;
        // Stop smooth preset flight if user grabs orbit manually
        ctrl.addEventListener("start", () => {
          camAnimActive = false;
        });
        controls = ctrl;
        ctrl.addEventListener("change",()=>{dirty=true;});

        dioramaRoot = new THREE.Group();
        scn.add(dioramaRoot);

        rebuildDiorama();
        flyToPreset(cameraPreset, true);
        loading = false;

        // Track container resize cleanly
        resizeObserver = new ResizeObserver(() => {
          if (!containerEl || !renderer || !camera) return;
          const w = Math.max(240, containerEl.clientWidth);
          const h = Math.max(240, containerEl.clientHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          flyToPreset(cameraPreset,true);
        });
        resizeObserver.observe(containerEl);

        // Track site light/dark theme switches live
        themeObserver = new MutationObserver(() => {applySceneBackdrop();dirty=true;});
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class", "data-theme"],
        });

        let lastTime = performance.now();
        const animate = (now: number) => {
          if (disposed || !renderer || !scene || !camera || !controls) return;
          animFrameId = requestAnimationFrame(animate);
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;

          if(document.hidden)return;
          if(camAnimActive)dirty=true;
          // Smooth camera preset flight
          if (camAnimActive && camStartPos && camTargetPos && targetStart && targetEnd) {
            camAnimT = Math.min(1, camAnimT + dt * 2.1);
            const ease = 1 - Math.pow(1 - camAnimT, 3);
            camera.position.lerpVectors(camStartPos, camTargetPos, ease);
            controls.target.lerpVectors(targetStart, targetEnd, ease);
            camera.fov = fovStart + (fovEnd - fovStart) * ease;
            camera.updateProjectionMatrix();
            if (camAnimT >= 1) camAnimActive = false;
          }

          controls.update();
          updateWallVisibility(dt, false);
          if(dirty){renderer.render(scene, camera);dirty=false;}
        };
        animFrameId = requestAnimationFrame(animate);
      } catch (err) {
        loading = false;
        webglError =
          err instanceof Error
            ? `3D WebGL preview unavailable (${err.message}). Switch back to 2D Plan.`
            : "3D WebGL preview unavailable on this device.";
      }
    }

    void initThree();

    return () => {
      active = false;
    };
  });

  // Reactive geometry rebuild when room/layout/cutaway/finish changes
  $effect(() => {
    // Track reactive dependencies explicitly
    void surfaceMode;
    void roomLengthMm;
    void roomWidthMm;
    void roomShape;
    void cutoutLengthMm;
    void cutoutWidthMm;
    void pieces;
    void perimeterGapMm;
    void jointGapMm;
    void finishThicknessMm;
    void includeUnderlayment;
    void cutawayEnabled;
    void woodFinish;
    void tileFinish;

    if (dioramaRoot && threeMod) {
      untrack(()=>{rebuildDiorama();updateWallVisibility(1,true);});
    }
  });

  $effect(()=>{
    void roomLengthMm;void roomWidthMm;
    untrack(()=>{if(camera)flyToPreset(cameraPreset,true);});
  });

  // Instant 0ms color swap when toggling Realism <-> Cut Map
  $effect(() => {
    void visualMode;
    if (pieceInstancedMesh && threeMod) {
      applyPieceColors();
    }
  });

  onDestroy(() => {
    disposed = true;
    if(animFrameId)cancelAnimationFrame(animFrameId);
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    clearDiorama();
    envRenderTarget?.dispose();
    controls?.dispose();
    if (renderer) {
      renderer.domElement.removeEventListener("pointerdown",down);
      renderer.domElement.removeEventListener("pointermove",move);
      renderer.domElement.removeEventListener("pointerup",inspect);
      renderer.dispose();
      renderer.domElement.remove();
    }
  });
</script>

<svelte:window onkeydown={e=>{if(e.key==="Escape")full=false;}}/>
<div class:full class="floor-view relative overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]">
  <div class="quick">
    <div class="camera-actions">
    <button type="button" onclick={()=>full=!full}>{full?"Exit full screen":"Full screen"}</button>
    <button type="button" aria-label="Zoom in" onclick={()=>zoom(.82)}>+</button>
    <button type="button" aria-label="Zoom out" onclick={()=>zoom(1/.82)}>−</button>
    <button type="button" aria-pressed={showWalls} onclick={()=>showWalls=!showWalls}>Walls</button>
    </div>
    {#if editor}<div class="surface-options">{@render editor()}</div>{/if}
  </div>
  <!-- Floating Architectural HUD Controls (Top Bar) -->
  <div class="toolbar flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs">
    <!-- Camera Presets -->
    <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-semibold">
      <button
        type="button"
        aria-pressed={cameraPreset === "cutaway"}
        onclick={() => flyToPreset("cutaway")}
        class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'cutaway'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Box class="h-3.5 w-3.5" />
        Iso 3D
      </button>
      <button
        type="button"
        aria-pressed={cameraPreset === "top"}
        onclick={() => flyToPreset("top")}
        class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors {cameraPreset === 'top'
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Layers class="h-3.5 w-3.5" />
        Top View
      </button>
    </div>

    <!-- Realism vs Cut Map Toggle -->
    <div class="flex flex-wrap items-center gap-2">
      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-semibold">
        <button
          type="button"
          onclick={() => (visualMode = "realism")}
          class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors {visualMode === 'realism'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          <Eye class="h-3.5 w-3.5" />
          Realism
        </button>
        <button
          type="button"
          onclick={() => (visualMode = "cutmap")}
          class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors {visualMode === 'cutmap'
            ? 'bg-[var(--bg-surface)] text-[var(--accent-brass)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          <Scissors class="h-3.5 w-3.5" />
          Cut Map
        </button>
      </div>

      <!-- Surface Finish Swatches (in Realism mode) -->
      {#if visualMode === "realism"}
        <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1">
          {#if surfaceMode === "wood"}
            {#each ([
              { id: "oak", label: "Natural Oak", color: "#c89f72" },
              { id: "walnut", label: "Warm Walnut", color: "#78533b" },
              { id: "ash", label: "Nordic Ash", color: "#d6cab8" },
            ] as const) as sw (sw.id)}
              <button
                type="button"
                onclick={() => (woodFinish = sw.id)}
                title={sw.label}
                aria-label={sw.label}
                class="rounded-full border transition-transform {woodFinish === sw.id
                  ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
                  : 'border-black/25'}"
                style={`background:${sw.color};min-height:18px;height:18px;width:18px;`}
              ></button>
            {/each}
          {:else}
            {#each ([
              { id: "porcelain", label: "Matte Porcelain", color: "#e6e2da" },
              { id: "travertine", label: "Warm Travertine", color: "#d9ccb7" },
              { id: "slate", label: "Charcoal Slate", color: "#5b6066" },
            ] as const) as sw (sw.id)}
              <button
                type="button"
                onclick={() => (tileFinish = sw.id)}
                title={sw.label}
                aria-label={sw.label}
                class="rounded-full border transition-transform {tileFinish === sw.id
                  ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
                  : 'border-black/25'}"
                style={`background:${sw.color};min-height:18px;height:18px;width:18px;`}
              ></button>
            {/each}
          {/if}
        </div>
      {/if}

      <button
        type="button"
        onclick={() => (cutawayEnabled = !cutawayEnabled)}
        class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {cutawayEnabled
          ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}"
        title="Toggle stepped corner cross-section revealing concrete slab and underlayment/mortar"
      >
        Cutaway: {cutawayEnabled ? "On" : "Off"}
      </button>

      <button
        type="button"
        onclick={() => void handleExportGlb()}
        title="Export interactive 3D cutaway model as .GLB"
        class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
      >
        <Download class="h-3 w-3 text-[var(--accent-brass)]" />
        {ui.exportGlb}
      </button>

      <button
        type="button"
        onclick={() => flyToPreset(cameraPreset)}
        aria-label="Reset 3D camera"
        title="Reset camera angle"
        class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-brass)] hover:text-[var(--text-primary)]"
      >
        <RotateCcw class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>

  <!-- Three.js WebGL Canvas Container -->
  <div class="viewport relative h-[360px] w-full sm:h-[420px]" bind:this={containerEl}>
    {#if loading}
      <div class="absolute inset-0 flex items-center justify-center bg-[var(--bg-subtle)]/80 text-xs font-medium text-[var(--text-secondary)]">
        Building 3D architectural floor cutaway…
      </div>
    {/if}
    {#if webglError}
      <div class="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-red-700 dark:text-red-300">
        {webglError} <button type="button" onclick={fallback}>Use 2D plan</button>
      </div>
    {/if}

    <!-- Bottom Legend Pill Overlay -->
    <div class="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div class="pointer-events-auto inline-flex flex-wrap items-center gap-2.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/92 px-3 py-1 font-mono-num text-[var(--text-secondary)] backdrop-blur-xs">
        {#if visualMode === "cutmap"}
          <span class="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#529172]"></span>
            Full ({wholeCount})
          </span>
          <span class="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#e86c28]"></span>
            Cut ({cutCount})
          </span>
        {:else}
          <span>Slab 90 mm</span>
          <span>·</span>
          {#if surfaceMode === "tile"}
            <span>Notched Thinset 5.5 mm</span>
            <span>·</span>
            <span>Tile {finishThicknessMm.toFixed(0)} mm</span>
          {:else}
            {#if includeUnderlayment}
              <span class="text-emerald-700 dark:text-emerald-400">Underlay 4.5 mm</span>
              <span>·</span>
            {/if}
            <span>Plank {finishThicknessMm} mm</span>
          {/if}
        {/if}
      </div>

      <span class="hidden rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[10px] text-[var(--text-secondary)] backdrop-blur-xs sm:inline">
        Drag to orbit · Scroll to zoom · Walls auto-hide
      </span>
    </div>
  </div>
  <div class="detail" aria-live="polite">
    {info || (surfaceMode==="tile"?"Select a tile to inspect it":"Select a plank to inspect it")}
    {#if truncated}<strong> · Partial preview. Use the estimate for totals.</strong>{/if}
  </div>
</div>
<style>
  .floor-view{background:var(--bg-surface,#24211e)}
  .camera-actions,.surface-options{display:contents}
  .quick,.detail{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:8px;font-size:13px;font-weight:600}
  .floor-view button,.quick :global(select){min-height:44px!important;min-width:44px;cursor:pointer}
  .quick button,.quick :global(select){border:1px solid var(--border-structural);border-radius:11px;padding:0 10px}
  .quick :global(select){min-width:0;max-width:100%;background:var(--bg-surface,#24211e)}
  .quick button[aria-pressed=true]{background:#ffbc70;color:#271c0c}
  .floor-view .viewport :global(canvas){display:block;touch-action:none!important}
  .floor-view.full{position:fixed;inset:0;z-index:9999;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;margin:0!important}
  .full .viewport{height:100%;min-height:0}
  .full .toolbar{max-height:24dvh;overflow:auto}
  :global(body:has(.floor-view.full)){overflow:hidden}
  @media(max-width:639px){
    .floor-view:not(.full){display:flex;flex-direction:column}
    .floor-view:not(.full) .quick{display:contents}
    .floor-view:not(.full) .camera-actions,
    .floor-view:not(.full) .surface-options{display:flex;flex-wrap:wrap;gap:5px;padding:8px;font-size:13px;font-weight:600}
    .floor-view:not(.full) .surface-options{order:1}
    .floor-view:not(.full) .surface-options :global(select){flex-basis:135px}
    .floor-view:not(.full) .detail{order:2}
    .floor-view:not(.full) .toolbar{order:3}
    .floor-view:not(.full) .viewport{height:clamp(245px,40svh,360px)}
    .full .toolbar{max-height:130px;overflow:auto}
    .quick :global(select){flex:1 1 98px}
    .quick button{padding:0 6px}
  }
  @media(orientation:landscape) and (max-height:550px){
    .floor-view.full{grid-template-columns: minmax(0,1fr) 260px;grid-template-rows:auto minmax(0,1fr) auto}
    .full .toolbar{max-height:none;align-content:start}
    .full .viewport{grid-area:1/1/3/2}
    .full .detail{grid-area:3/1/4/3}
  }
</style>
