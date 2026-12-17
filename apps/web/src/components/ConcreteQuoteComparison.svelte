<script lang="ts">
  let bags = $state<number | undefined>(45);
  let bagPrice = $state<number | undefined>();
  let extra = $state<number | undefined>();
  let delivered = $state<number | undefined>();

  function cents(value: number | undefined) {
    if (value == null || !Number.isFinite(value) || value < 0 || value > 1000000) return null;
    return Math.round((value + Number.EPSILON) * 100);
  }

  const total = $derived.by(() => {
    const unit = cents(bagPrice);
    const mixing = cents(extra ?? 0);
    if (bags == null || !Number.isSafeInteger(bags) || bags < 1 || bags > 1000000 ||
        unit == null || mixing == null) return null;
    return bags * unit + mixing;
  });
  const truck = $derived(cents(delivered));
  const delta = $derived(total == null || truck == null ? null : total - truck);
  const money = (value: number) => (value / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<section class="surface-card my-7 space-y-4 p-5" aria-labelledby="compare-concrete">
  <h2 id="compare-concrete" class="text-lg font-bold">Compare your concrete quotes</h2>
  <p class="text-sm text-[var(--text-secondary)]">
    The example starts with 45 bags for one cubic yard, before waste. Replace the count with your order.
    Use one currency and the same pour volume for both offers.
  </p>
  <div class="grid gap-3 sm:grid-cols-2">
    <label class="grid min-w-0 gap-1 text-sm font-medium">
      Bags to buy
      <input class="field-input w-full px-3 py-2" type="number" min="1" max="1000000" step="1" inputmode="numeric" bind:value={bags} />
    </label>
    <label class="grid min-w-0 gap-1 text-sm font-medium">
      Price per bag
      <input class="field-input w-full px-3 py-2" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" bind:value={bagPrice} placeholder="Supplier price" />
    </label>
    <label class="grid min-w-0 gap-1 text-sm font-medium">
      Bag delivery and mixing
      <input class="field-input w-full px-3 py-2" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" bind:value={extra} placeholder="Optional" />
    </label>
    <label class="grid min-w-0 gap-1 text-sm font-medium">
      Ready-mix total with delivery
      <input class="field-input w-full px-3 py-2" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" bind:value={delivered} placeholder="Full quote" />
    </label>
  </div>
  <output aria-live="polite" class="block space-y-1 rounded-xl bg-[var(--bg-subtle)] p-4 text-sm [overflow-wrap:anywhere]">
    <span class="block font-mono-num">Bag total · {total == null ? "—" : money(total)}</span>
    <strong class="block text-[var(--accent-brass)]">
      {#if delta == null}
        Enter both offers to compare.
      {:else if delta === 0}
        Both offers cost the same.
      {:else}
        {delta > 0 ? "Ready-mix" : "Bagged mix"} saves {money(Math.abs(delta))}.
      {/if}
    </strong>
  </output>
</section>
