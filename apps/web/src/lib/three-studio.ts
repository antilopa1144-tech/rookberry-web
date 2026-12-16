export type StudioThreeHandle = {
  T: typeof import("three");
  scene: import("three").Scene;
  camera: import("three").PerspectiveCamera;
  renderer: import("three").WebGLRenderer;
  controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  root: import("three").Group;
  clearRoot: () => void;
  flyTo: (
    pos: import("three").Vector3,
    target: import("three").Vector3,
    fov?: number,
    instant?: boolean,
  ) => void;
  renderNow: () => void;
  destroy: () => void;
};

export function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function isDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function disposeThreeGroup(
  T: typeof import("three"),
  group: import("three").Group,
): void {
  group.traverse((obj) => {
    if (
      obj instanceof T.Mesh ||
      obj instanceof T.InstancedMesh ||
      obj instanceof T.LineSegments
    ) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]!);
  }
}

export async function mountStudioThree(
  container: HTMLDivElement,
  options?: {
    fov?: number;
    minDistance?: number;
    maxDistance?: number;
    maxPolarAngle?: number;
    shadowRange?: number;
    envIntensity?: number;
    onFrame?: (dt: number) => void;
  },
): Promise<StudioThreeHandle> {
  const T = await import("three");
  const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
  const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

  const scene = new T.Scene();
  const updateBg = () => {
    scene.background = new T.Color(isDarkTheme() ? "#181614" : "#f4f5f7");
  };
  updateBg();

  const w = Math.max(container.clientWidth, 300);
  const h = Math.max(container.clientHeight, 260);
  const baseFov = options?.fov ?? 32;
  const camera = new T.PerspectiveCamera(baseFov, w / h, 0.05, 80);

  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  container.appendChild(renderer.domElement);

  const pmrem = new T.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRenderTarget.texture;
  scene.environmentIntensity = options?.envIntensity ?? 0.55;
  roomEnv.dispose();
  pmrem.dispose();

  scene.add(new T.HemisphereLight(0xf8fafc, 0x78716c, 0.86));
  const sun = new T.DirectionalLight(0xfffbeb, 1.85);
  sun.position.set(4.8, 7.0, 5.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 26;
  const d = options?.shadowRange ?? 5;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const fill = new T.DirectionalLight(0xdbeafe, 0.52);
  fill.position.set(-4.4, 3.1, -3.4);
  scene.add(fill);

  const root = new T.Group();
  scene.add(root);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = options?.minDistance ?? 1.2;
  controls.maxDistance = options?.maxDistance ?? 14;
  controls.maxPolarAngle = options?.maxPolarAngle ?? Math.PI * 0.54;

  let disposed = false;
  let animFrameId = 0;
  let camAnimActive = false;
  let camStartPos: import("three").Vector3 | null = null;
  let camTargetPos: import("three").Vector3 | null = null;
  let targetStart: import("three").Vector3 | null = null;
  let targetEnd: import("three").Vector3 | null = null;
  let fovStart = baseFov;
  let fovEnd = baseFov;
  let camAnimT = 0;

  const renderNow = () => {
    if (disposed) return;
    renderer.render(scene, camera);
  };

  const flyTo = (
    pos: import("three").Vector3,
    target: import("three").Vector3,
    fov = baseFov,
    instant = false,
  ) => {
    if (disposed) return;
    if (instant || prefersReducedMotion()) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      renderer.render(scene, camera);
      camAnimActive = false;
      return;
    }
    camStartPos = camera.position.clone();
    camTargetPos = pos.clone();
    targetStart = controls.target.clone();
    targetEnd = target.clone();
    fovStart = camera.fov;
    fovEnd = fov;
    camAnimT = 0;
    camAnimActive = true;
  };

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const rw = Math.max(container.clientWidth, 1);
    const rh = Math.max(container.clientHeight, 1);
    camera.aspect = rw / rh;
    camera.updateProjectionMatrix();
    renderer.setSize(rw, rh);
    renderer.render(scene, camera);
  });
  resizeObserver.observe(container);

  const themeObserver = new MutationObserver(() => updateBg());
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });

  let prevTime = performance.now();
  const tick = (now: number) => {
    if (disposed) return;
    animFrameId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    if (camAnimActive && camStartPos && camTargetPos && targetStart && targetEnd) {
      camAnimT = Math.min(1, camAnimT + dt * 2.8);
      const ease = 1 - Math.pow(1 - camAnimT, 3);
      camera.position.lerpVectors(camStartPos, camTargetPos, ease);
      controls.target.lerpVectors(targetStart, targetEnd, ease);
      camera.fov = fovStart + (fovEnd - fovStart) * ease;
      camera.updateProjectionMatrix();
      if (camAnimT >= 1) camAnimActive = false;
    }

    options?.onFrame?.(dt);
    controls.update();
    renderer.render(scene, camera);
  };
  animFrameId = requestAnimationFrame(tick);

  return {
    T,
    scene,
    camera,
    renderer,
    controls,
    root,
    clearRoot: () => disposeThreeGroup(T, root),
    flyTo,
    renderNow,
    destroy: () => {
      disposed = true;
      if (animFrameId) cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      disposeThreeGroup(T, root);
      envRenderTarget.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
