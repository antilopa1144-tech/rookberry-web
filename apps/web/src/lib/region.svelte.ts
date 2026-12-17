import {
  detectDefaultRegionFromEnv,
  REGION_PRESETS,
  resolveUiLang,
  type MarketStandard,
  type RegionConfig,
  type UiLang,
  type UnitSystem,
} from "@kerfkit/core";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY_MARKET = "rookberry_market_v1";
const STORAGE_KEY_UNITS = "rookberry_units_v1";
const STORAGE_KEY_THEME = "rookberry_theme_v1";
const STORAGE_KEY_LANG = "rookberry_lang_v1";

function readPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Storage is optional in embeds. */ }
}

class RegionStore {
  marketStandard = $state<MarketStandard>("us");
  unitSystem = $state<UnitSystem>("imperial_frac");
  uiLang = $state<UiLang>("en");
  theme = $state<ThemeMode>("dark");
  bomCount = $state<number>(0);
  initialized = $state<boolean>(false);
  private explicitLock = false;
  private edgeSyncSeq = 0;

  get config(): RegionConfig {
    return REGION_PRESETS[this.marketStandard];
  }

  initFromEnvironment(overrideMarket?: MarketStandard | null) {
    if (typeof window === "undefined") return;

    // ThemeInit has already resolved the embed URL, saved choice and default.
    this.setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light", false);

    // Language axis (independent of marketStandard & unitSystem): ?lang= -> native route <html lang="de|es|pl|fr"> -> saved -> navigator
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get("lang");
    const savedLang = readPreference(STORAGE_KEY_LANG);
    const docLang = (document.documentElement.lang || "").toLowerCase().slice(0, 2);
    if (urlLang) {
      this.setUiLang(resolveUiLang(urlLang), true);
    } else if (docLang === "de" || docLang === "es" || docLang === "pl" || docLang === "fr") {
      this.setUiLang(resolveUiLang(docLang), false);
    } else if (savedLang) {
      this.setUiLang(resolveUiLang(savedLang), false);
    } else {
      this.setUiLang(resolveUiLang(navigator.language), false);
    }

    // Priority 1: Explicit argument or URL ?region= parameter (never overwritten by edge geolocation)
    const urlRegion = params.get("region") as MarketStandard | null;
    const urlShare = params.get("s");
    const explicitMarket =
      (overrideMarket && REGION_PRESETS[overrideMarket] ? overrideMarket : null) ??
      (urlRegion && REGION_PRESETS[urlRegion] ? urlRegion : null);

    if (explicitMarket) {
      this.explicitLock = true;
      this.edgeSyncSeq += 1;
      this.applyRegionPreset(explicitMarket, false);
      this.initialized = true;
      return;
    }

    // If a share state (?s=...) is present, lock out late geolocation overrides so the studio can hydrate it.
    if (urlShare) {
      this.explicitLock = true;
      this.edgeSyncSeq += 1;
    }

    // Priority 2: User's saved localStorage preference
    const savedMarket = readPreference(STORAGE_KEY_MARKET) as MarketStandard | null;
    const savedUnits = readPreference(STORAGE_KEY_UNITS) as UnitSystem | null;

    if (savedMarket && REGION_PRESETS[savedMarket]) {
      this.explicitLock = true;
      this.edgeSyncSeq += 1;
      this.marketStandard = savedMarket;
      this.unitSystem =
        savedUnits === "imperial_frac" || savedUnits === "imperial_dec" || savedUnits === "metric"
          ? savedUnits
          : REGION_PRESETS[savedMarket].unitSystem;
    } else {
      // Priority 3: Browser timezone/locale fallback + async edge geolocation (only if unlocked)
      const detected = detectDefaultRegionFromEnv(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        navigator.languages,
      );
      this.marketStandard = detected;
      this.unitSystem = REGION_PRESETS[detected].unitSystem;
      if (!this.explicitLock) {
        const seq = ++this.edgeSyncSeq;
        void this.syncRegionFromEdge(seq);
      }
    }

    this.initialized = true;
  }

  private async syncRegionFromEdge(seq: number) {
    if (typeof window === "undefined") return;
    try {
      const res = await fetch("/api/region", { headers: { Accept: "application/json" } });
      if (!res.ok) return;
      const data = (await res.json()) as {
        detected?: boolean;
        marketStandard?: MarketStandard;
      };
      const params = new URLSearchParams(window.location.search);
      if (
        this.explicitLock ||
        seq !== this.edgeSyncSeq ||
        params.get("region") ||
        params.get("s") ||
        readPreference(STORAGE_KEY_MARKET)
      ) {
        return;
      }
      if (data.detected === true && data.marketStandard && REGION_PRESETS[data.marketStandard]) {
        this.marketStandard = data.marketStandard;
        this.unitSystem = REGION_PRESETS[data.marketStandard].unitSystem;
      }
    } catch {
      // Static preview or offline mode: keep client timezone/locale fallback.
    }
  }

  applyRegionPreset(market: MarketStandard, persist = true) {
    this.explicitLock = true;
    this.edgeSyncSeq += 1;
    this.marketStandard = market;
    this.unitSystem = REGION_PRESETS[market].unitSystem;
    if (persist && typeof window !== "undefined") {
      savePreference(STORAGE_KEY_MARKET, market);
      savePreference(STORAGE_KEY_UNITS, this.unitSystem);
    }
  }

  setUnitSystem(unitSystem: UnitSystem, persist = true) {
    this.explicitLock = true;
    this.edgeSyncSeq += 1;
    this.unitSystem = unitSystem;
    if (persist && typeof window !== "undefined") {
      savePreference(STORAGE_KEY_MARKET, this.marketStandard);
      savePreference(STORAGE_KEY_UNITS, unitSystem);
    }
  }

  setTheme(theme: ThemeMode, persist = true) {
    this.theme = theme;
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
    if (persist && typeof window !== "undefined") {
      savePreference(STORAGE_KEY_THEME, theme);
    }
  }

  toggleTheme() {
    this.setTheme(this.theme === "dark" ? "light" : "dark");
  }

  setBomCount(count: number) {
    this.bomCount = Math.max(0, count);
  }

  setUiLang(lang: UiLang, persist = true) {
    this.uiLang = resolveUiLang(lang);
    if (persist && typeof window !== "undefined") {
      savePreference(STORAGE_KEY_LANG, this.uiLang);
    }
  }
}

export const regionStore = new RegionStore();
