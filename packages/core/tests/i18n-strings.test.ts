import { describe, expect, it } from "vitest";
import { getUiStrings, UI_STRINGS, type UiLang } from "../src";

describe("5-language UI & PDF i18n dictionary parity", () => {
  const langs: UiLang[] = ["en", "de", "es", "pl", "fr"];

  it("has non-empty translations and matching placeholders across EN, DE, ES, PL, FR", () => {
    const enKeys = Object.keys(UI_STRINGS.en) as Array<keyof typeof UI_STRINGS.en>;
    for (const lang of langs) {
      const bundle = getUiStrings(lang);
      for (const k of enKeys) {
        expect(bundle[k]).toBeTruthy();
        const enPlaceholders = String(UI_STRINGS.en[k]).match(/\{[a-z]+\}/g) ?? [];
        const langPlaceholders = String(bundle[k]).match(/\{[a-z]+\}/g) ?? [];
        expect(langPlaceholders.sort()).toEqual(enPlaceholders.sort());
      }
    }
  });
});
