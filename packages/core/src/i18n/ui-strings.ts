import type { Locale } from "../types/region";

export type UiLang = "en" | "de" | "es" | "pl" | "fr";

export interface UiStrings {
  lang: UiLang;
  nativeLabel: string;
  navRoomQuote: string;
  navCalculators: string;
  navWorkshop: string;
  navTemplates: string;
  navPro: string;
  navProjects: string;
  languageLabel: string;
  quoteTitle: string;
  shopOrderTitle: string;
  draftUnpriced: string;
  proposalLabel: string;
  issuedLabel: string;
  validLabel: string;
  preparedForLabel: string;
  projectLabel: string;
  descriptionHeader: string;
  qtyHeader: string;
  unitPriceHeader: string;
  amountHeader: string;
  roomPrefix: string;
  laborLineLabel: string;
  subtotalLabel: string;
  totalEstimateLabel: string;
  scopeTermsLabel: string;
  clientSignatureLine: string;
  pickedByLine: string;
  scanQrCaption: string;
  pageOfLabel: string;
  addToBom: string;
  exportPdf: string;
  shareLink: string;
  mathProof: string;
  scenarioTight: string;
  scenarioRecommended: string;
  scenarioSafe: string;
  materialsTitle: string;
  wasteLabel: string;
  estimatedCost: string;
  lengthLabel: string;
  widthLabel: string;
  heightLabel: string;
  exportGlb: string;
  dimensionsTitle: string;
  summaryTitle: string;
  depthLabel: string;
  areaLabel: string;
  embedWidget: string;
  presetsLabel: string;
  patternLabel: string;
  boardTypeLabel: string;
  finishLevelLabel: string;
  resetDefaults: string;
  openFullStudio: string;
  partnerCtaPrefix: string;
  offlineLabel: string;
  savedToBom: string;
}

export const UI_STRINGS: Record<UiLang, UiStrings> = {
  en: {
    lang: "en",
    nativeLabel: "English",
    navRoomQuote: "Room Quote",
    navCalculators: "Calculators",
    navWorkshop: "Workshop",
    navTemplates: "Templates",
    navPro: "Pro",
    navProjects: "My projects",
    languageLabel: "Language (UI & Quote PDF)",
    quoteTitle: "CLIENT PROPOSAL & JOB TICKET",
    shopOrderTitle: "SHOP ORDER & MATERIAL PICKUP TICKET",
    draftUnpriced: "DRAFT - UNPRICED ITEMS",
    proposalLabel: "PROPOSAL #",
    issuedLabel: "Issued",
    validLabel: "Valid {d}d",
    preparedForLabel: "Prepared for",
    projectLabel: "Project",
    descriptionHeader: "Description",
    qtyHeader: "Qty",
    unitPriceHeader: "Unit Price",
    amountHeader: "Amount",
    roomPrefix: "ROOM:",
    laborLineLabel: "Installation & Project Labor",
    subtotalLabel: "Subtotal",
    totalEstimateLabel: "TOTAL ESTIMATE",
    scopeTermsLabel: "Scope & Terms",
    clientSignatureLine: "Client Acceptance Signature: ___________________________    Date: _______________",
    pickedByLine: "Picked / Verified By: _______________________________    Date: _______________",
    scanQrCaption: "Scan to view & approve",
    pageOfLabel: "Page {n} of {total}",
    addToBom: "Add All to Project",
    exportPdf: "PDF",
    shareLink: "Share",
    mathProof: "Engineering Math Proof",
    scenarioTight: "Tight",
    scenarioRecommended: "Recommended",
    scenarioSafe: "Safe Buffer",
    materialsTitle: "Shopping List & Materials",
    wasteLabel: "Waste",
    estimatedCost: "Est. Total",
    lengthLabel: "Length",
    widthLabel: "Width",
    heightLabel: "Height",
    exportGlb: "3D .GLB",
    dimensionsTitle: "Dimensions",
    summaryTitle: "Order Summary",
    depthLabel: "Depth / Thickness",
    areaLabel: "Area",
    embedWidget: "Embed",
    presetsLabel: "Presets",
    patternLabel: "Layout Pattern",
    boardTypeLabel: "Board Type",
    finishLevelLabel: "Finish Level",
    resetDefaults: "Reset",
    openFullStudio: "Open full studio",
    partnerCtaPrefix: "Shop materials at",
    offlineLabel: "Offline",
    savedToBom: "Saved to Project BOM",
  },
  de: {
    lang: "de",
    nativeLabel: "Deutsch",
    navRoomQuote: "Raum-Aufmaß",
    navCalculators: "Rechner",
    navWorkshop: "Zuschnitt",
    navTemplates: "Vorlagen",
    navPro: "Pro",
    navProjects: "Meine Projekte",
    languageLabel: "Sprache (Oberfläche & PDF)",
    quoteTitle: "ANGEBOT & KOSTENVORANSCHLAG",
    shopOrderTitle: "MATERIALLISTE & ABHOLSCHEIN",
    draftUnpriced: "ENTWURF - OHNE PREISE",
    proposalLabel: "ANGEBOT #",
    issuedLabel: "Datum",
    validLabel: "Gültig {d} T.",
    preparedForLabel: "Erstellt für",
    projectLabel: "Projekt",
    descriptionHeader: "Position",
    qtyHeader: "Menge",
    unitPriceHeader: "Einzelpreis",
    amountHeader: "Gesamt",
    roomPrefix: "RAUM:",
    laborLineLabel: "Montage & Arbeitsleistung",
    subtotalLabel: "Zwischensumme",
    totalEstimateLabel: "GESAMTSUMME",
    scopeTermsLabel: "Leistungsumfang & Hinweise",
    clientSignatureLine: "Auftragserteilung / Unterschrift: _____________________    Datum: ______________",
    pickedByLine: "Kommissioniert / Geprüft von: _______________________    Datum: ______________",
    scanQrCaption: "Scannen zum Freigeben",
    pageOfLabel: "Seite {n} von {total}",
    addToBom: "In Projektliste übernehmen",
    exportPdf: "PDF-Export",
    shareLink: "Teilen",
    mathProof: "Rechenweg & Nachweis",
    scenarioTight: "Knapp",
    scenarioRecommended: "Empfohlen",
    scenarioSafe: "Mit Reserve",
    materialsTitle: "Stückliste & Einkaufszettel",
    wasteLabel: "Verschnitt",
    estimatedCost: "Geschätzt",
    lengthLabel: "Länge",
    widthLabel: "Breite",
    heightLabel: "Höhe",
    exportGlb: "3D .GLB",
    dimensionsTitle: "Abmessungen",
    summaryTitle: "Bestellübersicht",
    depthLabel: "Stärke / Dicke",
    areaLabel: "Fläche",
    embedWidget: "Einbetten",
    presetsLabel: "Vorlagen",
    patternLabel: "Verlegemuster",
    boardTypeLabel: "Plattentyp",
    finishLevelLabel: "Qualitätsstufe (Q1–Q4)",
    resetDefaults: "Zurücksetzen",
    openFullStudio: "Studio öffnen",
    partnerCtaPrefix: "Material kaufen bei",
    offlineLabel: "Offline",
    savedToBom: "In Projektliste gespeichert",
  },
  es: {
    lang: "es",
    nativeLabel: "Español",
    navRoomQuote: "Medición Estancia",
    navCalculators: "Calculadoras",
    navWorkshop: "Taller Corte",
    navTemplates: "Plantillas",
    navPro: "Pro",
    navProjects: "Mis proyectos",
    languageLabel: "Idioma (UI y PDF)",
    quoteTitle: "PRESUPUESTO DE OBRA Y MATERIALES",
    shopOrderTitle: "ORDEN DE PEDIDO Y RECOGIDA",
    draftUnpriced: "BORRADOR - SIN PRECIOS",
    proposalLabel: "PRESUPUESTO #",
    issuedLabel: "Fecha",
    validLabel: "Válido {d}d",
    preparedForLabel: "Preparado para",
    projectLabel: "Proyecto",
    descriptionHeader: "Descripción",
    qtyHeader: "Cant.",
    unitPriceHeader: "Precio unit.",
    amountHeader: "Importe",
    roomPrefix: "ESTANCIA:",
    laborLineLabel: "Mano de obra e instalación",
    subtotalLabel: "Subtotal",
    totalEstimateLabel: "TOTAL PRESUPUESTO",
    scopeTermsLabel: "Alcance y Condiciones",
    clientSignatureLine: "Firma de aceptación del cliente: _____________________    Fecha: _____________",
    pickedByLine: "Preparado / Verificado por: _________________________    Fecha: _____________",
    scanQrCaption: "Escanear para aprobar",
    pageOfLabel: "Página {n} de {total}",
    addToBom: "Añadir al Proyecto",
    exportPdf: "PDF",
    shareLink: "Compartir",
    mathProof: "Fórmulas y Comprobación",
    scenarioTight: "Ajustado",
    scenarioRecommended: "Recomendado",
    scenarioSafe: "Margen Seguro",
    materialsTitle: "Lista de Materiales",
    wasteLabel: "Merma",
    estimatedCost: "Coste est.",
    lengthLabel: "Largo",
    widthLabel: "Ancho",
    heightLabel: "Alto",
    exportGlb: "3D .GLB",
    dimensionsTitle: "Dimensiones",
    summaryTitle: "Resumen de Pedido",
    depthLabel: "Espesor",
    areaLabel: "Superficie",
    embedWidget: "Incrustar",
    presetsLabel: "Preajustes",
    patternLabel: "Patrón de colocación",
    boardTypeLabel: "Tipo de placa",
    finishLevelLabel: "Nivel de acabado",
    resetDefaults: "Restablecer",
    openFullStudio: "Abrir estudio",
    partnerCtaPrefix: "Comprar materiales en",
    offlineLabel: "Sin conexión",
    savedToBom: "Guardado en el proyecto",
  },
  pl: {
    lang: "pl",
    nativeLabel: "Polski",
    navRoomQuote: "Kosztorys Pokoju",
    navCalculators: "Kalkulatory",
    navWorkshop: "Rozkrój Płyt",
    navTemplates: "Szablony",
    navPro: "Pro",
    navProjects: "Moje projekty",
    languageLabel: "Język (Interfejs i PDF)",
    quoteTitle: "KOSZTORYS OFERTOWY I SPECYFIKACJA",
    shopOrderTitle: "ZLECENIE MAGAZYNOWE / ODBIÓR",
    draftUnpriced: "SZKIC - BRAK CEN",
    proposalLabel: "OFERTA #",
    issuedLabel: "Data",
    validLabel: "Ważne {d} dni",
    preparedForLabel: "Dla klienta",
    projectLabel: "Projekt",
    descriptionHeader: "Opis pozycji",
    qtyHeader: "Ilość",
    unitPriceHeader: "Cena jedn.",
    amountHeader: "Wartość",
    roomPrefix: "POMIESZCZENIE:",
    laborLineLabel: "Robocizna i montaż",
    subtotalLabel: "Suma częściowa",
    totalEstimateLabel: "RAZEM DO ZAPŁATY",
    scopeTermsLabel: "Zakres prac i warunki",
    clientSignatureLine: "Podpis akceptacji klienta: ________________________    Data: ______________",
    pickedByLine: "Skompletował / Sprawdził: __________________________    Data: ______________",
    scanQrCaption: "Zeskanuj i zatwierdź",
    pageOfLabel: "Strona {n} z {total}",
    addToBom: "Dodaj do Projektu",
    exportPdf: "PDF",
    shareLink: "Udostępnij",
    mathProof: "Obliczenia i Wzory",
    scenarioTight: "Minimum",
    scenarioRecommended: "Zalecany",
    scenarioSafe: "Bezpieczny",
    materialsTitle: "Lista Zakupów i Materiały",
    wasteLabel: "Zapas",
    estimatedCost: "Szacunek",
    lengthLabel: "Długość",
    widthLabel: "Szerokość",
    heightLabel: "Wysokość",
    exportGlb: "3D .GLB",
    dimensionsTitle: "Wymiary",
    summaryTitle: "Podsumowanie Zamówienia",
    depthLabel: "Grubość",
    areaLabel: "Powierzchnia",
    embedWidget: "Osadź widżet",
    presetsLabel: "Szablony",
    patternLabel: "Układ",
    boardTypeLabel: "Typ płyty",
    finishLevelLabel: "Poziom wykończenia",
    resetDefaults: "Resetuj",
    openFullStudio: "Otwórz studio",
    partnerCtaPrefix: "Kup materiały w",
    offlineLabel: "Offline",
    savedToBom: "Zapisano w projekcie",
  },
  fr: {
    lang: "fr",
    nativeLabel: "Français",
    navRoomQuote: "Devis Pièce",
    navCalculators: "Calculateurs",
    navWorkshop: "Atelier",
    navTemplates: "Modèles",
    navPro: "Pro",
    navProjects: "Mes projets",
    languageLabel: "Langue (Interface & PDF)",
    quoteTitle: "DEVIS CLIENT & FICHE CHANTIER",
    shopOrderTitle: "BON DE COMMANDE & ENLÈVEMENT",
    draftUnpriced: "BROUILLON - PRIX MANQUANTS",
    proposalLabel: "DEVIS #",
    issuedLabel: "Émis le",
    validLabel: "Valable {d} j",
    preparedForLabel: "Préparé pour",
    projectLabel: "Projet",
    descriptionHeader: "Désignation",
    qtyHeader: "Qté",
    unitPriceHeader: "Prix unit.",
    amountHeader: "Montant",
    roomPrefix: "PIÈCE :",
    laborLineLabel: "Main-d'œuvre & pose",
    subtotalLabel: "Sous-total",
    totalEstimateLabel: "TOTAL DEVIS",
    scopeTermsLabel: "Prestations & Conditions",
    clientSignatureLine: "Bon pour accord / Signature : ________________________    Date : ______________",
    pickedByLine: "Préparé / Vérifié par : ____________________________    Date : ______________",
    scanQrCaption: "Scanner pour valider",
    pageOfLabel: "Page {n} sur {total}",
    addToBom: "Ajouter au Projet",
    exportPdf: "Exporter PDF",
    shareLink: "Partager",
    mathProof: "Note de Calcul & Détails",
    scenarioTight: "Juste",
    scenarioRecommended: "Recommandé",
    scenarioSafe: "Marge Sécurité",
    materialsTitle: "Liste de Courses & Matériaux",
    wasteLabel: "Perte",
    estimatedCost: "Estimation",
    lengthLabel: "Longueur",
    widthLabel: "Largeur",
    heightLabel: "Hauteur",
    exportGlb: "3D .GLB",
    dimensionsTitle: "Dimensions",
    summaryTitle: "Récapitulatif Commande",
    depthLabel: "Épaisseur",
    areaLabel: "Surface",
    embedWidget: "Intégrer",
    presetsLabel: "Modèles",
    patternLabel: "Calepinage",
    boardTypeLabel: "Type de plaque",
    finishLevelLabel: "Niveau de finition",
    resetDefaults: "Réinitialiser",
    openFullStudio: "Ouvrir le studio",
    partnerCtaPrefix: "Acheter les matériaux chez",
    offlineLabel: "Hors ligne",
    savedToBom: "Ajouté au projet",
  },
};

export function resolveUiLang(localeOrLang?: Locale | UiLang | string | null): UiLang {
  const code = (localeOrLang ?? "en").slice(0, 2).toLowerCase();
  if (code === "de" || code === "es" || code === "pl" || code === "fr") return code;
  return "en";
}

export function getUiStrings(localeOrLang?: Locale | UiLang | string | null): UiStrings {
  return UI_STRINGS[resolveUiLang(localeOrLang)];
}
