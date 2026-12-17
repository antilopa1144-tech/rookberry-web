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
  },
  es: {
    lang: "es",
    nativeLabel: "Español",
    navRoomQuote: "Estudio Sala",
    navCalculators: "Calculadoras",
    navWorkshop: "Taller",
    navTemplates: "Plantillas",
    navPro: "Pro",
    navProjects: "Mis proyectos",
    languageLabel: "Idioma (Interfaz y PDF)",
    quoteTitle: "PRESUPUESTO Y HOJA DE OBRA",
    shopOrderTitle: "ORDEN DE COMPRA Y RECOGIDA",
    draftUnpriced: "BORRADOR - SIN PRECIO",
    proposalLabel: "PRESUPUESTO #",
    issuedLabel: "Fecha",
    validLabel: "Válido {d} d.",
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
    clientSignatureLine: "Firma de aceptación del cliente: ______________________    Fecha: ______________",
    pickedByLine: "Preparado / Verificado por: _________________________    Fecha: ______________",
    scanQrCaption: "Escanear para aprobar",
    pageOfLabel: "Página {n} de {total}",
  },
  pl: {
    lang: "pl",
    nativeLabel: "Polski",
    navRoomQuote: "Kosztorys Pokoju",
    navCalculators: "Kalkulatory",
    navWorkshop: "Stolarnia",
    navTemplates: "Szablony",
    navPro: "Pro",
    navProjects: "Moje projekty",
    languageLabel: "Język (Interfejs i PDF)",
    quoteTitle: "KOSZTORYS I OFERTA DLA KLIENTA",
    shopOrderTitle: "ZAMÓWIENIE MATERIAŁÓW (MAGAZYN)",
    draftUnpriced: "SZKIC - BRAK CEN",
    proposalLabel: "OFERTA #",
    issuedLabel: "Data",
    validLabel: "Ważna {d} dni",
    preparedForLabel: "Przygotowano dla",
    projectLabel: "Projekt",
    descriptionHeader: "Opis pozycji",
    qtyHeader: "Ilość",
    unitPriceHeader: "Cena jedn.",
    amountHeader: "Wartość",
    roomPrefix: "POMIESZCZENIE:",
    laborLineLabel: "Robocizna i montaż",
    subtotalLabel: "Suma częściowa",
    totalEstimateLabel: "RAZEM DO ZAPŁATY",
    scopeTermsLabel: "Zakres i warunki",
    clientSignatureLine: "Podpis akceptacji klienta: __________________________    Data: _______________",
    pickedByLine: "Skompletował / Sprawdził: ___________________________    Data: _______________",
    scanQrCaption: "Zeskanuj i zatwierdź",
    pageOfLabel: "Strona {n} z {total}",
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
