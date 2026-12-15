<script lang="ts">
  import { CheckCircle2, Loader2 } from "@lucide/svelte";
  import { trackFunnelEvent } from "../../lib/analytics";
  import { regionStore } from "../../lib/region.svelte";

  let email = $state("");
  let plan = $state<"pro" | "team">("pro");
  let role = $state<"contractor" | "workshop" | "estimator" | "diy">("contractor");
  let note = $state("");
  let submitting = $state(false);
  let submitted = $state(false);
  let errorMsg = $state<string | null>(null);

  async function handleSubmit(ev: Event) {
    ev.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || submitting) return;
    submitting = true;
    errorMsg = null;

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          plan,
          role,
          note: note.trim() || undefined,
          source: typeof window !== "undefined" ? window.location.pathname : "/pro",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `Could not join waitlist (HTTP ${res.status})`);
      }
      submitted = true;
      trackFunnelEvent("quote_valid", { tool: `pro-waitlist-${plan}`, market: regionStore.marketStandard });
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : "Could not submit right now. Please try again.";
    } finally {
      submitting = false;
    }
  }
</script>

{#if submitted}
  <div class="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
    <CheckCircle2 class="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" />
    <h3 class="mt-3 text-lg font-bold text-[var(--text-primary)]">You&apos;re on the Early Access list</h3>
    <p class="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
      We saved <span class="font-mono-num font-semibold text-[var(--text-primary)]">{email}</span> for
      <span class="font-semibold text-[var(--text-primary)]">{plan === "team" ? "Workshop Team" : "Rookberry Pro"}</span>.
      Early pilot members get 60 days free and direct help setting up their supplier price book.
    </p>
    <div class="mt-4 flex flex-wrap justify-center gap-3">
      <a
        href="/planners/room-takeoff"
        class="rounded-xl bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-canvas)] hover:opacity-90"
      >
        Start a Room Quote Now
      </a>
      <a
        href="/projects"
        class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
      >
        Open Your Local Projects
      </a>
    </div>
  </div>
{:else}
  <form onsubmit={handleSubmit} class="space-y-4">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
        Work Email
        <input
          type="email"
          required
          bind:value={email}
          placeholder="alex@apexremodeling.com"
          class="field-input min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      <label class="flex flex-col gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
        Primary Role
        <select
          bind:value={role}
          class="field-input min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="contractor">Remodeling Contractor / GC (1–20 crew)</option>
          <option value="workshop">Cabinet / Cut-to-Size Panel Workshop</option>
          <option value="estimator">Estimator / Project Manager</option>
          <option value="diy">Independent Woodworker / Builder</option>
        </select>
      </label>
    </div>

    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <button
        type="button"
        onclick={() => (plan = "pro")}
        class="rounded-xl border px-3.5 py-2.5 text-left transition {plan === 'pro'
          ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]'
          : 'border-[var(--border-structural)] bg-[var(--field)]'}"
      >
        <div class="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
          <span>Rookberry Pro</span>
          <span class="font-mono-num text-[var(--accent-brass)]">$29/mo</span>
        </div>
        <div class="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          Solo contractor · Cloud sync, shared price book, custom branding
        </div>
      </button>

      <button
        type="button"
        onclick={() => (plan = "team")}
        class="rounded-xl border px-3.5 py-2.5 text-left transition {plan === 'team'
          ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]'
          : 'border-[var(--border-structural)] bg-[var(--field)]'}"
      >
        <div class="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
          <span>Workshop Team (5 seats)</span>
          <span class="font-mono-num text-[var(--accent-brass)]">$79/mo</span>
        </div>
        <div class="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          Crew &amp; shop · Shared cut lists, revision history, team pricing
        </div>
      </button>
    </div>

    <label class="flex flex-col gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
      What takes the longest on your quotes today? (Optional)
      <input
        type="text"
        maxlength={260}
        bind:value={note}
        placeholder="e.g. Updating lumber/sheet prices from Home Depot, or quoting multi-room baths"
        class="field-input min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)]"
      />
    </label>

    {#if errorMsg}
      <p class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
        {errorMsg}
      </p>
    {/if}

    <button
      type="submit"
      disabled={submitting || !email.trim()}
      class="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-blueprint)] px-5 py-2.5 text-sm font-bold text-[var(--accent-blueprint-fg)] transition hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-50"
    >
      {#if submitting}
        <Loader2 class="h-4 w-4 animate-spin" />
        Saving your spot…
      {:else}
        Request Early Access (No Credit Card Required)
      {/if}
    </button>
    <p class="text-center text-[11px] text-[var(--text-secondary)]">
      Zero spam. We only email when your Pro invite is ready or to offer a 15-minute setup call.
    </p>
  </form>
{/if}
