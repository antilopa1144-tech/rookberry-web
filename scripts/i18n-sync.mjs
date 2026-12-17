#!/usr/bin/env node
/**
 * Rookberry i18n Glossary Audit & Optional AI Translation Helper
 * Usage:
 *   node scripts/i18n-sync.mjs                  # Verify key & placeholder parity across EN/DE/ES/PL/FR
 *   AI_API_KEY=... node scripts/i18n-sync.mjs --translate de  # Suggest missing construction UI translations
 */
import fs from "node:fs";
import path from "node:path";

const UI_STRINGS_PATH = path.resolve(process.cwd(), "packages/core/src/i18n/ui-strings.ts");
const source = fs.readFileSync(UI_STRINGS_PATH, "utf8");

function extractBlock(lang) {
  const re = new RegExp(`\\b${lang}:\\s*\\{([\\s\\S]*?)\\n\\s*\\},`, "m");
  const match = re.exec(source);
  return match ? match[1] : null;
}

function extractKeys(block) {
  const keys = new Map();
  const re = /^\s*([a-zA-Z0-9_]+):\s*"([^"]*)"/gm;
  let m;
  while ((m = re.exec(block)) !== null) {
    keys.set(m[1], m[2]);
  }
  return keys;
}

const langs = ["en", "de", "es", "pl", "fr"];
const enBlock = extractBlock("en");
if (!enBlock) {
  console.error("Could not locate 'en' dictionary in ui-strings.ts");
  process.exit(1);
}
const enKeys = extractKeys(enBlock);

let hasErrors = false;
for (const lang of langs) {
  const blk = extractBlock(lang);
  if (!blk) {
    console.error(`Missing locale block '${lang}'`);
    hasErrors = true;
    continue;
  }
  const map = extractKeys(blk);
  const missing = [...enKeys.keys()].filter((k) => !map.has(k));
  const placeholderMismatch = [...enKeys.keys()].filter((k) => {
    if (!map.has(k)) return false;
    const pEn = (enKeys.get(k).match(/\{[a-z]+\}/g) || []).sort().join(",");
    const pLoc = (map.get(k).match(/\{[a-z]+\}/g) || []).sort().join(",");
    return pEn !== pLoc;
  });
  console.log(`[i18n-sync] ${lang}: ${map.size}/${enKeys.size} keys, missing=${missing.length}, placeholder_issues=${placeholderMismatch.length}`);
  if (missing.length > 0) {
    console.error(`  Missing in ${lang}:`, missing.join(", "));
    hasErrors = true;
  }
  if (placeholderMismatch.length > 0) {
    console.error(`  Placeholder mismatch in ${lang}:`, placeholderMismatch.join(", "));
    hasErrors = true;
  }
}

const translateIdx = process.argv.indexOf("--translate");
if (translateIdx !== -1) {
  const targetLang = process.argv[translateIdx + 1] || "de";
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    console.log(`[i18n-sync] --translate ${targetLang} skipped (set AI_API_KEY to invoke LLM translation).`);
  } else {
    const endpoint = process.env.AI_GATEWAY_URL || "https://api.openai.com/v1/chat/completions";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        temperature: 0.1,
        messages: [
          {
            role: "system",
            content: `Translate construction UI/PDF strings from English into '${targetLang}' keeping {placeholders} verbatim and using accurate trade terminology (stud=Montant/Ständer, quote=Angebot/Presupuesto/Devis/Kosztorys). Return JSON only.`,
          },
          { role: "user", content: JSON.stringify(Object.fromEntries(enKeys)) },
        ],
      }),
    });
    const data = await res.json();
    console.log(data?.choices?.[0]?.message?.content || JSON.stringify(data));
  }
}

if (hasErrors) process.exit(1);
console.log("[i18n-sync] All 5 locales verified cleanly.");
