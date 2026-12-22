<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { ArrowRight, Box, Compass, Minus, Plus } from "@lucide/svelte";
  import {
    computeRoom3d,
    encodeShareState,
    formatArea,
    formatMm,
    MM_PER_FOOT,
    type Room3DInput,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";

  let lengthMm = $state(14.5 * MM_PER_FOOT); // 14' 6"
  let widthMm = $state(9 * MM_PER_FOOT); // 9' 0"
  let ceilingMm = $state(9 * MM_PER_FOOT); // 9' 0"
  let cameraView = $state<"iso" | "top">("iso");

  let canvasHost = $state<HTMLDivElement | null>(null);
  let threeReady = $state(false);
  let threeLoading = $state(false);
  let prefersReducedMotion = $state(false);
  let idleHandle: number | null = null;
  let idleTimeout: ReturnType<typeof setTimeout> | null = null;

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const cutoutLengthMm = $derived(Math.round(lengthMm * 0.38));
  const cutoutWidthMm = $derived(Math.round(widthMm * 0.36));

  const liveInput = $derived<Room3DInput>({
    marketStandard: market,
    unitSystem,
    roomShape: "l-shape",
    roomLengthMm: lengthMm,
    roomWidthMm: widthMm,
    cutoutLengthMm,
    cutoutWidthMm,
    ceilingHeightMm: ceilingMm,
    openings: [
      {
        id: "hero-win",
        kind: "window",
        wall: "north",
        offsetMm: 500,
        widthMm: 1600,
        heightMm: 1500,
        sillHeightMm: 700,
      },
    ],
    floorFinish: "lvp",
    wallFinish: "paint",
    paintCoats: 2,
    scenario: "recommended",
  });

  const liveResult = $derived(computeRoom3d(liveInput));

  const openStudioHref = $derived(
    `/planners/room-3d?s=${encodeURIComponent(encodeShareState({ v: 1, input: liveInput }))}`,
  );

  const estCost = $derived(
    liveResult.materials.reduce((sum, item) => sum + item.purchaseCount * item.defaultUnitPrice, 0),
  );
  const primaryPack = $derived(liveResult.materials[0]);

  function stepDim(which: "length" | "width", dir: -1 | 1) {
    const delta = unitSystem === "metric" ? 250 : 152.4; // 250 mm or 6"
    if (which === "length") {
      lengthMm = Math.max(2400, Math.min(9000, lengthMm + dir * delta));
    } else {
      widthMm = Math.max(2100, Math.min(7500, widthMm + dir * delta));
    }
  }

  // Three.js runtime handles
  let THREE_MOD: typeof import("three") | null = null;
  let renderer: import("three").WebGLRenderer | null = null;
  let scene: import("three").Scene | null = null;
  let camera: import("three").PerspectiveCamera | null = null;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls | null = null;
  let modelGroup: import("three").Group | null = null;
  let animId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let intersectionObserver: IntersectionObserver | null = null;
  let handleVisibilityChange: (() => void) | null = null;
  let isVisible = true;
  let isTabActive = true;
  let isInteracting = false;
  let settleFrames = 0;

  function renderFrame() {
    animId = 0;
    if (!renderer || !scene || !camera || !isVisible || !isTabActive) return;
    controls?.update();
    renderer.render(scene, camera);
    const keepSpinning = Boolean(controls?.autoRotate) || isInteracting || settleFrames > 0;
    if (settleFrames > 0) settleFrames -= 1;
    if (keepSpinning) {
      animId = requestAnimationFrame(renderFrame);
    }
  }

  function scheduleRender(frames = 1) {
    settleFrames = Math.max(settleFrames, frames);
    if (!animId && renderer && scene && camera && isVisible && isTabActive) {
      animId = requestAnimationFrame(renderFrame);
    }
  }

  function makeConcreteTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d5d0c7";
    ctx.fillRect(0, 0, 256, 256);

    // Subtle aggregate grain + architectural formwork lines
    for (let i = 0; i < 900; i += 1) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillStyle = i % 2 === 0 ? "rgba(95,88,80,0.06)" : "rgba(255,255,255,0.07)";
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = "rgba(80,74,66,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(129, 1, 126, 126);
    ctx.strokeRect(1, 129, 126, 126);
    ctx.strokeRect(129, 129, 126, 126);

    // Tie-rod holes
    ctx.fillStyle = "rgba(70,64,58,0.28)";
    for (const [tx, ty] of [
      [24, 30],
      [104, 30],
      [152, 30],
      [232, 30],
      [24, 158],
      [104, 158],
      [152, 158],
      [232, 158],
    ] as const) {
      ctx.beginPath();
      ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeTimberTexture(THREE: typeof import("three")) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d9b384";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? "rgba(154,104,48,0.14)" : "rgba(255,244,224,0.12)";
      ctx.fillRect(0, y, 256, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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

  function rebuildSpatialCutaway() {
    if (!THREE_MOD || !scene || !modelGroup) return;
    const THREE = THREE_MOD;

    scene.remove(modelGroup);
    disposeGroup(modelGroup);

    const group = new THREE.Group();
    const L = lengthMm / 1000;
    const W = widthMm / 1000;
    const H = ceilingMm / 1000;
    const cL = cutoutLengthMm / 1000;
    const cW = cutoutWidthMm / 1000;

    const concreteTex = makeConcreteTexture(THREE);
    concreteTex.repeat.set(Math.max(1, L / 1.5), Math.max(1, H / 1.5));
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.84,
      metalness: 0.04,
    });

    const timberTex = makeTimberTexture(THREE);
    const timberMat = new THREE.MeshStandardMaterial({
      map: timberTex,
      roughness: 0.62,
      metalness: 0.04,
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.3,
      roughness: 0.12,
      metalness: 0.15,
    });

    const mullionMat = new THREE.MeshStandardMaterial({
      color: 0x7a7670,
      roughness: 0.38,
      metalness: 0.65,
    });

    const innerWallMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      roughness: 0.9,
    });

    // 1. L-Shaped Concrete Floor Slab
    const slabShape = new THREE.Shape();
    slabShape.moveTo(-L / 2, W / 2);
    slabShape.lineTo(L / 2, W / 2);
    slabShape.lineTo(L / 2, -(W / 2 - cW));
    slabShape.lineTo(L / 2 - cL, -(W / 2 - cW));
    slabShape.lineTo(L / 2 - cL, -W / 2);
    slabShape.lineTo(-L / 2, -W / 2);
    slabShape.closePath();

    const slabGeo = new THREE.ExtrudeGeometry(slabShape, { depth: 0.16, bevelEnabled: false });
    slabGeo.rotateX(-Math.PI / 2);
    const slabMesh = new THREE.Mesh(slabGeo, concreteMat);
    slabMesh.position.set(0, -0.16, 0);
    slabMesh.receiveShadow = true;
    slabMesh.castShadow = true;
    group.add(slabMesh);

    const wallThick = 0.14;
    const beamSection = 0.18;

    // 2. Back North Concrete Wall (-Z)
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(L, H, wallThick), concreteMat);
    northWall.position.set(0, H / 2, -W / 2 + wallThick / 2);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    group.add(northWall);

    // 3. Left West Concrete Wall (-X, partial cutaway for corner glazing)
    const westSolidLen = Math.max(0.6, W * 0.42);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, H, westSolidLen), concreteMat);
    westWall.position.set(-L / 2 + wallThick / 2, H / 2, -W / 2 + westSolidLen / 2);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    group.add(westWall);

    // 4. Right East Concrete Wall (+X, L-arm)
    const eastLen = Math.max(0.6, W - cW);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, H, eastLen), concreteMat);
    eastWall.position.set(L / 2 - wallThick / 2, H / 2, -W / 2 + eastLen / 2);
    eastWall.castShadow = true;
    eastWall.receiveShadow = true;
    group.add(eastWall);

    // 5. Timber Structural Columns & Top Ring Beams (Douglas Fir / Oak)
    const beamH = H - beamSection / 2;
    const postGeo = new THREE.BoxGeometry(beamSection, H, beamSection);

    const frontCornerPost = new THREE.Mesh(postGeo, timberMat);
    frontCornerPost.position.set(L / 2 - cL - beamSection / 2, H / 2, W / 2 - beamSection / 2);
    frontCornerPost.castShadow = true;
    group.add(frontCornerPost);

    const centerJunctionPost = new THREE.Mesh(postGeo, timberMat);
    centerJunctionPost.position.set(L / 2 - cL - beamSection / 2, H / 2, W / 2 - cW - beamSection / 2);
    centerJunctionPost.castShadow = true;
    group.add(centerJunctionPost);

    // Cross timber beams overhead
    const beamLong = new THREE.Mesh(new THREE.BoxGeometry(L - wallThick, beamSection, beamSection), timberMat);
    beamLong.position.set(0, beamH, W / 2 - cW - beamSection / 2);
    beamLong.castShadow = true;
    group.add(beamLong);

    const beamCross = new THREE.Mesh(new THREE.BoxGeometry(beamSection, beamSection, W - wallThick), timberMat);
    beamCross.position.set(L / 2 - cL - beamSection / 2, beamH, 0);
    beamCross.castShadow = true;
    group.add(beamCross);

    const beamFrontLeft = new THREE.Mesh(
      new THREE.BoxGeometry(L - cL, beamSection, beamSection),
      timberMat,
    );
    beamFrontLeft.position.set(-cL / 2, beamH, W / 2 - beamSection / 2);
    beamFrontLeft.castShadow = true;
    group.add(beamFrontLeft);

    // 6. Corner Glass Glazing (SW Corner Window Curtain Wall)
    const glassSpanX = Math.max(0.8, L - cL - beamSection);
    const glassSpanZ = Math.max(0.8, W - westSolidLen);
    const glassH = H - beamSection;

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(glassSpanX, glassH, 0.03), glassMat);
    frontGlass.position.set(-L / 2 + glassSpanX / 2 + 0.08, glassH / 2, W / 2 - 0.08);
    group.add(frontGlass);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, glassH, glassSpanZ), glassMat);
    sideGlass.position.set(-L / 2 + 0.08, glassH / 2, W / 2 - glassSpanZ / 2 - 0.08);
    group.add(sideGlass);

    // Mullion frames
    const cornerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, glassH, 0.06), mullionMat);
    cornerMullion.position.set(-L / 2 + 0.08, glassH / 2, W / 2 - 0.08);
    cornerMullion.castShadow = true;
    group.add(cornerMullion);

    // 7. Interior White Partition Accent Wall
    const partition = new THREE.Mesh(new THREE.BoxGeometry(0.1, H * 0.9, W * 0.36), innerWallMat);
    partition.position.set(L * 0.14, (H * 0.9) / 2, -W * 0.12);
    partition.castShadow = true;
    partition.receiveShadow = true;
    group.add(partition);

    // Soft Shadow Catcher Ground Plane
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.ShadowMaterial({ opacity: 0.14 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.17;
    shadowPlane.receiveShadow = true;
    group.add(shadowPlane);

    modelGroup = group;
    scene.add(group);
    scheduleRender(2);
  }

  function applyHeroCamera(mode: "iso" | "top") {
    cameraView = mode;
    if (!camera || !controls) return;
    const span = Math.max(lengthMm, widthMm) / 1000;
    if (mode === "top") {
      camera.position.set(0, span * 1.9, 0.01);
      controls.target.set(0, 0, 0);
    } else {
      camera.position.set(span * 1.12, span * 0.85, span * 1.24);
      controls.target.set(0, 0.85, 0);
    }
    controls.update();
    scheduleRender(6);
  }

  async function mountThreeScene() {
    if (threeReady || threeLoading || !canvasHost) return;
    threeLoading = true;
    try {
      const [THREE, { OrbitControls }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/controls/OrbitControls.js"),
      ]);
      THREE_MOD = THREE;
      if (!canvasHost) return;

      const w = Math.max(320, canvasHost.clientWidth);
      const h = Math.max(360, canvasHost.clientHeight);

      scene = new THREE.Scene();
      scene.background = null;

      camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      canvasHost.innerHTML = "";
      canvasHost.appendChild(renderer.domElement);

      const hemiLight = new THREE.HemisphereLight(0xfffdf8, 0xd8cfc2, 1.35);
      const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.65);
      sunLight.position.set(7, 11, 6);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 30;
      sunLight.shadow.camera.left = -6;
      sunLight.shadow.camera.right = 6;
      sunLight.shadow.camera.top = 6;
      sunLight.shadow.camera.bottom = -6;
      scene.add(hemiLight, sunLight);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableZoom = false; // Allow natural page scrolling over the Hero
      controls.enablePan = false;
      renderer.domElement.style.touchAction = "pan-y";
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.autoRotate = !prefersReducedMotion;
      controls.autoRotateSpeed = 0.45;
      controls.addEventListener("start", () => {
        isInteracting = true;
        if (controls) controls.autoRotate = false;
        scheduleRender(10);
      });
      controls.addEventListener("change", () => {
        if (!controls?.autoRotate) scheduleRender(2);
      });
      controls.addEventListener("end", () => {
        isInteracting = false;
        scheduleRender(24);
      });

      modelGroup = new THREE.Group();
      scene.add(modelGroup);
      rebuildSpatialCutaway();
      applyHeroCamera(cameraView);
      threeReady = true;

      resizeObserver = new ResizeObserver(() => {
        if (!canvasHost || !renderer || !camera) return;
        const nw = Math.max(300, canvasHost.clientWidth);
        const nh = Math.max(340, canvasHost.clientHeight);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
        scheduleRender(2);
      });
      resizeObserver.observe(canvasHost);

      isTabActive = !document.hidden;
      handleVisibilityChange = () => {
        isTabActive = !document.hidden;
        if (isTabActive && isVisible) {
          scheduleRender(2);
        } else if (animId) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
      };
      document.addEventListener("visibilitychange", handleVisibilityChange);

      if (typeof IntersectionObserver !== "undefined") {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            isVisible = entries.some((entry) => entry.isIntersecting);
            if (isVisible && isTabActive) {
              scheduleRender(2);
            } else if (animId) {
              cancelAnimationFrame(animId);
              animId = 0;
            }
          },
          { threshold: 0.01 },
        );
        intersectionObserver.observe(canvasHost);
      }

      scheduleRender(2);
    } catch {
      threeReady = false;
    } finally {
      threeLoading = false;
    }
  }

  onMount(() => {
    prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // P1.1 Performance: keep mobile initial load WebGL-free (zero TBT penalty);
    // on desktop without reduced motion, defer Three.js initialization until idle.
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 900;
    if (isDesktop && !prefersReducedMotion) {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === "function") {
        idleHandle = win.requestIdleCallback(() => void mountThreeScene(), { timeout: 1400 });
      } else {
        idleTimeout = setTimeout(() => void mountThreeScene(), 900);
      }
    }
  });

  onDestroy(() => {
    const win = typeof window !== "undefined"
      ? (window as Window & { cancelIdleCallback?: (id: number) => void })
      : null;
    if (idleHandle !== null && win?.cancelIdleCallback) win.cancelIdleCallback(idleHandle);
    if (idleTimeout !== null) clearTimeout(idleTimeout);
    if (animId) cancelAnimationFrame(animId);
    if (handleVisibilityChange) {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();
    controls?.dispose();
    if (modelGroup) disposeGroup(modelGroup);
    renderer?.dispose();
  });

  $effect(() => {
    void lengthMm;
    void widthMm;
    void ceilingMm;
    if (threeReady) {
      rebuildSpatialCutaway();
    }
  });
</script>

<section class="home-stage hero-atmosphere relative overflow-hidden border-b border-[var(--border-structural)]">
  <div class="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6 lg:pb-14 lg:pt-12">
    <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
      <!-- Left Editorial Copy -->
      <div class="space-y-5 lg:col-span-5">
        <h1 class="text-5xl font-bold tracking-[-0.035em] text-[var(--text-primary)] sm:text-6xl sm:leading-[1.01]">
          Construction <br />calculators
        </h1>

        <p class="max-w-md text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
          Plan a room, lay out cuts and price materials. Work in feet and inches or metric, then save your quantities in one project.
        </p>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="#tools"
            class="inline-flex items-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-6 py-3 text-sm font-semibold text-[var(--accent-blueprint-fg)] shadow-md transition-all hover:bg-[var(--accent-blueprint-hover)] hover:shadow-lg"
          >
            <span>All calculators</span>
            <ArrowRight class="h-4 w-4" />
          </a>

          <a
            href={openStudioHref}
            class="inline-flex items-center gap-2 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/85 px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            Open 3D planner
          </a>
        </div>
      </div>

      <!-- Right Live 3D Architectural Cutaway Stage -->
      <div class="relative lg:col-span-7">
        <div class="relative h-[360px] w-full sm:h-[430px] lg:h-[460px]">
          <!-- Floating Dimension Callouts -->
          <span
            class="font-mono-num pointer-events-none absolute right-6 top-4 z-10 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] shadow-xs"
          >
            {formatMm(lengthMm, unitSystem)}
          </span>
          <span
            class="font-mono-num pointer-events-none absolute bottom-12 right-4 z-10 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-xs font-semibold text-[var(--accent-brass)] shadow-xs"
          >
            {formatMm(widthMm, unitSystem)}
          </span>
          <span
            class="font-mono-num pointer-events-none absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/90 px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-xs"
          >
            H {formatMm(ceilingMm, unitSystem)}
          </span>

          <!-- Three.js WebGL Mount (Instant high-craft architectural SVG poster before/without WebGL) -->
          <div
            bind:this={canvasHost}
            onpointerenter={() => {
              if (!threeReady && !threeLoading && !prefersReducedMotion && window.innerWidth >= 900) {
                void mountThreeScene();
              }
            }}
            class="h-full w-full cursor-grab active:cursor-grabbing"
          >
            <svg viewBox="0 0 460 300" class="h-full w-full" role="img" aria-label="Interactive L-room architectural cutaway preview">
              <!-- Soft ground shadow -->
              <polygon points="75,208 272,148 392,198 292,232 292,256 178,284 75,232" fill="rgba(35,30,28,0.08)" />
              <!-- Concrete L-floor slab -->
              <polygon points="78,196 270,140 384,188 286,220 286,244 176,272 78,220" fill="#dcd4c8" stroke="#9e9386" stroke-width="1.5" />
              <!-- Concrete slab edge thickness -->
              <polygon points="78,220 176,272 176,282 78,230" fill="#bfb5a8" stroke="#8f8477" stroke-width="1.2" />
              <polygon points="176,272 286,244 286,254 176,282" fill="#cfc6ba" stroke="#8f8477" stroke-width="1.2" />
              <polygon points="286,220 384,188 384,198 286,230" fill="#cfc6ba" stroke="#8f8477" stroke-width="1.2" />
              <!-- Back North Concrete Wall -->
              <polygon points="78,104 270,48 270,140 78,196" fill="#ebe5dc" stroke="#a69b8e" stroke-width="1.5" />
              <!-- Right East Concrete Wall -->
              <polygon points="270,48 384,96 384,188 270,140" fill="#dfd8ce" stroke="#a69b8e" stroke-width="1.5" />
              <!-- Interior White Accent Partition -->
              <polygon points="222,126 270,112 270,186 222,200" fill="#fffdf9" stroke="#bfb5a8" stroke-width="1.2" />
              <!-- Corner Glazing -->
              <polygon points="78,104 176,156 176,248 78,196" fill="#dbeafe" fill-opacity="0.34" stroke="#7c8794" stroke-width="1.2" />
              <polygon points="176,156 286,128 286,220 176,248" fill="#dbeafe" fill-opacity="0.24" stroke="#7c8794" stroke-width="1.2" />
              <!-- Douglas Fir Structural Ring Beams & Posts -->
              <polygon points="78,96 270,40 278,44 86,100" fill="#d9b384" stroke="#9a6830" stroke-width="1.2" />
              <polygon points="270,40 384,88 376,92 262,44" fill="#cfa26b" stroke="#9a6830" stroke-width="1.2" />
              <polygon points="78,96 176,148 184,144 86,92" fill="#d9b384" stroke="#9a6830" stroke-width="1.2" />
              <polygon points="176,148 286,120 286,129 176,157" fill="#cfa26b" stroke="#9a6830" stroke-width="1.2" />
              <rect x="171" y="150" width="11" height="122" fill="#d4a570" stroke="#9a6830" stroke-width="1.2" />
              <rect x="280" y="122" width="11" height="122" fill="#c7955d" stroke="#9a6830" stroke-width="1.2" />
            </svg>
          </div>

          {#if !threeReady}
            <button
              type="button"
              onclick={() => void mountThreeScene()}
              disabled={threeLoading}
              class="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm backdrop-blur-xs hover:border-[var(--accent-brass)]"
            >
              <Box class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              <span>{threeLoading ? "Loading 3D…" : "Interactive 3D"}</span>
            </button>
          {/if}
        </div>
      </div>
    </div>

    <!-- Bottom Floating HUD Dock (Reference Image 4) -->
    <div class="mt-2 flex flex-wrap items-center justify-between gap-4">
      <div class="hidden text-xs text-[var(--text-secondary)] lg:block">
        Drag to rotate the room
      </div>

      <div class="floating-dock mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xs sm:gap-3 sm:px-4">
        <!-- Length Stepper -->
        <div class="flex items-center gap-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1">
          <span class="text-[11px] text-[var(--text-secondary)]">L</span>
          <button
            type="button"
            onclick={() => stepDim("length", -1)}
            aria-label="Decrease room length"
            class="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Minus class="h-3 w-3" />
          </button>
          <span class="font-mono-num min-w-[4.2rem] text-center font-semibold text-[var(--text-primary)]">
            {formatMm(lengthMm, unitSystem)}
          </span>
          <button
            type="button"
            onclick={() => stepDim("length", 1)}
            aria-label="Increase room length"
            class="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>

        <!-- Width Stepper -->
        <div class="flex items-center gap-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1">
          <span class="text-[11px] text-[var(--text-secondary)]">W</span>
          <button
            type="button"
            onclick={() => stepDim("width", -1)}
            aria-label="Decrease room width"
            class="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Minus class="h-3 w-3" />
          </button>
          <span class="font-mono-num min-w-[4.2rem] text-center font-semibold text-[var(--text-primary)]">
            {formatMm(widthMm, unitSystem)}
          </span>
          <button
            type="button"
            onclick={() => stepDim("width", 1)}
            aria-label="Increase room width"
            class="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>

        <!-- Live Takeoff Metric Pill -->
        <div class="font-mono-num flex items-center gap-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/75 px-3 py-1.5">
          <span class="inline-block h-2 w-2 rounded-full bg-[var(--status-reusable)]"></span>
          <span class="font-semibold text-[var(--text-primary)]">
            {formatArea(liveResult.floorAreaM2, unitSystem)} · {primaryPack?.purchaseCount ?? 6} {primaryPack?.purchaseUnitLabel ?? "boxes"}
          </span>
          <span class="hidden text-[var(--text-secondary)] sm:inline">Live BOM</span>
        </div>

        <!-- Camera + Open Studio Quick Action -->
        <div class="flex items-center gap-1">
          <button
            type="button"
            onclick={() => applyHeroCamera(cameraView === "iso" ? "top" : "iso")}
            title={cameraView === "iso" ? "Switch to Top Plan View" : "Switch to 3D Iso View"}
            class="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {#if cameraView === "iso"}
              <Box class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              <span>3D</span>
            {:else}
              <Compass class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              <span>Top</span>
            {/if}
          </button>
        </div>
      </div>

      <div class="hidden font-mono-num text-xs text-[var(--text-secondary)] lg:block">
        L-shaped room
      </div>
    </div>
  </div>
</section>
