export interface RegionMapping {
  marketStandard: "us" | "uk" | "eu";
  unitSystem: "imperial_frac" | "metric";
  locale: "en-US" | "en-GB" | "de" | "es" | "fr" | "pl";
}

const US_COUNTRIES = new Set(["US", "CA", "LR", "MM"]);
const UK_COUNTRIES = new Set(["GB", "IE"]);
const DE_COUNTRIES = new Set(["DE", "AT", "CH"]);
const EU_OTHER_COUNTRIES = new Set([
  "IT",
  "NL",
  "BE",
  "SE",
  "NO",
  "DK",
  "FI",
  "PT",
  "CZ",
  "SK",
  "HU",
  "RO",
  "BG",
  "GR",
  "HR",
  "SI",
  "LT",
  "LV",
  "EE",
  "LU",
]);

// Cloudflare Workers Web Crypto caps PBKDF2 at 100,000 iterations.
export const PBKDF2_ITERATIONS = 100_000;

export function mapCountryToRegion(countryCode?: string): RegionMapping {
  const code = (countryCode ?? "").trim().toUpperCase();
  if (US_COUNTRIES.has(code)) {
    return { marketStandard: "us", unitSystem: "imperial_frac", locale: "en-US" };
  }
  if (UK_COUNTRIES.has(code)) {
    return { marketStandard: "uk", unitSystem: "metric", locale: "en-GB" };
  }
  if (DE_COUNTRIES.has(code)) {
    return { marketStandard: "eu", unitSystem: "metric", locale: "de" };
  }
  if (code === "ES") {
    return { marketStandard: "eu", unitSystem: "metric", locale: "es" };
  }
  if (code === "FR") {
    return { marketStandard: "eu", unitSystem: "metric", locale: "fr" };
  }
  if (code === "PL") {
    return { marketStandard: "eu", unitSystem: "metric", locale: "pl" };
  }
  if (EU_OTHER_COUNTRIES.has(code)) {
    return { marketStandard: "eu", unitSystem: "metric", locale: "en-GB" };
  }
  return { marketStandard: "us", unitSystem: "imperial_frac", locale: "en-US" };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashIpShort(ip: string): Promise<string> {
  return (await sha256Hex(ip)).slice(0, 12);
}

export async function derivePasscodeHash(
  passcode: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(passcode),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode(salt),
      iterations,
    },
    baseKey,
    256,
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(digestA);
  const bytesB = new Uint8Array(digestB);
  const subtleWithTiming = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (x: ArrayBuffer | ArrayBufferView, y: ArrayBuffer | ArrayBufferView) => boolean;
  };
  if (typeof subtleWithTiming.timingSafeEqual === "function") {
    return subtleWithTiming.timingSafeEqual(bytesA, bytesB);
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i]! ^ bytesB[i]!;
  }
  return diff === 0;
}
