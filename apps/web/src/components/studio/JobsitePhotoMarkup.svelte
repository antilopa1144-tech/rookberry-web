<script lang="ts">
  import { Camera, PenLine, Trash2, Undo2, RotateCcw, Check, X } from "@lucide/svelte";
  import {
    addProjectPhoto,
    deleteProjectPhoto,
    updateProjectPhotoCaption,
    updateProjectPhotoDataUrl,
    type StoredProjectPhoto,
  } from "../../lib/db";

  let {
    projectId,
    photos,
    onChange,
  }: {
    projectId: string;
    photos: StoredProjectPhoto[];
    onChange: () => Promise<void> | void;
  } = $props();

  let fileInput = $state<HTMLInputElement | null>(null);
  let uploadError = $state<string | null>(null);
  let busy = $state(false);

  // Annotation Modal State
  let editingPhoto = $state<StoredProjectPhoto | null>(null);
  let drawCanvas = $state<HTMLCanvasElement | null>(null);
  let baseImage: HTMLImageElement | null = null;
  let strokes = $state<Array<Array<{ x: number; y: number }>>>([]);
  let activeStroke: Array<{ x: number; y: number }> | null = null;
  let isDrawing = false;

  async function compressImageFile(file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Read error"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("Decode error"));
      im.src = dataUrl;
    });
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL("image/jpeg", 0.78);
    if (out.length > 85_000) {
      out = canvas.toDataURL("image/jpeg", 0.62);
    }
    return out;
  }

  async function handleFileSelect(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0) return;

    uploadError = null;
    busy = true;
    try {
      const remaining = Math.max(0, 4 - photos.length);
      if (remaining === 0) {
        uploadError = "Maximum 4 jobsite photos per project.";
        return;
      }
      for (const file of files.slice(0, remaining)) {
        const compressed = await compressImageFile(file);
        const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 48);
        await addProjectPhoto(projectId, {
          caption: baseName || "Jobsite Photo",
          dataUrl: compressed,
        });
      }
      await onChange();
    } catch {
      uploadError = "Could not compress image. Try a smaller JPG or PNG.";
    } finally {
      busy = false;
    }
  }

  function redrawCanvas() {
    const canvas = drawCanvas;
    if (!canvas || !baseImage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);

    const drawPath = (pts: Array<{ x: number; y: number }>) => {
      if (pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = "#d9622b";
      ctx.lineWidth = Math.max(3, Math.round(canvas.width / 190));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i]!.x, pts[i]!.y);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const s of strokes) drawPath(s);
    if (activeStroke) drawPath(activeStroke);
  }

  async function openMarkup(photo: StoredProjectPhoto) {
    editingPhoto = photo;
    strokes = [];
    activeStroke = null;
    const im = new Image();
    im.onload = () => {
      baseImage = im;
      if (drawCanvas) {
        drawCanvas.width = im.naturalWidth || 800;
        drawCanvas.height = im.naturalHeight || 560;
        redrawCanvas();
      }
    };
    im.src = photo.dataUrl;
  }

  function canvasPoint(e: PointerEvent): { x: number; y: number } {
    const canvas = drawCanvas!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  }

  function onPointerDown(e: PointerEvent) {
    if (!drawCanvas) return;
    isDrawing = true;
    activeStroke = [canvasPoint(e)];
    drawCanvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    if (!isDrawing || !activeStroke) return;
    activeStroke = [...activeStroke, canvasPoint(e)];
    redrawCanvas();
  }

  function onPointerUp() {
    if (!isDrawing || !activeStroke) return;
    isDrawing = false;
    if (activeStroke.length >= 2) {
      strokes = [...strokes, activeStroke];
    }
    activeStroke = null;
    redrawCanvas();
  }

  async function saveAnnotatedPhoto() {
    if (!editingPhoto || !drawCanvas) return;
    let out = drawCanvas.toDataURL("image/jpeg", 0.80);
    if (out.length > 88_000) {
      out = drawCanvas.toDataURL("image/jpeg", 0.64);
    }
    await updateProjectPhotoDataUrl(editingPhoto.id, out);
    editingPhoto = null;
    baseImage = null;
    await onChange();
  }
</script>

<div class="space-y-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <div class="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        Jobsite Photos &amp; Markup ({photos.length}/4)
      </div>
      <p class="text-[11px] text-[var(--text-secondary)]">
        Attached to Client Proposal PDF and hosted client quote link.
      </p>
    </div>
    <button
      type="button"
      disabled={busy || photos.length >= 4}
      onclick={() => fileInput?.click()}
      class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-blueprint)] disabled:opacity-45"
    >
      <Camera class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
      {busy ? "Compressing…" : "Add Site Photo"}
    </button>
    <input
      bind:this={fileInput}
      type="file"
      accept="image/*"
      multiple
      onchange={handleFileSelect}
      class="hidden"
      aria-label="Upload jobsite photo"
    />
  </div>

  {#if uploadError}
    <p class="text-xs text-red-600 dark:text-red-400">{uploadError}</p>
  {/if}

  {#if photos.length > 0}
    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {#each photos as photo (photo.id)}
        <div class="overflow-hidden rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2">
          <img
            src={photo.dataUrl}
            alt={photo.caption}
            class="h-32 w-full rounded object-cover"
          />
          <input
            type="text"
            value={photo.caption}
            maxlength={140}
            onchange={async (e) => {
              await updateProjectPhotoCaption(photo.id, (e.currentTarget as HTMLInputElement).value);
              await onChange();
            }}
            placeholder="Photo caption (e.g. East shower wall)"
            class="field-input mt-2 w-full px-2 py-1 text-xs text-[var(--text-primary)]"
          />
          <div class="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onclick={() => void openMarkup(photo)}
              class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] px-2 py-1 text-[11px] font-medium text-[var(--accent-blueprint)] hover:border-[var(--accent-blueprint)]"
            >
              <PenLine class="h-3 w-3" />
              Markup
            </button>
            <button
              type="button"
              onclick={async () => {
                await deleteProjectPhoto(photo.id);
                await onChange();
              }}
              aria-label="Remove site photo"
              class="inline-flex items-center gap-1 rounded border border-transparent px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-red-600"
            >
              <Trash2 class="h-3 w-3" />
              Remove
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if editingPhoto}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    role="dialog"
    aria-modal="true"
    aria-label="Annotate jobsite photo"
  >
    <div class="w-full max-w-2xl rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 shadow-2xl">
      <div class="mb-3 flex items-center justify-between gap-2">
        <div>
          <h4 class="text-sm font-bold text-[var(--text-primary)]">Mark Up Photo</h4>
          <p class="text-[11px] text-[var(--text-secondary)]">Draw with finger or mouse to highlight damaged areas, outlets, or trench lines.</p>
        </div>
        <button
          type="button"
          onclick={() => {
            editingPhoto = null;
            baseImage = null;
          }}
          aria-label="Close photo markup editor"
          class="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <canvas
        bind:this={drawCanvas}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerUp}
        class="max-h-[60vh] w-full touch-none rounded-lg border border-[var(--border-structural)] bg-black/10 object-contain cursor-crosshair"
      ></canvas>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <button
            type="button"
            disabled={strokes.length === 0}
            onclick={() => {
              strokes = strokes.slice(0, -1);
              redrawCanvas();
            }}
            class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            <Undo2 class="h-3.5 w-3.5" />
            Undo Stroke
          </button>
          <button
            type="button"
            disabled={strokes.length === 0}
            onclick={() => {
              strokes = [];
              redrawCanvas();
            }}
            class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
        <button
          type="button"
          onclick={saveAnnotatedPhoto}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)]"
        >
          <Check class="h-3.5 w-3.5" />
          Save Markup
        </button>
      </div>
    </div>
  </div>
{/if}
