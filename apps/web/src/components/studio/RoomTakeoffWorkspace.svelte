<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    ArrowRight,
    Briefcase,
    Check,
    ExternalLink,
    FileDown,
    FolderPlus,
    ImagePlus,
    Loader2,
    Mic,
    Plus,
    RotateCcw,
    Share2,
    Square,
    Trash2,
    Wand2,
  } from "@lucide/svelte";
  import {
    computeRoomProject,
    createDefaultRoomProjectInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    formatLinear,
    formatMm,
    getUiStrings,
    REGION_PRESETS,
    ROOM_PROJECT_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type RoomProjectInput,
    type RoomTradeId,
    type ScenarioId,
    type TilePattern,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject, getDb, setActiveProjectId } from "../../lib/db";
  import { downloadRoomProjectPdf } from "../../lib/pdf-export";
  import { trackFunnelEvent } from "../../lib/analytics";
  import {
    compressImageToDataUrl,
    parseRoomNotesWithAi,
    transcribeAudioBlobWithAi,
  } from "../../lib/ai-client";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let rooms = $state<RoomProjectInput[]>([createDefaultRoomProjectInput("us")]);
  let activeRoomIndex = $state(0);
  let input = $state<RoomProjectInput>(createDefaultRoomProjectInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let creatingQuote = $state(false);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);
  const ui = $derived(getUiStrings(regionStore.uiLang));

  function cloneRoomInput(src: RoomProjectInput): RoomProjectInput {
    return { ...src, trades: { ...src.trades } };
  }

  function switchRoomTab(idx: number) {
    if (idx === activeRoomIndex || idx < 0 || idx >= rooms.length) return;
    rooms[activeRoomIndex] = cloneRoomInput(input);
    activeRoomIndex = idx;
    input = cloneRoomInput(rooms[idx]!);
  }

  function addRoomTab() {
    rooms[activeRoomIndex] = cloneRoomInput(input);
    const nextIdx = rooms.length + 1;
    const newRoom = createDefaultRoomProjectInput(market, unitSystem);
    newRoom.roomName = `Room ${nextIdx}`;
    newRoom.trades = { ...input.trades };
    rooms = [...rooms, newRoom];
    activeRoomIndex = rooms.length - 1;
    input = cloneRoomInput(newRoom);
  }

  function removeRoomTab(idx: number) {
    if (rooms.length <= 1) return;
    rooms[activeRoomIndex] = cloneRoomInput(input);
    const nextRooms = rooms.filter((_, i) => i !== idx);
    rooms = nextRooms;
    activeRoomIndex = Math.min(activeRoomIndex, nextRooms.length - 1);
    input = cloneRoomInput(nextRooms[activeRoomIndex]!);
  }

  // Jobsite Notes, Voice & Floor-Plan Photo AI Intake
  let notesInput = $state("");
  let aiParsing = $state(false);
  let aiStatus = $state<string | null>(null);
  let aiError = $state<string | null>(null);
  let scannedPlanThumb = $state<string | null>(null);
  let previousInputSnapshot = $state<RoomProjectInput | null>(null);
  let isRecording = $state(false);
  let isTranscribing = $state(false);
  let recordingSeconds = $state(0);
  let mediaRecorder: MediaRecorder | null = null;
  let recordingTimer: ReturnType<typeof setInterval> | null = null;
  let audioChunks: Blob[] = [];

  async function applyAiNotes(textToParse?: string) {
    const clean = (textToParse ?? notesInput).trim();
    if (!clean || aiParsing) return;
    aiParsing = true;
    aiError = null;
    aiStatus = null;
    try {
      const res = await parseRoomNotesWithAi({
        text: clean,
        marketStandard: market,
        unitSystem,
      });
      previousInputSnapshot = {
        ...input,
        trades: { ...input.trades },
      };
      input = {
        ...input,
        ...res.parsed,
        trades: {
          ...input.trades,
          ...(res.parsed.trades ?? {}),
        },
        marketStandard: market,
        unitSystem,
      };
      aiStatus = res.summary;
      trackFunnelEvent("quote_valid", { tool: "room-takeoff-ai-parse", market });
    } catch (err) {
      aiError = err instanceof Error ? err.message : "Could not parse notes.";
    } finally {
      aiParsing = false;
    }
  }

  async function handlePlanPhotoUpload(ev: Event) {
    const el = ev.currentTarget as HTMLInputElement;
    const file = el.files?.[0];
    el.value = "";
    if (!file || aiParsing) return;
    aiParsing = true;
    aiError = null;
    aiStatus = null;
    try {
      const imageDataUrl = await compressImageToDataUrl(file, 1400, 0.82);
      scannedPlanThumb = imageDataUrl;
      const res = await parseRoomNotesWithAi({
        imageDataUrl,
        text: notesInput.trim() || undefined,
        marketStandard: market,
        unitSystem,
      });
      previousInputSnapshot = {
        ...input,
        trades: { ...input.trades },
      };
      input = {
        ...input,
        ...res.parsed,
        trades: {
          ...input.trades,
          ...(res.parsed.trades ?? {}),
        },
        marketStandard: market,
        unitSystem,
      };
      aiStatus = res.summary;
      trackFunnelEvent("quote_valid", { tool: "room-takeoff-plan-photo", market });
    } catch (err) {
      aiError = err instanceof Error ? err.message : "Could not read floor plan image.";
    } finally {
      aiParsing = false;
    }
  }

  function undoAiFill() {
    if (!previousInputSnapshot) return;
    input = previousInputSnapshot;
    previousInputSnapshot = null;
    aiStatus = null;
    scannedPlanThumb = null;
  }

  async function toggleVoiceRecording() {
    if (isRecording) {
      stopVoiceRecording();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      aiError = "Microphone access is not available in this browser.";
      return;
    }
    aiError = null;
    aiStatus = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorder = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingTimer) {
          clearInterval(recordingTimer);
          recordingTimer = null;
        }
        isRecording = false;
        const blob = new Blob(audioChunks, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 400) {
          aiError = "Recording was too short. Speak for 2–15 seconds.";
          return;
        }
        isTranscribing = true;
        try {
          const tRes = await transcribeAudioBlobWithAi(blob);
          if (!tRes.text.trim()) {
            aiError = "No speech detected in recording. Please try again.";
            return;
          }
          notesInput = tRes.text.trim();
          await applyAiNotes(notesInput);
        } catch (err) {
          aiError = err instanceof Error ? err.message : "Voice transcription failed.";
        } finally {
          isTranscribing = false;
        }
      };

      recorder.start();
      isRecording = true;
      recordingSeconds = 0;
      recordingTimer = setInterval(() => {
        recordingSeconds += 1;
        if (recordingSeconds >= 30) {
          stopVoiceRecording();
        }
      }, 1000);
    } catch {
      aiError = "Microphone permission denied. You can still type or paste notes above.";
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
  }

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(ROOM_PROJECT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const currencyCode = $derived(REGION_PRESETS[market].currency);

  const effectiveInput = $derived<RoomProjectInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeRoomProject(effectiveInput));

  const allRoomsResults = $derived(
    rooms.map((r, idx) =>
      idx === activeRoomIndex
        ? result
        : computeRoomProject({ ...r, marketStandard: market, unitSystem }),
    ),
  );

  const multiRoomFloorAreaM2 = $derived(
    allRoomsResults.reduce((s, r) => s + r.geometry.floorAreaM2, 0),
  );

  const multiRoomMaterialCount = $derived(
    allRoomsResults.reduce((s, r) => s + r.combinedMaterials.length, 0),
  );

  const multiRoomEstimatedCost = $derived(
    allRoomsResults.reduce(
      (sum, r) =>
        sum +
        r.combinedMaterials.reduce((rs, item) => {
          const price = customPrices[item.id] ?? item.defaultUnitPrice;
          return rs + item.purchaseCount * price;
        }, 0),
      0,
    ),
  );

  const activeTrades = $derived(result.trades.filter((t) => t.enabled));

  const tradeCost = (tradeId: RoomTradeId) => {
    const t = result.trades.find((x) => x.id === tradeId);
    if (!t || !t.enabled) return 0;
    return t.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0);
  };

  const estimatedTotalCost = $derived(
    result.combinedMaterials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  // Scaled 2D floor plan SVG geometry (rect or L-shape)
  const floorSvg = $derived.by(() => {
    const L = Math.max(1200, result.input.roomLengthMm);
    const W = Math.max(1200, result.input.roomWidthMm);
    const maxW = 420;
    const maxH = 150;
    const scale = Math.min(maxW / L, maxH / W);
    const drawW = L * scale;
    const drawH = W * scale;
    const ox = (540 - drawW) / 2;
    const oy = (200 - drawH) / 2;

    if (result.input.roomShape === "l-shape" && result.input.cutoutLengthMm > 0 && result.input.cutoutWidthMm > 0) {
      const cW = result.input.cutoutLengthMm * scale;
      const cH = result.input.cutoutWidthMm * scale;
      const pts = [
        `${ox},${oy}`,
        `${ox + drawW},${oy}`,
        `${ox + drawW},${oy + drawH - cH}`,
        `${ox + drawW - cW},${oy + drawH - cH}`,
        `${ox + drawW - cW},${oy + drawH}`,
        `${ox},${oy + drawH}`,
      ].join(" ");
      return { ox, oy, drawW, drawH, poly: pts, isL: true, cW, cH };
    }

    const pts = `${ox},${oy} ${ox + drawW},${oy} ${ox + drawW},${oy + drawH} ${ox},${oy + drawH}`;
    return { ox, oy, drawW, drawH, poly: pts, isL: false, cW: 0, cH: 0 };
  });

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roomName: p.roomName,
      roomShape: p.roomShape,
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      cutoutLengthMm: p.cutoutLengthMm,
      cutoutWidthMm: p.cutoutWidthMm,
      ceilingHeightMm: p.ceilingHeightMm,
      doorCount: p.doorCount,
      windowCount: p.windowCount,
    };
  }

  async function copyShareUrl() {
    const token = encodeShareState({
      v: 1,
      input: effectiveInput,
      customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined,
    });
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    trackFunnelEvent("quote_exported", { tool: "room-takeoff", market, format: "room-pdf" });
    await downloadRoomProjectPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  function buildBomRows() {
    return allRoomsResults.flatMap((roomRes, idx) => {
      const fallback = `Room ${idx + 1}`;
      const cleanRoom = (roomRes.input.roomName || fallback).trim().slice(0, 48) || fallback;
      return roomRes.combinedMaterials.map((item) => ({
        room: cleanRoom,
        name: item.name,
        category: item.category,
        purchaseCount: item.purchaseCount,
        purchaseUnitLabel: item.purchaseUnitLabel,
        packSizeLabel: item.packSizeLabel,
        exactLabel: item.exactQtyLabel,
        unitPrice: customPrices[item.id] ?? item.defaultUnitPrice,
      }));
    });
  }

  async function handleAddToProject() {
    const rows = buildBomRows();
    if (rows.length === 0) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "room-takeoff",
      rows,
    );
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${rows.length} items`;
      trackFunnelEvent("bom_added", { tool: "room-takeoff", market });
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2400);
  }

  async function handleCreateProjectAndQuote() {
    const rows = buildBomRows();
    if (rows.length === 0 || creatingQuote) return;
    creatingQuote = true;
    try {
      const db = getDb();
      if (db) {
        const now = Date.now();
        const projId = `proj-room-${now}`;
        const name = (input.roomName || "Room Remodel").trim().slice(0, 60);
        await db.projects.put({
          id: projId,
          name,
          marketStandard: market,
          createdAt: now,
          updatedAt: now,
        });
        setActiveProjectId(projId);
      }
      const { totalCount, persisted } = await addItemsToActiveProject(
        market,
        "room-takeoff",
        buildBomRows(),
      );
      if (persisted) {
        regionStore.setBomCount(totalCount);
        trackFunnelEvent("quote_valid", { tool: "room-takeoff", market });
        window.location.href = "/projects";
      } else {
        addedMessage = "Storage blocked";
        setTimeout(() => (addedMessage = null), 2400);
      }
    } finally {
      creatingQuote = false;
    }
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{
        v: 1;
        input: RoomProjectInput;
        customPrices?: Record<string, number>;
      }>(shareParam);
      if (decoded?.v === 1 && decoded.input) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.input.marketStandard, false);
        regionStore.setUnitSystem(decoded.input.unitSystem, false);
        input = decoded.input;
        if (decoded.customPrices) customPrices = { ...decoded.customPrices };
        lastMarketSynced = decoded.input.marketStandard;
      }
    }
    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      input = createDefaultRoomProjectInput(regionStore.marketStandard, regionStore.unitSystem);
    }
    trackFunnelEvent("tool_open", { tool: "room-takeoff", market: regionStore.marketStandard });
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      const fresh = createDefaultRoomProjectInput(currentMarket, regionStore.unitSystem);
      rooms = [cloneRoomInput(fresh)];
      activeRoomIndex = 0;
      input = fresh;
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />

  <!-- Shared 2D Architectural Room Floor Plan + Multi-Room Tab Bar -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-structural)] pb-2.5">
      {#each rooms as rm, idx (idx)}
        {@const tabName = idx === activeRoomIndex ? (input.roomName || `Room ${idx + 1}`) : (rm.roomName || `Room ${idx + 1}`)}
        <div class="inline-flex items-center rounded-full border text-xs font-semibold {idx === activeRoomIndex
          ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'}">
          <button
            type="button"
            onclick={() => switchRoomTab(idx)}
            class="px-3 py-1 whitespace-nowrap"
          >
            {tabName}
          </button>
          {#if rooms.length > 1}
            <button
              type="button"
              onclick={() => removeRoomTab(idx)}
              aria-label={`Remove ${tabName}`}
              class="pr-2.5 opacity-75 hover:opacity-100"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          {/if}
        </div>
      {/each}
      <button
        type="button"
        onclick={addRoomTab}
        class="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--accent-brass)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-brass)] hover:bg-[var(--accent-brass-soft)]"
      >
        <Plus class="h-3 w-3" />
        Add Room
      </button>
      {#if rooms.length > 1}
        <span class="font-mono-num ml-auto text-[11px] font-semibold text-[var(--text-secondary)]">
          {rooms.length} Rooms Rollup: {formatArea(multiRoomFloorAreaM2, unitSystem)} · {multiRoomMaterialCount} lines · {currencySymbol}{multiRoomEstimatedCost.toFixed(0)}
        </span>
      {/if}
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          Shared Room Measurement — {input.roomName || "Room Remodel"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Floor {formatArea(result.geometry.floorAreaM2, unitSystem)} · Net Walls {formatArea(result.geometry.netWallAreaM2, unitSystem)} · Perimeter {formatLinear(result.geometry.perimeterM, unitSystem)}
        </p>
      </div>
      <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--field)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-brass)]">
        {activeTrades.length} of 8 trades linked
      </span>
    </div>

    <svg
      viewBox="0 0 540 220"
      class="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/85"
      role="img"
      aria-label="2D architectural room floor plan driving drywall, paint, tile, and trim quantities"
    >
      <polygon
        points={floorSvg.poly}
        class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
        stroke-width="2"
      />
      <!-- Length dimension (top) -->
      <text
        x={floorSvg.ox + floorSvg.drawW / 2}
        y={Math.max(16, floorSvg.oy - 8)}
        text-anchor="middle"
        class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
      >
        Length: {formatMm(result.input.roomLengthMm, unitSystem)}
      </text>
      <!-- Width dimension (left) -->
      <text
        x={Math.max(12, floorSvg.ox - 10)}
        y={floorSvg.oy + floorSvg.drawH / 2}
        text-anchor="end"
        class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
      >
        {formatMm(result.input.roomWidthMm, unitSystem)}
      </text>
      <!-- Center geometry summary -->
      <text
        x={floorSvg.ox + floorSvg.drawW * (floorSvg.isL ? 0.36 : 0.5)}
        y={floorSvg.oy + floorSvg.drawH * 0.48}
        text-anchor="middle"
        class="fill-[var(--text-primary)] font-mono-num text-[13px] font-bold"
      >
        {formatArea(result.geometry.floorAreaM2, unitSystem)}
      </text>
      <text
        x={floorSvg.ox + floorSvg.drawW * (floorSvg.isL ? 0.36 : 0.5)}
        y={floorSvg.oy + floorSvg.drawH * 0.48 + 16}
        text-anchor="middle"
        class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
      >
        H {formatMm(result.input.ceilingHeightMm, unitSystem)} · {result.input.doorCount}d / {result.input.windowCount}w
      </text>
      {#if floorSvg.isL}
        <text
          x={floorSvg.ox + floorSvg.drawW - floorSvg.cW / 2}
          y={floorSvg.oy + floorSvg.drawH - floorSvg.cH / 2 + 4}
          text-anchor="middle"
          class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
        >
          Notch
        </text>
      {/if}
    </svg>
  </div>

  <!-- RIGHT CONTROLS: One Room Measurement + 4 Trade Toggles -->
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Shared room measurement inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Measure Once, Price Up to 8 Trades</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        One measurement drives Framing, Drywall, Insulation, Paint, Flooring, Tile, Trim, and Lighting across multi-room quotes.
      </p>
    </div>

    <!-- Jobsite Notes, Voice & Floor-Plan Photo Intake (AI -> Deterministic SI Core) -->
    <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/70 p-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-[var(--text-primary)]">
          Quick Fill: Notes, Voice, or Floor-Plan Photo
        </span>
        <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">
          Verified by SI engine
        </span>
      </div>
      <textarea
        bind:value={notesInput}
        rows={2}
        placeholder={unitSystem === "metric"
          ? "e.g. Bathroom 3.4 × 2.6 m, ceiling 2.5 m, 1 door, 1 window — or upload a floor-plan photo below"
          : "e.g. Primary bath 11×9 ft, 8 ft ceiling, 1 door, 1 window — or upload a floor-plan sketch below"}
        class="field-input w-full resize-none px-2.5 py-2 text-xs text-[var(--text-primary)]"
      ></textarea>
      <div class="flex flex-wrap items-center gap-2">
        <label
          class="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--field)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-blueprint)] {aiParsing || isTranscribing ? 'pointer-events-none opacity-50' : ''}"
          title="Upload a photo or screenshot of a room floor plan or hand-drawn sketch"
        >
          <ImagePlus class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Plan Photo
          <input
            type="file"
            accept="image/*"
            disabled={aiParsing || isTranscribing}
            onchange={handlePlanPhotoUpload}
            class="hidden"
          />
        </label>

        <button
          type="button"
          onclick={toggleVoiceRecording}
          disabled={isTranscribing || aiParsing}
          class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition {isRecording
            ? 'border-red-500/60 bg-red-500/15 text-red-600 dark:text-red-400'
            : 'border-[var(--border-structural)] bg-[var(--field)] text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]'}"
        >
          {#if isRecording}
            <Square class="h-3.5 w-3.5 fill-current" />
            Stop ({recordingSeconds}s)
          {:else if isTranscribing}
            <Loader2 class="h-3.5 w-3.5 animate-spin" />
            Transcribing…
          {:else}
            <Mic class="h-3.5 w-3.5" />
            Dictate
          {/if}
        </button>

        <button
          type="button"
          onclick={() => applyAiNotes()}
          disabled={aiParsing || isTranscribing || !notesInput.trim()}
          class="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-blueprint)] px-3 py-1.5 text-xs font-bold text-[var(--accent-blueprint-fg)] transition hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-50"
        >
          {#if aiParsing}
            <Loader2 class="h-3.5 w-3.5 animate-spin" />
            Extracting dimensions…
          {:else}
            <Wand2 class="h-3.5 w-3.5" />
            Fill Room &amp; Trades
          {/if}
        </button>
      </div>

      {#if aiStatus}
        <div class="flex items-start justify-between gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-[11px] text-[var(--text-primary)]">
          <div class="flex items-start gap-2 min-w-0">
            {#if scannedPlanThumb}
              <img
                src={scannedPlanThumb}
                alt="Scanned room sketch thumbnail"
                class="h-10 w-10 shrink-0 rounded border border-[var(--border-structural)] object-cover"
              />
            {/if}
            <span>{aiStatus} Verify dimensions below.</span>
          </div>
          {#if previousInputSnapshot}
            <button
              type="button"
              onclick={undoAiFill}
              class="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent-brass)] hover:underline"
            >
              <RotateCcw class="h-3 w-3" />
              Undo
            </button>
          {/if}
        </div>
      {/if}
      {#if aiError}
        <p class="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
          {aiError}
        </p>
      {/if}
    </div>

    <!-- Room Presets -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as p (p.id)}
          <button
            type="button"
            onclick={() => applyPreset(p.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Room Name + Shape -->
    <div class="space-y-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Room / Zone Name
        <input
          type="text"
          bind:value={input.roomName}
          placeholder="Master Bedroom Remodel"
          class="field-input px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          onclick={() => (input.roomShape = "rect")}
          class="rounded-xl border px-3 py-2 text-xs font-semibold {input.roomShape === 'rect'
            ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
            : 'border-[var(--border-structural)] bg-[var(--field)] text-[var(--text-secondary)]'}"
        >
          Rectangular Room
        </button>
        <button
          type="button"
          onclick={() => {
            input.roomShape = "l-shape";
            if (!input.cutoutLengthMm) input.cutoutLengthMm = Math.round(input.roomLengthMm * 0.35);
            if (!input.cutoutWidthMm) input.cutoutWidthMm = Math.round(input.roomWidthMm * 0.35);
          }}
          class="rounded-xl border px-3 py-2 text-xs font-semibold {input.roomShape === 'l-shape'
            ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
            : 'border-[var(--border-structural)] bg-[var(--field)] text-[var(--text-secondary)]'}"
        >
          L-Shaped Room
        </button>
      </div>
    </div>

    <!-- Dimensions -->
    <div class="grid grid-cols-1 gap-3">
      <SmartDimensionInput
        label="Room Length"
        bind:valueMm={input.roomLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1200}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Room Width"
        bind:valueMm={input.roomWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1200}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Ceiling Height"
        bind:valueMm={input.ceilingHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1800}
        maxMm={6000}
      />
    </div>

    {#if input.roomShape === "l-shape"}
      <div class="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
        <SmartDimensionInput
          label="Notch Length"
          bind:valueMm={input.cutoutLengthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomLengthMm - 600)}
        />
        <SmartDimensionInput
          label="Notch Width"
          bind:valueMm={input.cutoutWidthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomWidthMm - 600)}
        />
      </div>
    {/if}

    <!-- Shared Openings -->
    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Doors
        <input
          type="number"
          min={0}
          max={12}
          bind:value={input.doorCount}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Windows
        <input
          type="number"
          min={0}
          max={20}
          bind:value={input.windowCount}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <!-- Connected Trades Scope -->
    <div class="space-y-2.5 border-t border-[var(--border-structural)] pt-4">
      <span class="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        Included Trades (8-in-1 Scope)
      </span>

      <div class="space-y-2">
        <!-- Framing -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.framing} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Wall Stud Framing &amp; Sheathing
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.framing ? `${currencySymbol}${tradeCost("framing").toFixed(0)}` : "Off"}
            </span>
          </label>
        </div>

        <!-- Insulation -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.insulation} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Wall &amp; Cavity Insulation
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.insulation ? `${currencySymbol}${tradeCost("insulation").toFixed(0)}` : "Off"}
            </span>
          </label>
        </div>

        <!-- Drywall -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.drywall} class="h-4 w-4 accent-[var(--accent-brass)]" />
              {market === "uk" ? "Plasterboard & Drylining" : "Drywall & Finishing"}
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.drywall ? `${currencySymbol}${tradeCost("drywall").toFixed(0)}` : "Off"}
            </span>
          </label>
          {#if input.trades.drywall}
            <div class="mt-2 flex flex-wrap gap-3 pl-6 text-xs text-[var(--text-secondary)]">
              <label class="inline-flex items-center gap-1.5">
                <input type="checkbox" bind:checked={input.drywallIncludeCeiling} class="accent-[var(--accent-brass)]" />
                Include ceiling
              </label>
              <label class="inline-flex items-center gap-1.5">
                <input type="checkbox" bind:checked={input.drywallIncludeFraming} class="accent-[var(--accent-brass)]" />
                Include studs/tracks
              </label>
            </div>
          {/if}
        </div>

        <!-- Paint -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.paint} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Paint &amp; Primer
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.paint ? `${currencySymbol}${tradeCost("paint").toFixed(0)}` : "Off"}
            </span>
          </label>
          {#if input.trades.paint}
            <div class="mt-2 flex flex-wrap items-center gap-3 pl-6 text-xs text-[var(--text-secondary)]">
              <label class="inline-flex items-center gap-1.5">
                Coats
                <select bind:value={input.paintCoats} class="field-input !min-h-[34px] px-2 py-0.5 text-xs">
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                </select>
              </label>
              <label class="inline-flex items-center gap-1.5">
                <input type="checkbox" bind:checked={input.paintIncludeCeiling} class="accent-[var(--accent-brass)]" />
                Ceiling
              </label>
              <label class="inline-flex items-center gap-1.5">
                <input type="checkbox" bind:checked={input.paintIncludePrimer} class="accent-[var(--accent-brass)]" />
                Primer
              </label>
            </div>
          {/if}
        </div>

        <!-- Hardwood / LVP Flooring -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.flooring} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Hardwood / LVP Flooring
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.flooring ? `${currencySymbol}${tradeCost("flooring").toFixed(0)}` : "Off"}
            </span>
          </label>
        </div>

        <!-- Floor Tile -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.tile} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Floor Tile &amp; Grout
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.tile ? `${currencySymbol}${tradeCost("tile").toFixed(0)}` : "Off"}
            </span>
          </label>
          {#if input.trades.tile}
            <div class="mt-2 pl-6 text-xs text-[var(--text-secondary)]">
              <label class="inline-flex items-center gap-2">
                Pattern
                <select
                  value={input.tilePattern}
                  onchange={(e) => (input.tilePattern = (e.currentTarget as HTMLSelectElement).value as TilePattern)}
                  class="field-input px-2 py-0.5 text-xs"
                >
                  <option value="straight">Straight Grid</option>
                  <option value="offset-half">Half Offset (Running Bond)</option>
                  <option value="offset-third">1/3 Offset (Large Format)</option>
                  <option value="diagonal">45° Diagonal</option>
                </select>
              </label>
            </div>
          {/if}
        </div>

        <!-- Baseboard & Trim -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.baseboard} class="h-4 w-4 accent-[var(--accent-brass)]" />
              {market === "uk" ? "Skirting & Architrave" : "Baseboard & Door Casing"}
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.baseboard ? `${currencySymbol}${tradeCost("baseboard").toFixed(0)}` : "Off"}
            </span>
          </label>
          {#if input.trades.baseboard}
            <div class="mt-2 pl-6 text-xs text-[var(--text-secondary)]">
              <label class="inline-flex items-center gap-1.5">
                <input type="checkbox" bind:checked={input.baseboardIncludeCasing} class="accent-[var(--accent-brass)]" />
                Include door casing trim
              </label>
            </div>
          {/if}
        </div>

        <!-- Recessed Ceiling Lighting -->
        <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
          <label class="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.trades.lighting} class="h-4 w-4 accent-[var(--accent-brass)]" />
              Recessed Ceiling Lighting
            </span>
            <span class="font-mono-num text-xs text-[var(--accent-brass)]">
              {input.trades.lighting ? `${currencySymbol}${tradeCost("lighting").toFixed(0)}` : "Off"}
            </span>
          </label>
        </div>
      </div>
    </div>
  </section>

  <!-- LEFT OUTPUT: Unified Room Takeoff & Quote Launcher -->
  <section id="estimate" class="studio-output space-y-5" aria-label="Unified multi-trade room estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Waste allowance scenario">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="text-xs"
          >
            {sc.shortLabel}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Combined Room Materials ({activeTrades.length} {activeTrades.length === 1 ? "trade" : "trades"} · {currencyCode})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {currencySymbol}{estimatedTotalCost.toFixed(0)}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {result.combinedMaterials.length} purchase lines · Floor {formatArea(result.geometry.floorAreaM2, unitSystem)} · Walls {formatArea(result.geometry.netWallAreaM2, unitSystem)}
            {#if rooms.length > 1}
              · All {rooms.length} Rooms: <strong class="text-[var(--text-primary)]">{currencySymbol}{multiRoomEstimatedCost.toFixed(0)}</strong>
            {/if}
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={result.combinedMaterials.length === 0 || creatingQuote}
            onclick={handleCreateProjectAndQuote}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-40"
          >
            <Briefcase class="h-3.5 w-3.5" />
            <span>{creatingQuote ? "Opening Quote…" : "Build Client Quote"}</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={result.combinedMaterials.length === 0}
            onclick={handleAddToProject}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            {#if addedMessage}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              {addedMessage}
            {:else}
              <FolderPlus class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {ui.addToBom}
            {/if}
          </button>
          <button
            type="button"
            disabled={result.combinedMaterials.length === 0}
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            {ui.exportPdf}
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {ui.shareLink}
            {/if}
          </button>
        </div>
      </div>

      <!-- Connected Trade Summary Grid -->
      <div class="grid grid-cols-1 gap-3 border-t border-[var(--border-structural)] pt-4 sm:grid-cols-2">
        {#each result.trades as trade (trade.id)}
          <div
            class="flex flex-col justify-between rounded-xl border p-3.5 {trade.enabled
              ? 'border-[var(--border-structural)] bg-[var(--field)]'
              : 'border-dashed border-[var(--border-structural)] bg-[var(--bg-subtle)]/35 opacity-55'}"
          >
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs font-semibold text-[var(--text-secondary)]">{trade.title}</div>
                <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--text-primary)]">
                  {trade.enabled ? trade.headlineMetric : "Excluded"}
                </div>
                <p class="mt-0.5 text-xs text-[var(--text-secondary)]">{trade.summary}</p>
              </div>
              {#if trade.enabled}
                <span class="font-mono-num shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-brass)]">
                  {currencySymbol}{tradeCost(trade.id).toFixed(0)}
                </span>
              {/if}
            </div>
            <div class="mt-3 flex items-center justify-between border-t border-[var(--border-structural)] pt-2 text-xs">
              <span class="font-mono-num text-[var(--text-secondary)]">{trade.badge}</span>
              <a
                href={trade.deepLinkHref}
                class="inline-flex items-center gap-1 font-semibold text-[var(--accent-brass)] hover:underline"
              >
                Fine-tune studio
                <ExternalLink class="h-3 w-3" />
              </a>
            </div>
          </div>
        {/each}
      </div>
    </div>

    <!-- Unified Editable Shopping List Grouped by Trade -->
    {#if activeTrades.length > 0}
      <div class="surface-card space-y-4 p-4 sm:p-5">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">
            Unified Material Schedule ({result.combinedMaterials.length} lines)
          </h3>
          <span class="font-mono-num text-sm font-bold text-[var(--accent-brass)]">
            Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
          </span>
        </div>

        {#each activeTrades as trade (trade.id)}
          <div class="space-y-1">
            <div class="font-mono-num flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>{trade.title}</span>
              <span>{currencySymbol}{tradeCost(trade.id).toFixed(0)}</span>
            </div>
            <div class="divide-y divide-[var(--border-structural)]">
              {#each trade.materials as item (item.id)}
                {@const unitPrice = customPrices[item.id] ?? item.defaultUnitPrice}
                <div class="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-baseline gap-2">
                      <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent-blueprint)]">
                        {item.purchaseCount} {item.purchaseUnitLabel}
                      </span>
                      <span class="text-sm font-semibold text-[var(--text-primary)]">{item.name}</span>
                    </div>
                    <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {item.subtitle} · Exact: <span class="font-mono-num">{item.exactQtyLabel}</span>
                    </p>
                  </div>

                  <div class="flex items-center gap-2 self-end sm:self-center">
                    <label class="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <span>{currencySymbol}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        aria-label={`Unit price for ${item.name}`}
                        value={unitPrice}
                        oninput={(e) => {
                          const val = Number((e.currentTarget as HTMLInputElement).value);
                          customPrices = { ...customPrices, [item.id]: Number.isFinite(val) ? val : 0 };
                        }}
                        class="field-input font-mono-num w-16 px-2 py-1 text-right text-xs"
                      />
                    </label>
                    <span class="font-mono-num w-16 text-right text-xs font-semibold text-[var(--text-primary)]">
                      {currencySymbol}{(item.purchaseCount * unitPrice).toFixed(0)}
                    </span>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <div class="surface-card p-6 text-center text-sm text-[var(--text-secondary)]">
        Enable at least one trade on the right to compute a room material schedule.
      </div>
    {/if}
  </section>

  <StickyEstimateBar
    headline={`${currencySymbol}${estimatedTotalCost.toFixed(0)}`}
    sublabel={`${activeTrades.length} trades · ${result.combinedMaterials.length} items`}
    onAdd={handleAddToProject}
    {addedMessage}
  />
</div>
