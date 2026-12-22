<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount, onDestroy } from "svelte";
  import {
    AlertTriangle,
    Check,
    ChevronDown,
    Download,
    ExternalLink,
    FileDown,
    FolderPlus,
    Plus,
    Share2,
    Trash2,
  } from "@lucide/svelte";
  import {
    computeRoom3d,
    createDefaultRoom3dInput,
    decodeShareState,
    formatArea,
    formatLinear,
    formatMm,
    ROOM3D_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type Room3DInput,
    type RoomFloorFinish,
    type RoomOpening3D,
    type RoomWallFinish,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadRoom3dPdf } from "../../lib/pdf-export";
  import { exportObject3DToGlb } from "../../lib/glb-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let input = $state<Room3DInput>(createDefaultRoom3dInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let viewTab = $state<"3d" | "2d">("3d");
  let cameraPreset = $state<"iso" | "front" | "top" | "eye">("iso");
  let showSouthWall = $state(false);
  let quoteMode = $state<"shop" | "client">("shop");
  let showMathProof = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  let canvasContainer = $state<HTMLDivElement | null>(null);
  let threeReady = $state(false);
  let threeError = $state<string | null>(null);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(ROOM3D_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<Room3DInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeRoom3d(effectiveInput));
  const markupMult = $derived(quoteMode === "client" ? 1.15 : 1);

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol, markupMult));

  // Lazy-loaded Three.js runtime handles
  let THREE_MOD: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let roomGroup: import("three").Group | null = null;
  let animFrameId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let intersectionObserver: IntersectionObserver | null = null;
  let handleVisibilityChange: (() => void) | null = null;
  let isVisible = true;
  let isTabActive = true;
  let isInteracting = false;
  let settleFrames = 0;
  let pendingRender = false;

  function renderFrame() {
    animFrameId = 0;
    if (!renderer || !scene || !camera || !isVisible || !isTabActive) {
      pendingRender = true;
      return;
    }
    pendingRender = false;
    controls?.update();
    renderer.render(scene, camera);
    if (settleFrames > 0) settleFrames -= 1;
    if (isInteracting || settleFrames > 0) {
      animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  function scheduleRender(frames = 1) {
    settleFrames = Math.max(settleFrames, frames);
    if (!renderer || !scene || !camera) return;
    if (!isVisible || !isTabActive) {
      pendingRender = true;
      return;
    }
    if (!animFrameId) {
      animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  function makeFloorTexture(THREE: typeof import("three"), finish: RoomFloorFinish) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    if (finish === "tile") {
      ctx.fillStyle = "#ebe8e1";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "#b5aea2";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 124);
      ctx.strokeRect(130, 2, 124, 124);
      ctx.strokeRect(2, 130, 124, 124);
      ctx.strokeRect(130, 130, 124, 124);
    } else {
      ctx.fillStyle = finish === "lvp" ? "#cfa977" : "#875a34";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = finish === "lvp" ? "#a6804f" : "#5a391e";
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      for (let y = 8; y < 256; y += 16) {
        ctx.fillStyle = "rgba(255,245,230,0.06)";
        ctx.fillRect(0, y, 256, 4);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeWallTexture(THREE: typeof import("three"), finish: RoomWallFinish) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    if (finish === "bathroom-tile") {
      ctx.fillStyle = "#f4f2ed";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "#d1ccc2";
      ctx.lineWidth = 3;
      for (let y = 0; y < 256; y += 42) {
        for (let x = 0; x < 256; x += 85) {
          ctx.strokeRect(x + ((y / 42) % 2 === 1 ? 42 : 0), y, 85, 42);
        }
      }
    } else if (finish === "wood-slats") {
      ctx.fillStyle = "#26201a";
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#c2925e";
      for (let x = 4; x < 256; x += 20) {
        ctx.fillRect(x, 0, 11, 256);
      }
    } else {
      ctx.fillStyle = "#f3efe8";
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildWallWithOpenings(
    THREE: typeof import("three"),
    lengthM: number,
    heightM: number,
    openings: RoomOpening3D[],
    material: import("three").Material,
  ) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(lengthM, 0);
    shape.lineTo(lengthM, heightM);
    shape.lineTo(0, heightM);
    shape.closePath();

    for (const op of openings) {
      const ox = Math.max(0.05, Math.min(lengthM - 0.1, op.offsetMm / 1000));
      const ow = Math.min(lengthM - ox - 0.05, op.widthMm / 1000);
      const oy = Math.max(0, op.sillHeightMm / 1000);
      const oh = Math.min(heightM - oy - 0.05, op.heightMm / 1000);
      if (ow <= 0.1 || oh <= 0.1) continue;

      const hole = new THREE.Path();
      hole.moveTo(ox, oy);
      hole.lineTo(ox + ow, oy);
      hole.lineTo(ox + ow, oy + oh);
      hole.lineTo(ox, oy + oh);
      hole.closePath();
      shape.holes.push(hole);
    }

    const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    const mesh = new THREE.Mesh(geom, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function disposeGroup(g: import("three").Group) {
    g.traverse((obj) => {
      if ("geometry" in obj && obj.geometry) {
        (obj.geometry as import("three").BufferGeometry).dispose();
      }
      if ("material" in obj && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if ("map" in m && m.map) (m.map as import("three").Texture).dispose();
          m.dispose();
        }
      }
    });
  }

  function rebuildRoomMesh() {
    if (!THREE_MOD || !scene || !roomGroup) return;
    const THREE = THREE_MOD;

    scene.remove(roomGroup);
    disposeGroup(roomGroup);

    const group = new THREE.Group();
    const L = result.input.roomLengthMm / 1000;
    const W = result.input.roomWidthMm / 1000;
    const H = result.input.ceilingHeightMm / 1000;
    const isL = result.input.roomShape === "l-shape";
    const cL = (result.input.cutoutLengthMm ?? 0) / 1000;
    const cW = (result.input.cutoutWidthMm ?? 0) / 1000;

    // Floor (Rectangle or extruded L-Shape)
    const floorTex = makeFloorTexture(THREE, result.input.floorFinish);
    floorTex.repeat.set(Math.max(1, L / 0.8), Math.max(1, W / 0.8));
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65 });
    let floorMesh: import("three").Mesh;
    if (isL && cL > 0.2 && cW > 0.2) {
      const floorShape = new THREE.Shape();
      floorShape.moveTo(-L / 2, W / 2);
      floorShape.lineTo(L / 2, W / 2);
      floorShape.lineTo(L / 2, -(W / 2 - cW));
      floorShape.lineTo(L / 2 - cL, -(W / 2 - cW));
      floorShape.lineTo(L / 2 - cL, -W / 2);
      floorShape.lineTo(-L / 2, -W / 2);
      floorShape.closePath();
      const floorGeom = new THREE.ExtrudeGeometry(floorShape, { depth: 0.08, bevelEnabled: false });
      floorGeom.rotateX(-Math.PI / 2);
      floorMesh = new THREE.Mesh(floorGeom, floorMat);
      floorMesh.position.set(0, -0.08, 0);
    } else {
      floorMesh = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, W), floorMat);
      floorMesh.position.set(0, -0.04, 0);
    }
    floorMesh.receiveShadow = true;
    floorMesh.castShadow = true;
    group.add(floorMesh);

    const wallTex = makeWallTexture(THREE, result.input.wallFinish);
    wallTex.repeat.set(Math.max(1, L / 1.5), Math.max(1, H / 1.5));
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 });

    // North (-Z)
    const northOps = result.input.openings.filter((o) => o.wall === "north");
    const north = buildWallWithOpenings(THREE, L, H, northOps, wallMat);
    north.position.set(-L / 2, 0, -W / 2 - 0.1);
    group.add(north);

    // West (-X)
    const westOps = result.input.openings.filter((o) => o.wall === "west");
    const west = buildWallWithOpenings(THREE, W, H, westOps, wallMat);
    west.rotation.y = Math.PI / 2;
    west.position.set(-L / 2 - 0.1, 0, W / 2);
    group.add(west);

    // East (+X)
    const eastLen = isL ? Math.max(0.3, W - cW) : W;
    const eastOps = result.input.openings.filter((o) => o.wall === "east");
    const east = buildWallWithOpenings(THREE, eastLen, H, eastOps, wallMat);
    east.rotation.y = -Math.PI / 2;
    east.position.set(L / 2 + 0.1, 0, -W / 2);
    group.add(east);

    if (isL && cL > 0.2 && cW > 0.2) {
      const innerSouth = buildWallWithOpenings(THREE, cL, H, [], wallMat);
      innerSouth.rotation.y = Math.PI;
      innerSouth.position.set(L / 2, 0, W / 2 - cW + 0.1);
      group.add(innerSouth);

      const innerEast = buildWallWithOpenings(THREE, cW, H, [], wallMat);
      innerEast.rotation.y = -Math.PI / 2;
      innerEast.position.set(L / 2 - cL + 0.1, 0, W / 2 - cW);
      group.add(innerEast);
    }

    if (showSouthWall) {
      const southLen = isL ? Math.max(0.3, L - cL) : L;
      const southOps = result.input.openings.filter((o) => o.wall === "south");
      const south = buildWallWithOpenings(THREE, southLen, H, southOps, wallMat);
      south.rotation.y = Math.PI;
      south.position.set(isL ? L / 2 - cL : L / 2, 0, W / 2 + 0.1);
      group.add(south);
    }

    // Subtle perspective grid + soft shadow floor catcher
    const gridHelper = new THREE.GridHelper(16, 24, 0x8d8277, 0x5c534a);
    gridHelper.position.y = -0.1;
    (gridHelper.material as import("three").Material).opacity = 0.22;
    (gridHelper.material as import("three").Material).transparent = true;
    group.add(gridHelper);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.095;
    shadowPlane.receiveShadow = true;
    group.add(shadowPlane);

    roomGroup = group;
    scene.add(group);
    scheduleRender(2);
  }

  function applyCameraPreset(preset: "iso" | "front" | "top" | "eye") {
    viewTab = "3d";
    cameraPreset = preset;
    if (!camera || !controls) return;
    const L = result.input.roomLengthMm / 1000;
    const W = result.input.roomWidthMm / 1000;
    const span = Math.max(L, W);

    if (preset === "top") {
      camera.position.set(0, span * 1.9, 0.01);
      controls.target.set(0, 0, 0);
    } else if (preset === "front") {
      camera.position.set(0, 1.5, span * 1.45);
      controls.target.set(0, 1.1, 0);
    } else if (preset === "eye") {
      camera.position.set(0, 1.55, W * 0.48);
      controls.target.set(0, 1.25, -W * 0.35);
    } else {
      camera.position.set(span * 1.12, span * 0.9, span * 1.25);
      controls.target.set(0, 0.95, 0);
    }
    controls.update();
    scheduleRender(6);
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roomShape: p.roomShape ?? "rect",
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      cutoutLengthMm: p.cutoutLengthMm ?? 0,
      cutoutWidthMm: p.cutoutWidthMm ?? 0,
      ceilingHeightMm: p.ceilingHeightMm,
      floorFinish: p.floorFinish,
      wallFinish: p.wallFinish,
      openings: p.openings.map((o) => ({ ...o })),
    };
  }

  function addOpening(kind: "door" | "window") {
    const isUs = market === "us";
    const op: RoomOpening3D =
      kind === "door"
        ? {
            id: `door-${Date.now()}`,
            kind: "door",
            wall: "north",
            offsetMm: 400,
            widthMm: isUs ? 914.4 : 830,
            heightMm: isUs ? 2032 : 2000,
            sillHeightMm: 0,
          }
        : {
            id: `win-${Date.now()}`,
            kind: "window",
            wall: "east",
            offsetMm: 600,
            widthMm: isUs ? 914.4 : 1200,
            heightMm: isUs ? 1219.2 : 1200,
            sillHeightMm: isUs ? 914.4 : 900,
          };
    input = { ...input, openings: [...input.openings, op] };
  }

  function removeOpening(id: string) {
    input = { ...input, openings: input.openings.filter((o) => o.id !== id) };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadRoom3dPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
      priceMultiplier: markupMult,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "room-3d",
      result.materials.map((item) => ({
        name: item.name,
        category: item.category,
        purchaseCount: item.purchaseCount,
        purchaseUnitLabel: item.purchaseUnitLabel,
        packSizeLabel: item.packSizeLabel,
        exactLabel: item.exactQtyLabel,
        unitPrice: customPrices[item.id] ?? 0,
        priceEntered: customPrices[item.id] != null,
      })),
    );
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${result.materials.length}`;
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(async () => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }

    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{ v: 1; input: Room3DInput; customPrices?: Record<string, number> }>(shareParam);
      if (decoded?.v === 1 && decoded.input) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.input.marketStandard, false);
        regionStore.setUnitSystem(decoded.input.unitSystem, false);
        input = decoded.input;
        if (decoded.customPrices) customPrices = validPrices(decoded.customPrices);
        lastMarketSynced = decoded.input.marketStandard;
      }
    }

    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      input = createDefaultRoom3dInput(regionStore.marketStandard, regionStore.unitSystem);
    }

    try {
      const [THREE, { OrbitControls }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/controls/OrbitControls.js"),
      ]);
      THREE_MOD = THREE;
      if (!canvasContainer) return;

      const w = Math.max(300, canvasContainer.clientWidth);
      const h = Math.max(240, canvasContainer.clientHeight || 480);

      scene = new THREE.Scene();
      scene.background = null;

      camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      canvasContainer.innerHTML = "";
      canvasContainer.appendChild(renderer.domElement);

      const hemi = new THREE.HemisphereLight(0xfffdf8, 0xbdb3a5, 1.3);
      const dir = new THREE.DirectionalLight(0xfff6e5, 1.65);
      dir.position.set(6, 10, 7);
      dir.castShadow = true;
      dir.shadow.mapSize.set(1024, 1024);
      scene.add(hemi, dir);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      // Preserve vertical page scrolling on touch screens instead of trapping scroll inside the canvas.
      renderer.domElement.style.touchAction = "pan-y";
      controls.addEventListener("start", () => {
        isInteracting = true;
        scheduleRender(12);
      });
      controls.addEventListener("change", () => {
        scheduleRender(12);
      });
      controls.addEventListener("end", () => {
        isInteracting = false;
        scheduleRender(28);
      });

      roomGroup = new THREE.Group();
      scene.add(roomGroup);
      rebuildRoomMesh();
      applyCameraPreset("iso");
      threeReady = true;

      resizeObserver = new ResizeObserver(() => {
        if (!canvasContainer || !renderer || !camera) return;
        const nw = Math.max(260, canvasContainer.clientWidth);
        const nh = Math.max(240, canvasContainer.clientHeight || 480);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
        scheduleRender(2);
      });
      resizeObserver.observe(canvasContainer);

      isTabActive = !document.hidden;
      handleVisibilityChange = () => {
        isTabActive = !document.hidden;
        if (isTabActive && isVisible && pendingRender) {
          scheduleRender(2);
        } else if (!isTabActive && animFrameId) {
          cancelAnimationFrame(animFrameId);
          animFrameId = 0;
        }
      };
      document.addEventListener("visibilitychange", handleVisibilityChange);

      if (typeof IntersectionObserver !== "undefined") {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            isVisible = entries.some((entry) => entry.isIntersecting);
            if (isVisible && isTabActive && pendingRender) {
              scheduleRender(2);
            } else if (!isVisible && animFrameId) {
              cancelAnimationFrame(animFrameId);
              animFrameId = 0;
            }
          },
          { threshold: 0.01 },
        );
        intersectionObserver.observe(canvasContainer);
      }

      scheduleRender(2);
    } catch {
      threeError = "WebGL 3D preview unavailable in this browser; switched to 2D Plan.";
      viewTab = "2d";
    }
  });

  onDestroy(() => {
    if (animFrameId) cancelAnimationFrame(animFrameId);
    if (handleVisibilityChange) {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();
    controls?.dispose();
    if (roomGroup) disposeGroup(roomGroup);
    renderer?.dispose();
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultRoom3dInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  $effect(() => {
    void result;
    void showSouthWall;
    if (threeReady) {
      rebuildRoomMesh();
    }
  });

  const FLOOR_SWATCHES: Array<{ id: RoomFloorFinish; label: string; color: string }> = [
    { id: "tile", label: "Porcelain", color: "linear-gradient(135deg, #f0ede7 50%, #dcd6cb 50%)" },
    { id: "lvp", label: "Warm Oak", color: "linear-gradient(90deg, #cda46f, #b88b53, #d2ad7b)" },
    { id: "hardwood", label: "Smoked Walnut", color: "linear-gradient(90deg, #754c2a, #5c391c, #855a34)" },
  ];

  const WALL_SWATCHES: Array<{ id: RoomWallFinish; label: string; color: string }> = [
    { id: "paint", label: "Matte Plaster", color: "#f2eee6" },
    { id: "bathroom-tile", label: "Subway Tile", color: "repeating-linear-gradient(0deg, #f4f2ed 0 8px, #d1ccc2 8px 10px)" },
    { id: "wood-slats", label: "Timber Slats", color: "repeating-linear-gradient(90deg, #2b231d 0 5px, #bf8f5a 5px 10px)" },
  ];
</script>

<!-- 3-Panel Spatial Configurator (Reference Image 3) -->
<div class="room-planner">
  <StudioLinks plan />
  <!-- LEFT GLASS INSPECTOR (3 cols) -->
  <aside id="dimensions" class="studio-controls space-y-4" aria-label="3D room parameters">
    <div class="flex flex-wrap gap-1.5">
      {#each presets as p (p.id)}
        <button
          type="button"
          onclick={() => applyPreset(p.id)}
          class="rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
        >
          {p.label}
        </button>
      {/each}
    </div>

    <div class="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onclick={() => (input.roomShape = "rect")}
        class="rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors {(input.roomShape ?? 'rect') === 'rect'
          ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-surface)]/60 text-[var(--text-secondary)]'}"
      >
        Rectangle
      </button>
      <button
        type="button"
        onclick={() => {
          input.roomShape = "l-shape";
          if (!input.cutoutLengthMm) input.cutoutLengthMm = Math.round(input.roomLengthMm * 0.35);
          if (!input.cutoutWidthMm) input.cutoutWidthMm = Math.round(input.roomWidthMm * 0.35);
        }}
        class="rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors {input.roomShape === 'l-shape'
          ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-surface)]/60 text-[var(--text-secondary)]'}"
      >
        L-Shaped Room
      </button>
    </div>

    <div class="grid grid-cols-3 gap-2 lg:grid-cols-1 xl:grid-cols-3">
      <SmartDimensionInput
        label="Length"
        bind:valueMm={input.roomLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1200}
        maxMm={15000}
      />
      <SmartDimensionInput
        label="Width"
        bind:valueMm={input.roomWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1200}
        maxMm={15000}
      />
      <SmartDimensionInput
        label="Height"
        bind:valueMm={input.ceilingHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1800}
        maxMm={5000}
      />
    </div>

    {#if input.roomShape === "l-shape"}
      <div class="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 p-2.5">
        <SmartDimensionInput
          label="Notch L"
          valueMm={input.cutoutLengthMm ?? Math.round(input.roomLengthMm * 0.35)}
          onchange={(mm) => (input.cutoutLengthMm = mm)}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomLengthMm - 600)}
        />
        <SmartDimensionInput
          label="Notch W"
          valueMm={input.cutoutWidthMm ?? Math.round(input.roomWidthMm * 0.35)}
          onchange={(mm) => (input.cutoutWidthMm = mm)}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomWidthMm - 600)}
        />
      </div>
    {/if}

    <!-- Tactile Floor Finish Swatches -->
    <div class="space-y-1.5">
      <span class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Floor Material
      </span>
      <div class="grid grid-cols-3 gap-1.5">
        {#each FLOOR_SWATCHES as sw (sw.id)}
          <button
            type="button"
            onclick={() => (input.floorFinish = sw.id)}
            class="flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition-all {input.floorFinish === sw.id
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] shadow-xs'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'}"
          >
            <span class="h-6 w-full rounded-lg border border-black/10" style={`background:${sw.color}`}></span>
            <span class="text-[10px] font-semibold text-[var(--text-primary)]">{sw.label}</span>
          </button>
        {/each}
      </div>
    </div>

    <!-- Tactile Wall Finish Swatches -->
    <div class="space-y-1.5">
      <span class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Wall Finish
      </span>
      <div class="grid grid-cols-3 gap-1.5">
        {#each WALL_SWATCHES as sw (sw.id)}
          <button
            type="button"
            onclick={() => (input.wallFinish = sw.id)}
            class="flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition-all {input.wallFinish === sw.id
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] shadow-xs'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'}"
          >
            <span class="h-6 w-full rounded-lg border border-black/10" style={`background:${sw.color}`}></span>
            <span class="text-[10px] font-semibold text-[var(--text-primary)]">{sw.label}</span>
          </button>
        {/each}
      </div>
    </div>

    <!-- Openings -->
    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-[var(--text-secondary)]">
          Openings ({input.openings.length})
        </span>
        <div class="flex gap-1">
          <button
            type="button"
            onclick={() => addOpening("door")}
            class="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium"
          >
            <Plus class="h-3 w-3" /> Door
          </button>
          <button
            type="button"
            onclick={() => addOpening("window")}
            class="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium"
          >
            <Plus class="h-3 w-3" /> Win
          </button>
        </div>
      </div>

      <div class="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
        {#each input.openings as op (op.id)}
          <div class="grid grid-cols-12 items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)]/80 p-1.5">
            <select bind:value={op.wall} aria-label="Wall side" class="field-input col-span-4 px-1 py-1 text-[11px] capitalize">
              <option value="north">N</option>
              <option value="east">E</option>
              <option value="west">W</option>
              <option value="south">S</option>
            </select>
            <div class="col-span-3">
              <SmartDimensionInput
                bind:valueMm={op.widthMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                style="inches-only"
                metricUnit="mm"
                compact
              />
            </div>
            <div class="col-span-3">
              <SmartDimensionInput
                bind:valueMm={op.heightMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                style="inches-only"
                metricUnit="mm"
                compact
              />
            </div>
            <button
              type="button"
              onclick={() => removeOpening(op.id)}
              aria-label="Remove opening"
              class="col-span-2 flex h-6 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--status-waste)]"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          </div>
        {/each}
      </div>
    </div>
  </aside>

  <!-- CENTER EXPANSIVE 3D / 2D VIEWPORT (6 cols) -->
  <section id="plan" class="relative min-w-0 overflow-hidden" aria-label="3D viewport">
    {#if threeError}
      <p class="p-3 text-xs text-[var(--accent-brass)]">{threeError}</p>
    {/if}
    {#if result.warnings.length > 0}
      <div
        role="alert"
        class="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-[var(--status-waste)] bg-[var(--status-waste-soft)] px-3 py-2 text-xs text-[var(--status-waste)]"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="space-y-0.5">
          {#each result.warnings as warning}
            <p class="font-medium">{warning}</p>
          {/each}
        </div>
      </div>
    {/if}

    {#if viewTab === "3d"}
      <div class="pointer-events-none absolute right-3 top-3 z-10 flex flex-wrap items-center justify-end gap-1.5">
        <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] shadow-xs backdrop-blur-sm">
          L {formatMm(result.input.roomLengthMm, unitSystem)}
        </span>
        <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-brass)] shadow-xs backdrop-blur-sm">
          W {formatMm(result.input.roomWidthMm, unitSystem)}
        </span>
        <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-xs backdrop-blur-sm">
          H {formatMm(result.input.ceilingHeightMm, unitSystem)}
        </span>
      </div>
    {/if}

    <div
      bind:this={canvasContainer}
      class="h-[480px] w-full overflow-hidden rounded-2xl cursor-grab active:cursor-grabbing sm:rounded-none {viewTab === '3d' ? 'block' : 'hidden'}"
    >
      <div class="flex h-full items-center justify-center text-xs text-[var(--text-secondary)]">
        Loading 3D studio engine...
      </div>
    </div>

    {#if viewTab === "2d"}
      {@const L2 = result.input.roomLengthMm}
      {@const W2 = result.input.roomWidthMm}
      {@const cL2 = result.input.cutoutLengthMm ?? 0}
      {@const cW2 = result.input.cutoutWidthMm ?? 0}
      {@const isL2 = result.input.roomShape === "l-shape" && cL2 > 0 && cW2 > 0}
      <div class="flex h-[480px] items-center justify-center p-6">
        <svg
          viewBox={`-220 -200 ${L2 + 440} ${W2 + 400}`}
          class="h-full w-full"
          role="img"
          aria-label="2D dimensioned room floor plan"
        >
          {#if isL2}
            <polygon
              points={`0,0 ${L2},0 ${L2},${W2 - cW2} ${L2 - cL2},${W2 - cW2} ${L2 - cL2},${W2} 0,${W2}`}
              stroke-width={Math.max(24, L2 * 0.012)}
              class="fill-[var(--bg-surface)] stroke-[var(--accent-blueprint)]"
            />
            <rect
              x={L2 - cL2}
              y={W2 - cW2}
              width={cL2}
              height={cW2}
              fill="none"
              stroke="var(--status-waste)"
              stroke-width={Math.max(14, L2 * 0.006)}
              stroke-dasharray="70 50"
            />
            <text
              x={L2 - cL2 / 2}
              y={W2 - cW2 / 2}
              text-anchor="middle"
              font-size={Math.max(70, Math.min(cL2 * 0.14, cW2 * 0.2))}
              class="fill-[var(--status-waste)] font-mono-num"
            >
              <tspan x={L2 - cL2 / 2} dy="-0.35em">Notch</tspan>
              <tspan x={L2 - cL2 / 2} dy="1.2em">{formatMm(cL2, unitSystem)} × {formatMm(cW2, unitSystem)}</tspan>
            </text>
          {:else}
            <rect
              x="0"
              y="0"
              width={L2}
              height={W2}
              stroke-width={Math.max(24, L2 * 0.012)}
              class="fill-[var(--bg-surface)] stroke-[var(--accent-blueprint)]"
            />
          {/if}
          <text
            x={isL2 ? (L2 - cL2) * 0.55 : L2 / 2}
            y={isL2 ? (W2 - cW2) * 0.55 : W2 / 2}
            text-anchor="middle"
            dominant-baseline="middle"
            font-size={Math.max(120, Math.min(L2, W2) * 0.075)}
            class="fill-[var(--text-primary)] font-mono-num font-bold"
          >
            {formatArea(result.floorAreaM2, unitSystem)}
          </text>
          <text
            x={L2 / 2}
            y={-65}
            text-anchor="middle"
            font-size={Math.max(95, L2 * 0.038)}
            class="fill-[var(--text-secondary)] font-mono-num"
          >
            {formatMm(L2, unitSystem)}
          </text>
          <text
            x={-75}
            y={W2 / 2}
            text-anchor="middle"
            transform={`rotate(-90 -75 ${W2 / 2})`}
            font-size={Math.max(95, L2 * 0.038)}
            class="fill-[var(--text-secondary)] font-mono-num"
          >
            {formatMm(W2, unitSystem)}
          </text>
        </svg>
      </div>
    {/if}

    <!-- Bottom Camera Pill: sits below canvas on phones so it never blocks the 3D room -->
    <div class="mt-3 flex justify-center px-1 sm:pointer-events-none sm:absolute sm:inset-x-0 sm:bottom-4 sm:mt-0 sm:px-3">
      <div class="floating-dock pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl px-2 py-1.5 text-[11px] font-semibold sm:rounded-full sm:py-1">
        {#each [
          { id: "iso", label: "3D Iso" },
          { id: "front", label: "Front" },
          { id: "top", label: "Top" },
          { id: "eye", label: "Eye" },
        ] as cam (cam.id)}
          <button
            type="button"
            aria-pressed={viewTab === "3d" && cameraPreset === cam.id}
            onclick={() => applyCameraPreset(cam.id as "iso" | "front" | "top" | "eye")}
            class="rounded-full px-2.5 py-1 transition-colors {viewTab === '3d' && cameraPreset === cam.id
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {cam.label}
          </button>
        {/each}

        <button
          type="button"
          onclick={() => (viewTab = "2d")}
          class="rounded-full px-2.5 py-1 transition-colors {viewTab === '2d'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Plan
        </button>

        <span class="mx-0.5 h-3 w-px bg-[var(--border-structural)]"></span>

        <label class="inline-flex cursor-pointer items-center gap-1 px-2 text-[11px] text-[var(--text-secondary)]">
          <input type="checkbox" bind:checked={showSouthWall} class="h-3 w-3 accent-[var(--accent-blueprint)]" />
          4th Wall
        </label>

        {#if threeReady && viewTab === "3d"}
          <button
            type="button"
            onclick={() => roomGroup && void exportObject3DToGlb(roomGroup, "rookberry-room-3d.glb")}
            title="Export 3D room model as .GLB"
            class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
          >
            <Download class="h-3 w-3 text-[var(--accent-brass)]" />
            3D .GLB
          </button>
        {/if}
      </div>
    </div>
  </section>

  <!-- RIGHT GLASS LIVE CALCULATOR & QUOTE PANEL (3 cols) -->
  <aside id="estimate" class="room-estimate space-y-4" aria-label="Live room takeoff & quote">
    <div class="flex items-center justify-between gap-2">
      <span class="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Live Calculator
      </span>
      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
        <button
          type="button"
          onclick={() => (quoteMode = "shop")}
          class="rounded-full px-2.5 py-0.5 {quoteMode === 'shop' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)]'}"
        >
          Shop Cost
        </button>
        <button
          type="button"
          onclick={() => (quoteMode = "client")}
          class="rounded-full px-2.5 py-0.5 {quoteMode === 'client' ? 'bg-[var(--bg-surface)] text-[var(--accent-blueprint)] shadow-xs' : 'text-[var(--text-secondary)]'}"
        >
          Client +15%
        </button>
      </div>
    </div>

    <!-- KPI Telemetry -->
    <div class="grid grid-cols-2 gap-2 text-xs">
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/70 p-2.5">
        <div class="text-[11px] text-[var(--text-secondary)]">Floor Area</div>
        <div class="font-mono-num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
          {formatArea(result.floorAreaM2, unitSystem)}
        </div>
      </div>
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/70 p-2.5">
        <div class="text-[11px] text-[var(--text-secondary)]">Net Walls</div>
        <div class="font-mono-num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
          {formatArea(result.netWallAreaM2, unitSystem)}
        </div>
      </div>
    </div>

    <!-- Big Brass Estimate Callout -->
    <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--accent-brass-soft)] p-3.5">
      <div class="flex items-baseline justify-between">
        <span class="font-mono-num text-3xl font-bold text-[var(--accent-brass)]">
          {pricing.label}
        </span>
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          {quoteMode === "client" ? "Client Quote" : "Est. Material"}
        </span>
      </div>
      <div class="font-mono-num mt-1 text-[11px] text-[var(--text-secondary)]">
        Baseboard run: {formatLinear(result.baseboardRunM, unitSystem)}
      </div>
    </div>

    <!-- Scenarios -->
    <div class="grid grid-cols-3 gap-1">
      {#each SCENARIO_LIST as sc (sc.id)}
        <button
          type="button"
          onclick={() => (input.scenario = sc.id as ScenarioId)}
          class="whitespace-nowrap rounded-lg border px-1.5 py-1 text-center text-[11px] {input.scenario === sc.id
            ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
            : 'border-[var(--border-structural)] bg-[var(--bg-surface)]/60 text-[var(--text-secondary)]'}"
        >
          {sc.id === "tight" ? "Tight" : sc.id === "recommended" ? "Rec +10%" : "Safe +15%"}
        </button>
      {/each}
    </div>

    <!-- Compact Material Breakdown -->
    <div class="divide-y divide-[var(--border-structural)] text-xs">
      {#each result.materials as item (item.id)}
        {@const unitPrice = (customPrices[item.id] ?? item.defaultUnitPrice) * markupMult}
        {@const links = getRetailerLinks(market, item.affiliateQuery)}
        <div class="py-2">
          <div class="flex items-start justify-between gap-2">
            <span class="leading-snug font-semibold text-[var(--text-primary)]">
              {item.purchaseCount} {item.purchaseUnitLabel} · {item.name}
            </span>
            <span class="font-mono-num shrink-0 font-bold text-[var(--text-primary)]">
              <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`} value={customPrices[item.id] ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 rounded-md px-2 py-1 text-right text-xs" />
                {lineAmount(currencySymbol, item.purchaseCount, customPrices[item.id] == null ? undefined : unitPrice)}
            </span>
          </div>
          <div class="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)]">
            <span class="font-mono-num">{item.exactQtyLabel}</span>
            <div class="flex gap-1.5">
              {#each links.slice(0, 2) as link (link.name)}
                <a href={link.url} target="_blank" rel="noopener sponsored" class="inline-flex items-center gap-0.5 text-[var(--accent-blueprint)] hover:underline">
                  {link.name}
                  <ExternalLink class="h-2.5 w-2.5" />
                </a>
              {/each}
            </div>
          </div>
        </div>
      {/each}
    </div>

    <!-- Signature Rookberry Actions -->
    <div class="space-y-2 pt-1">
      <button
        type="button"
        onclick={handleExportPdf}
        class="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-sm transition-colors hover:bg-[var(--accent-blueprint-hover)]"
      >
        <FileDown class="h-3.5 w-3.5" />
        Export {regionStore.config.paperFormat === "letter" ? "Letter" : "A4"} PDF
      </button>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          onclick={handleAddToProject}
          class="inline-flex items-center justify-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if addedMessage}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            Add BOM
          {/if}
        </button>

        <button
          type="button"
          onclick={copyShareUrl}
          class="inline-flex items-center justify-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if shareCopied}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            Copied
          {:else}
            <Share2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            Share
          {/if}
        </button>
      </div>
    </div>

    <div class="border-t border-[var(--border-structural)] pt-2.5">
      <button
        type="button"
        onclick={() => (showMathProof = !showMathProof)}
        class="flex w-full items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <span>Math Proof</span>
        <ChevronDown class="h-3.5 w-3.5 transition-transform {showMathProof ? 'rotate-180' : ''}" />
      </button>
      {#if showMathProof}
        <div class="mt-2 space-y-1.5 rounded-xl bg-[var(--bg-subtle)] p-2.5 text-[11px]">
          {#each result.mathProof as step (step.step)}
            <div>
              <div class="font-medium text-[var(--text-primary)]">{step.step}</div>
              <div class="font-mono-num text-[var(--text-secondary)]">
                {step.formula} = <strong>{step.result}</strong>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </aside>
  <StickyEstimateBar
    headline={pricing.label}
    sublabel={`${result.materials.length} items · ${formatArea(result.floorAreaM2, unitSystem)} floor`}
    onAdd={handleAddToProject}
    {addedMessage}
  />
</div>
