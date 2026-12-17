/**
 * Lazy-loaded Three.js binary GLTF (.glb) exporter helper.
 * Ensures GLTFExporter never enters initial page bundles until the user clicks Export 3D .GLB.
 */
export async function exportObject3DToGlb(
  object3d: unknown,
  filename = "rookberry-3d-model.glb",
): Promise<void> {
  if (!object3d || typeof window === "undefined") return;
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      object3d as import("three").Object3D,
      (res) => {
        if (res instanceof ArrayBuffer) {
          resolve(res);
        } else {
          const json = JSON.stringify(res);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (err) => reject(err instanceof Error ? err : new Error("GLB export failed.")),
      { binary: true },
    );
  });

  const blob = new Blob([buffer], { type: "model/gltf-binary" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".glb") ? filename : `${filename}.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
