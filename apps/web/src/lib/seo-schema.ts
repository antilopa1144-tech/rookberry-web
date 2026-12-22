import { SITE_CONFIG } from "@kerfkit/core";

const SEGMENT_LABELS: Record<string, { label: string; path: string }> = {
  calculators: { label: "Calculators", path: "/#tools" },
  tools: { label: "Tools", path: "/#tools" },
  planners: { label: "Planners", path: "/#tools" },
  guides: { label: "Guides", path: "/guides" },
  templates: { label: "Templates", path: "/templates" },
  answers: { label: "Exact Answers", path: "/answers" },
  de: { label: "Deutsch (DE)", path: "/de" },
  fr: { label: "Français (FR)", path: "/fr" },
  es: { label: "Español (ES)", path: "/es" },
  pl: { label: "Polski (PL)", path: "/pl" },
};

export function buildBreadcrumbSchema(
  canonicalPath: string,
  pageTitle: string,
  baseUrl = SITE_CONFIG.url,
): Record<string, unknown> {
  const cleanTitle = pageTitle.split(" — ")[0]!.split(" | ")[0]!.trim() || SITE_CONFIG.name;
  const parts = canonicalPath.split("/").filter(Boolean);
  const items: Array<{ "@type": "ListItem"; position: number; name: string; item: string }> = [
    {
      "@type": "ListItem",
      position: 1,
      name: SITE_CONFIG.name,
      item: `${baseUrl}/`,
    },
  ];

  if (parts.length >= 2) {
    const firstSeg = parts[0]!;
    const mapped = SEGMENT_LABELS[firstSeg];
    if (mapped) {
      items.push({
        "@type": "ListItem",
        position: 2,
        name: mapped.label,
        item: new URL(mapped.path, baseUrl).toString(),
      });
    }
  }

  items.push({
    "@type": "ListItem",
    position: items.length + 1,
    name: cleanTitle,
    item: new URL(canonicalPath, baseUrl).toString(),
  });

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items,
  };
}

export function buildFaqSchema(faqs: Array<{ q: string; a: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

// Keep every translation and its English canonical in the same reciprocal group.
const calculatorGroups: Array<Record<string, string> & { en: string }> = [
  {
    en: "/calculators/concrete-calculator",
    de: "/de/betonrechner",
    fr: "/fr/calculateur-beton",
    es: "/es/calculadora-hormigon",
    pl: "/pl/kalkulator-betonu",
  },
  {
    en: "/calculators/tile-calculator",
    de: "/de/fliesenrechner",
    fr: "/fr/calculateur-carrelage",
    es: "/es/calculadora-azulejos",
    pl: "/pl/kalkulator-plytek",
  },
  {
    en: "/calculators/deck-calculator",
    de: "/de/terrassenrechner",
    fr: "/fr/calculateur-terrasse",
    es: "/es/calculadora-tarima",
    pl: "/pl/kalkulator-tarasu",
  },
  {
    en: "/calculators/drywall-calculator",
    de: "/de/trockenbaurechner",
    fr: "/fr/calculateur-placo",
    es: "/es/calculadora-pladur",
    pl: "/pl/kalkulator-gk",
  },
];

export function calculatorAlternates(path: string) {
  const group = calculatorGroups.find(routes => Object.values(routes).includes(path));
  if (!group) return [];
  return Object.entries({ ...group, "x-default": group.en }).map(([lang, path]) => ({ lang, path }));
}
