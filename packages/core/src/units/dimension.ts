import type { MarketStandard, UnitSystem } from "../types/region";

export const MM_PER_INCH = 25.4;
export const MM_PER_FOOT = 304.8;
export const MM_PER_METER = 1000;
export const SQFT_PER_M2 = 1 / 0.3048 ** 2;
export const LINEAR_FT_PER_M = 3.280839895;
export const GAL_US_IN_LITERS = 3.785411784;
export const QT_US_IN_LITERS = 0.946352946;
export const LB_PER_KG = 2.2046226218;
export const CUBIC_FT_PER_M3 = 1 / 0.3048 ** 3;
export const CUBIC_YD_PER_M3 = 1 / 0.9144 ** 3;
export const TONS_US_PER_METRIC_TON = 1.1023113109;

export type BareDimensionUnit = "mm" | "m" | "in" | "ft";

export interface ParseDimensionOptions {
  unitSystem: UnitSystem;
  defaultBareUnit?: BareDimensionUnit;
  allowZero?: boolean;
  minMm?: number;
  maxMm?: number;
}

export interface ParsedDimension {
  mm: number;
  normalized: string;
}

type ExprToken =
  | { kind: "value"; value: number; isLength: boolean }
  | { kind: "op"; op: "+" | "-" | "*" | "/" }
  | { kind: "paren"; paren: "(" | ")" };

function unitToMmFactor(unit: BareDimensionUnit): number {
  switch (unit) {
    case "mm":
      return 1;
    case "m":
      return MM_PER_METER;
    case "in":
      return MM_PER_INCH;
    case "ft":
      return MM_PER_FOOT;
  }
}

function defaultBareForSystem(unitSystem: UnitSystem): BareDimensionUnit {
  return unitSystem === "metric" ? "mm" : "in";
}

function normalizeNumericSeparators(text: string): string {
  // Collapse space-grouped European thousands when clearly followed by a decimal comma (e.g. "1 250,5 mm")
  // or when using NBSP / narrow NBSP thousands grouping ("1\u00A0250 mm").
  let out = text
    .replace(/(\d{1,3})[\u00A0\u202F](\d{3})(?=(?:[\u00A0\u202F]\d{3})*(?:[.,]\d+)?(?:\s|$|[a-zA-Z"']))/g, "$1$2")
    .replace(/(\d{1,3}) (\d{3})(?=,\d)/g, "$1$2");

  // Process each numeric token containing commas (with optional trailing unit for disambiguation).
  out = out.replace(
    /(\d[\d.,]*,[\d.,]*)(\s*(?:mm|cm|m|in|inch|inches|ft|foot|feet|"|'))?/gi,
    (full, numToken: string, unitPart: string | undefined) => {
      const unit = (unitPart ?? "").trim().toLowerCase();
      const hasDot = numToken.includes(".");
      const commaCount = (numToken.match(/,/g) ?? []).length;

      // Case A: Both dot and comma present
      if (hasDot) {
        const lastComma = numToken.lastIndexOf(",");
        const lastDot = numToken.lastIndexOf(".");
        if (lastDot > lastComma) {
          // US/UK style: 1,250.5 -> 1250.5
          return `${numToken.replace(/,/g, "")}${unitPart ?? ""}`;
        }
        // European style: 1.250,5 -> 1250.5
        return `${numToken.replace(/\./g, "").replace(",", ".")}${unitPart ?? ""}`;
      }

      // Case B: Multiple commas, no dot (e.g. 1,200,000)
      if (commaCount > 1) {
        if (/^\d{1,3}(?:,\d{3})+$/.test(numToken)) {
          return `${numToken.replace(/,/g, "")}${unitPart ?? ""}`;
        }
        return full;
      }

      // Case C: Exactly one comma, no dot
      const [whole = "", frac = ""] = numToken.split(",");
      if (!whole || !frac) return full;

      // 1 or 2 decimal digits (3,5 / 12,5 / 1,20 / 1250,5) or leading zero (0,125) or 4+ decimal digits -> decimal
      if (frac.length === 1 || frac.length === 2 || frac.length >= 4 || whole === "0") {
        return `${whole}.${frac}${unitPart ?? ""}`;
      }

      // Exactly 3 digits after comma with non-zero whole part (e.g. 1,250 mm vs 1,250 m vs bare 1,234)
      if (unit === "m" || unit === "ft" || unit === "foot" || unit === "feet" || unit === "'") {
        // 1,250 m is 1.250 m (1250 mm), not 1,250 meters
        return `${whole}.${frac}${unitPart ?? ""}`;
      }
      if (
        (unit === "mm" || unit === "cm" || unit === "in" || unit === "inch" || unit === "inches" || unit === '"') &&
        whole.length <= 3
      ) {
        // 1,250 mm or 2,400 mm -> thousands grouping
        return `${whole}${frac}${unitPart ?? ""}`;
      }

      // Ambiguous bare 3-digit comma (e.g. "1,234" without unit): keep comma so parser rejects explicitly
      return full;
    },
  );

  return out;
}

function normalizeInputText(raw: string): string {
  const pre = raw
    .trim()
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00BC/g, " 1/4")
    .replace(/\u00BD/g, " 1/2")
    .replace(/\u00BE/g, " 3/4")
    .replace(/\u215B/g, " 1/8")
    .replace(/\u215C/g, " 3/8")
    .replace(/\u215D/g, " 5/8")
    .replace(/\u215E/g, " 7/8");

  return normalizeNumericSeparators(pre)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse a single dimension atom (without top-level +/- arithmetic operators).
 * Supports:
 * - Feet + inches + fraction: `12' 4 3/8"`, `12'4-3/8"`, `12ft 4 3/8in`, `12' 6"`, `12'`
 * - Inches + fraction: `148 3/8"`, `48-1/2"`, `3/4"`, `96in`, `48 1/2`
 * - Metric: `3.75m`, `375cm`, `3750mm`
 * - Bare numbers using `defaultBareUnit`
 */
function parseDimensionAtom(
  text: string,
  defaultBareUnit: BareDimensionUnit,
): { value: number; isLength: boolean } | null {
  const s = text.trim();
  if (!s) return null;

  // 1. Metric explicit units: mm, cm, m
  const metricMatch = s.match(/^(\d+(?:\.\d+)?)\s*(mm|cm|m)$/i);
  if (metricMatch) {
    const num = Number(metricMatch[1]);
    const unit = metricMatch[2]!.toLowerCase();
    if (!Number.isFinite(num)) return null;
    if (unit === "mm") return { value: num, isLength: true };
    if (unit === "cm") return { value: num * 10, isLength: true };
    return { value: num * MM_PER_METER, isLength: true };
  }

  // 2. Feet + optional inches (integer/decimal + optional fraction, or pure fraction)
  // Examples: 12' 4 3/8", 12'4-3/8", 12ft 4.5in, 12' 3/4", 12', 12.5ft
  const feetInchesMatch = s.match(
    /^(\d+(?:\.\d+)?)\s*(?:'|ft|foot|feet)\s*(?:(\d+(?:\.\d+)?)(?:(?:\s+|-)(\d+)\s*\/\s*(\d+))?\s*(?:"|in|inch|inches)?|(\d+)\s*\/\s*(\d+)\s*(?:"|in|inch|inches)?)?$/i,
  );
  if (feetInchesMatch) {
    const feet = Number(feetInchesMatch[1]);
    let inches = 0;
    if (feetInchesMatch[2] !== undefined) {
      inches = Number(feetInchesMatch[2]);
      if (feetInchesMatch[3] !== undefined && feetInchesMatch[4] !== undefined) {
        const num = Number(feetInchesMatch[3]);
        const den = Number(feetInchesMatch[4]);
        if (den === 0) return null;
        inches += num / den;
      }
    } else if (feetInchesMatch[5] !== undefined && feetInchesMatch[6] !== undefined) {
      const num = Number(feetInchesMatch[5]);
      const den = Number(feetInchesMatch[6]);
      if (den === 0) return null;
      inches = num / den;
    }
    const mm = feet * MM_PER_FOOT + inches * MM_PER_INCH;
    return Number.isFinite(mm) ? { value: mm, isLength: true } : null;
  }

  // 3. Inches with mixed fraction: `148 3/8"`, `48-1/2"`, `48 1/2`
  const mixedInchMatch = s.match(
    /^(\d+)\s*(?:\s+|-)\s*(\d+)\s*\/\s*(\d+)\s*(?:"|in|inch|inches)?$/i,
  );
  if (mixedInchMatch) {
    const whole = Number(mixedInchMatch[1]);
    const num = Number(mixedInchMatch[2]);
    const den = Number(mixedInchMatch[3]);
    if (den === 0) return null;
    const mm = (whole + num / den) * MM_PER_INCH;
    return Number.isFinite(mm) ? { value: mm, isLength: true } : null;
  }

  // 4. Standalone fraction: `3/8"`, `3/8in`, `3/8`
  const fracMatch = s.match(/^(\d+)\s*\/\s*(\d+)\s*("|in|inch|inches)?$/i);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den === 0) return null;
    const explicitUnit = fracMatch[3];
    if (explicitUnit) {
      return { value: (num / den) * MM_PER_INCH, isLength: true };
    }
    return { value: (num / den) * unitToMmFactor(defaultBareUnit), isLength: false };
  }

  // 5. Explicit inches number: `48.5"`, `48in`
  const inchMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/i);
  if (inchMatch) {
    const val = Number(inchMatch[1]);
    return Number.isFinite(val) ? { value: val * MM_PER_INCH, isLength: true } : null;
  }

  // 6. Bare number
  const bareMatch = s.match(/^(\d+(?:\.\d+)?)$/);
  if (bareMatch) {
    const val = Number(bareMatch[1]);
    return Number.isFinite(val) ? { value: val, isLength: false } : null;
  }

  return null;
}

function tokenizeExpression(
  input: string,
  defaultBareUnit: BareDimensionUnit,
): ExprToken[] | null {
  // Check for standalone atom first (handles `48-1/2"` and `12' 4 3/8"` cleanly without splitting inside fraction/mixed)
  const standalone = parseDimensionAtom(input, defaultBareUnit);
  if (standalone) {
    return [{
      kind: "value",
      value: standalone.isLength ? standalone.value : standalone.value * unitToMmFactor(defaultBareUnit),
      isLength: true,
    }];
  }

  const tokens: ExprToken[] = [];
  let i = 0;

  while (i < input.length) {
    if (input[i] === " ") {
      i += 1;
      continue;
    }

    const ch = input[i]!;
    if (ch === "(" || ch === ")") {
      tokens.push({ kind: "paren", paren: ch });
      i += 1;
      continue;
    }

    if (ch === "+" || ch === "*" || (ch === "/" && tokens.at(-1)?.kind === "value") || (ch === "-" && tokens.length > 0 && tokens.at(-1)?.kind !== "op")) {
      // Wait: if previous token is paren ")" or value, `-`, `+`, `*`, `/` is a binary operator
      if (ch === "-" && input[i - 1] !== " " && input[i + 1] !== " ") {
        // Might be part of mixed fraction? Atoms are scanned in full below, so here we only hit `-` after closing atom or paren.
      }
      tokens.push({ kind: "op", op: ch as "+" | "-" | "*" | "/" });
      i += 1;
      continue;
    }

    // Scan an atom chunk up to `(`, `)`, `+`, `*`, or spaced ` - ` / ` / `
    let j = i;
    while (j < input.length) {
      const c = input[j]!;
      if (c === "(" || c === ")" || c === "+" || c === "*") break;
      if (c === "-" && (input[j - 1] === " " || input[j + 1] === " ")) break;
      if (c === "/" && (input[j - 1] === " " || input[j + 1] === " ")) break;
      // Also break on `/` if preceding text already has a unit (`'`, `ft`, `mm`, `m`, `"`, `in`)
      if (c === "/") {
        const prefix = input.slice(i, j);
        if (/['"a-zA-Z]/.test(prefix)) break;
      }
      j += 1;
    }

    const chunk = input.slice(i, j).trim();
    if (!chunk) return null;
    const atom = parseDimensionAtom(chunk, defaultBareUnit);
    if (!atom) return null;

    tokens.push({ kind: "value", value: atom.value, isLength: atom.isLength });
    i = j;
  }

  return tokens.length > 0 ? tokens : null;
}

function evaluateTokens(
  tokens: ExprToken[],
  defaultBareUnit: BareDimensionUnit,
): number | null {
  let pos = 0;
  const bareFactor = unitToMmFactor(defaultBareUnit);

  interface EvalVal {
    val: number;
    isLength: boolean;
  }

  function resolveLength(v: EvalVal): number {
    return v.isLength ? v.val : v.val * bareFactor;
  }

  function parsePrimary(): EvalVal | null {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.kind === "value") {
      pos += 1;
      return { val: tok.value, isLength: tok.isLength };
    }
    if (tok.kind === "paren" && tok.paren === "(") {
      pos += 1;
      const inner = parseExpr();
      if (!inner) return null;
      const close = tokens[pos];
      if (!close || close.kind !== "paren" || close.paren !== ")") return null;
      pos += 1;
      return inner;
    }
    return null;
  }

  function parseMulDiv(): EvalVal | null {
    let left = parsePrimary();
    if (!left) return null;

    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (!tok || tok.kind !== "op" || (tok.op !== "*" && tok.op !== "/")) break;
      pos += 1;
      const right = parsePrimary();
      if (!right) return null;

      if (tok.op === "*") {
        if (left.isLength && right.isLength) return null; // length * length is area, invalid dimension
        if (left.isLength) {
          left = { val: left.val * right.val, isLength: true };
        } else if (right.isLength) {
          left = { val: left.val * right.val, isLength: true };
        } else {
          left = { val: left.val * right.val, isLength: false };
        }
      } else {
        if (right.val === 0 || right.isLength) return null;
        left = { val: left.val / right.val, isLength: left.isLength };
      }
    }
    return left;
  }

  function parseExpr(): EvalVal | null {
    let left = parseMulDiv();
    if (!left) return null;

    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (!tok || tok.kind !== "op" || (tok.op !== "+" && tok.op !== "-")) break;
      pos += 1;
      const right = parseMulDiv();
      if (!right) return null;

      const lMm = resolveLength(left);
      const rMm = resolveLength(right);
      left = {
        val: tok.op === "+" ? lMm + rMm : lMm - rMm,
        isLength: true,
      };
    }
    return left;
  }

  const result = parseExpr();
  if (!result || pos !== tokens.length) return null;
  return resolveLength(result);
}

export function parseDimensionToMm(
  raw: string,
  options: ParseDimensionOptions,
): ParsedDimension | null {
  const cleaned = normalizeInputText(raw);
  if (!cleaned) return null;

  const bareUnit = options.defaultBareUnit ?? defaultBareForSystem(options.unitSystem);
  const tokens = tokenizeExpression(cleaned, bareUnit);
  if (!tokens) return null;

  const mm = evaluateTokens(tokens, bareUnit);
  if (mm === null || !Number.isFinite(mm)) return null;
  if (options.allowZero ? mm < 0 : mm <= 0) return null;
  if (options.minMm !== undefined && mm < options.minMm) return null;
  if (options.maxMm !== undefined && mm > options.maxMm) return null;

  return {
    mm: Math.round(mm * 1000) / 1000,
    normalized: formatMm(mm, options.unitSystem),
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export interface FormatMmOptions {
  precision?: 8 | 16;
  style?: "feet-inches" | "inches-only" | "auto";
  metricUnit?: "mm" | "m" | "auto";
}

export function formatMm(
  mm: number,
  unitSystem: UnitSystem,
  options: FormatMmOptions = {},
): string {
  if (!Number.isFinite(mm)) return "0";

  if (unitSystem === "metric") {
    const mode = options.metricUnit ?? "auto";
    if (mode === "mm" || (mode === "auto" && Math.abs(mm) < 1000)) {
      return `${Math.round(mm).toLocaleString("en-US")} mm`;
    }
    const meters = mm / MM_PER_METER;
    return `${Number(meters.toFixed(2)).toString()} m`;
  }

  if (unitSystem === "imperial_dec") {
    const totalInches = mm / MM_PER_INCH;
    const style = options.style ?? "auto";
    if (style === "inches-only" || (style === "auto" && Math.abs(totalInches) < 24)) {
      return `${Number(totalInches.toFixed(2)).toString()}"`;
    }
    const feet = mm / MM_PER_FOOT;
    return `${Number(feet.toFixed(2)).toString()} ft`;
  }

  // imperial_frac
  const precision = options.precision ?? 16;
  const style = options.style ?? "auto";
  const sign = mm < 0 ? "-" : "";
  const totalInches = Math.abs(mm) / MM_PER_INCH;
  const totalTicks = Math.round(totalInches * precision);

  if (style === "inches-only" || (style === "auto" && totalTicks < 12 * precision)) {
    const wholeIn = Math.floor(totalTicks / precision);
    const remTicks = totalTicks % precision;
    if (remTicks === 0) return `${sign}${wholeIn}"`;
    const div = gcd(remTicks, precision);
    const frac = `${remTicks / div}/${precision / div}`;
    return wholeIn > 0 ? `${sign}${wholeIn} ${frac}"` : `${sign}${frac}"`;
  }

  const ticksPerFoot = 12 * precision;
  const feet = Math.floor(totalTicks / ticksPerFoot);
  const remAfterFeet = totalTicks % ticksPerFoot;
  const inches = Math.floor(remAfterFeet / precision);
  const remTicks = remAfterFeet % precision;

  if (inches === 0 && remTicks === 0) {
    return `${sign}${feet}'`;
  }

  if (remTicks === 0) {
    return `${sign}${feet}' ${inches}"`;
  }

  const div = gcd(remTicks, precision);
  const frac = `${remTicks / div}/${precision / div}`;
  if (inches === 0) {
    return `${sign}${feet}' ${frac}"`;
  }
  return `${sign}${feet}' ${inches} ${frac}"`;
}

export function formatArea(m2: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(m2)) return "0";
  if (unitSystem === "metric") {
    return `${m2.toFixed(2)} m²`;
  }
  const sqFt = m2 * SQFT_PER_M2;
  return `${sqFt.toFixed(1)} sq ft`;
}

export function formatLinear(meters: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(meters)) return "0";
  if (unitSystem === "metric") {
    return `${meters.toFixed(2)} m`;
  }
  const lf = meters * LINEAR_FT_PER_M;
  return `${lf.toFixed(1)} lf`;
}

export function formatLiquid(liters: number, marketStandard: MarketStandard): string {
  if (!Number.isFinite(liters)) return "0";
  if (marketStandard === "us") {
    const gal = liters / GAL_US_IN_LITERS;
    if (gal < 0.5) {
      const qt = liters / QT_US_IN_LITERS;
      return `${qt.toFixed(1)} qt`;
    }
    return `${gal.toFixed(2)} gal`;
  }
  return `${liters.toFixed(1)} L`;
}

export function formatMass(kg: number, marketStandard: MarketStandard): string {
  if (!Number.isFinite(kg)) return "0";
  if (marketStandard === "us") {
    return `${Math.round(kg * LB_PER_KG)} lb`;
  }
  return `${Number(kg.toFixed(1)).toString()} kg`;
}

export function formatVolume(m3: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(m3)) return "0";
  if (unitSystem === "metric") {
    return `${m3.toFixed(2)} m³`;
  }
  const yd3 = m3 * CUBIC_YD_PER_M3;
  if (yd3 < 0.5) {
    const cuFt = m3 * CUBIC_FT_PER_M3;
    return `${cuFt.toFixed(1)} cu ft`;
  }
  return `${yd3.toFixed(2)} yd³`;
}

export function formatWeight(kg: number, marketStandard: MarketStandard): string {
  if (!Number.isFinite(kg)) return "0";
  if (marketStandard === "us") {
    const lb = kg * LB_PER_KG;
    if (lb >= 2000) {
      return `${(lb / 2000).toFixed(2)} tons`;
    }
    return `${Math.round(lb).toLocaleString("en-US")} lb`;
  }
  if (kg >= 1000) {
    return `${(kg / 1000).toFixed(2)} t`;
  }
  return `${Math.round(kg).toLocaleString("en-US")} kg`;
}
