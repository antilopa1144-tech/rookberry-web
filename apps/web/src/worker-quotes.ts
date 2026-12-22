export interface HostedQuoteLine {
  room?: string;
  name: string;
  quantity: number;
  unitLabel: string;
  clientUnitPrice: number;
  clientLineTotal: number;
}

export interface HostedChangeOrder {
  id: string;
  title: string;
  amount: number;
  createdAt: string;
  status: "pending" | "approved";
  approvedAt?: string;
  signerName?: string;
}

export interface HostedQuoteComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface HostedQuotePhoto {
  caption: string;
  dataUrl: string;
}

export interface HostedQuoteRecord {
  id: string;
  editToken?: string;
  quoteNumber: string;
  projectName: string;
  companyName: string;
  companyLicense?: string;
  companyPhone?: string;
  companyEmail?: string;
  clientName: string;
  currencyCode: string;
  currencySymbol: string;
  taxLabel: string;
  taxPercent: number;
  validDays: number;
  notes: string;
  locale: string;
  lines: HostedQuoteLine[];
  laborTotal: number;
  preTaxSubtotal: number;
  taxAmount: number;
  grandTotal: number;
  depositPercent?: number;
  paymentLinkUrl?: string;
  paymentInstructions?: string;
  notifyWebhookUrl?: string;
  viewCount?: number;
  firstViewedAt?: string;
  lastViewedAt?: string;
  changeOrders?: HostedChangeOrder[];
  clientComments?: HostedQuoteComment[];
  photos?: HostedQuotePhoto[];
  createdAt: string;
  status: "pending" | "approved";
  approval?: {
    signerName: string;
    approvedAt: string;
    signatureDataUrl?: string;
  };
}

const SHORT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function randomCode(len: number): string {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += SHORT_ALPHABET[buf[i]! % SHORT_ALPHABET.length]!;
  }
  return out;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  const c = Number(match[3]);
  const d = Number(match[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return true;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / internal cloud
  if (a === 169 && b === 254) return true; // Link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  if (!host.startsWith("[") || !host.endsWith("]")) return false;
  const bare = host.slice(1, -1).toLowerCase();
  if (
    bare === "::" ||
    bare === "::1" ||
    bare.startsWith("::ffff:") || // IPv4-mapped IPv6
    bare.startsWith("64:ff9b::") || // NAT64
    bare.startsWith("2001:db8:") || // Documentation
    bare.startsWith("fc") ||
    bare.startsWith("fd") || // ULA fc00::/7
    bare.startsWith("fe8") ||
    bare.startsWith("fe9") ||
    bare.startsWith("fea") ||
    bare.startsWith("feb") || // Link-local fe80::/10
    bare.startsWith("ff") // Multicast
  ) {
    return true;
  }
  return false;
}

export function isSafePublicHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase().replace(/\.+$/, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      isPrivateOrReservedIpv4(host) ||
      isPrivateOrReservedIpv6(host)
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

export async function dispatchWebhookAlert(
  webhookUrl: string | undefined,
  payload: {
    event: string;
    quoteId: string;
    quoteNumber: string;
    projectName: string;
    clientName: string;
    message: string;
    quoteUrl?: string;
  },
): Promise<{ delivered: boolean; status?: number }> {
  const safeUrl = isSafePublicHttpsUrl(webhookUrl);
  if (!safeUrl) return { delivered: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const body = JSON.stringify({
      text: payload.message,
      content: payload.message,
      source: "rookberry",
      ...payload,
      timestamp: new Date().toISOString(),
    });
    const res = await fetch(safeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      redirect: "manual",
      signal: controller.signal,
    });
    if (res.status >= 300 && res.status < 400) {
      return { delivered: false, status: res.status };
    }
    return { delivered: res.ok, status: res.status };
  } catch {
    return { delivered: false };
  } finally {
    clearTimeout(timer);
  }
}

export interface KvStoreLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export async function recordKvTelemetry(
  kv: KvStoreLike | undefined,
  event: string,
): Promise<void> {
  if (!kv) return;
  try {
    const day = new Date().toISOString().slice(0, 10);
    const key = `telemetry:${day}:${event}`;
    const prev = Number((await kv.get(key)) ?? "0") || 0;
    await kv.put(key, String(prev + 1), { expirationTtl: 60 * 60 * 24 * 60 });
  } catch {
    // Non-fatal telemetry failure
  }
}

interface QuotePageLabels {
  proposalBadge: string;
  preparedFor: string;
  projectLabel: string;
  validDays: string;
  descHeader: string;
  qtyHeader: string;
  unitPriceHeader: string;
  amountHeader: string;
  laborLine: string;
  subtotal: string;
  totalEstimate: string;
  approvedAddOns: string;
  adjustedTotal: string;
  depositDue: string;
  balanceDue: string;
  payDepositBtn: string;
  paymentTitle: string;
  changeOrdersHeading: string;
  approveCoBtn: string;
  coApproved: string;
  commentsHeading: string;
  commentNamePlaceholder: string;
  commentTextPlaceholder: string;
  postCommentBtn: string;
  scopeHeading: string;
  signHeading: string;
  signHint: string;
  yourName: string;
  clearSig: string;
  approveBtn: string;
  approvedTitle: string;
  printBtn: string;
}

const QUOTE_LABELS: Record<string, QuotePageLabels> = {
  en: {
    proposalBadge: "CLIENT PROPOSAL & ESTIMATE",
    preparedFor: "Prepared for",
    projectLabel: "Project",
    validDays: "Valid for {d} days",
    descHeader: "Description",
    qtyHeader: "Qty",
    unitPriceHeader: "Unit Price",
    amountHeader: "Amount",
    laborLine: "Installation & Project Labor",
    subtotal: "Subtotal",
    totalEstimate: "Total Estimate",
    approvedAddOns: "Approved Change Orders",
    adjustedTotal: "Adjusted Contract Total",
    depositDue: "Deposit Due ({p}%)",
    balanceDue: "Balance on Completion",
    payDepositBtn: "Pay Deposit Online →",
    paymentTitle: "Deposit & Payment Terms",
    changeOrdersHeading: "Change Orders & Revisions",
    approveCoBtn: "Approve Change Order",
    coApproved: "Approved",
    commentsHeading: "Questions & Change Requests",
    commentNamePlaceholder: "Your Name",
    commentTextPlaceholder: "Ask a question or request a scope change...",
    postCommentBtn: "Send Note",
    scopeHeading: "Scope & Terms",
    signHeading: "Client Approval & E-Signature",
    signHint: "Sign below with finger or mouse, enter your full name, and click Approve Quote.",
    yourName: "Full Name",
    clearSig: "Clear Signature",
    approveBtn: "Approve & Sign Quote",
    approvedTitle: "QUOTE APPROVED",
    printBtn: "Print / Save PDF",
  },
  de: {
    proposalBadge: "ANGEBOT & KOSTENVORANSCHLAG",
    preparedFor: "Erstellt für",
    projectLabel: "Projekt",
    validDays: "Gültig für {d} Tage",
    descHeader: "Leistungsbeschreibung",
    qtyHeader: "Menge",
    unitPriceHeader: "Einzelpreis",
    amountHeader: "Gesamt",
    laborLine: "Montage & Arbeitsleistung",
    subtotal: "Zwischensumme",
    totalEstimate: "Gesamtsumme",
    approvedAddOns: "Freigegebene Nachträge",
    adjustedTotal: "Aktualisierte Auftragssumme",
    depositDue: "Anzahlung ({p}%)",
    balanceDue: "Restbetrag nach Fertigstellung",
    payDepositBtn: "Anzahlung online bezahlen →",
    paymentTitle: "Zahlungsplan & Anzahlung",
    changeOrdersHeading: "Nachträge & Zusatzleistungen",
    approveCoBtn: "Nachtrag freigeben",
    coApproved: "Freigegeben",
    commentsHeading: "Rückfragen & Änderungswünsche",
    commentNamePlaceholder: "Ihr Name",
    commentTextPlaceholder: "Frage stellen oder Änderung anfragen...",
    postCommentBtn: "Nachricht senden",
    scopeHeading: "Leistungsumfang & Hinweise",
    signHeading: "Kundenfreigabe & Digitale Unterschrift",
    signHint: "Unterschreiben Sie unten, geben Sie Ihren Namen ein und bestätigen Sie das Angebot.",
    yourName: "Vollständiger Name",
    clearSig: "Unterschrift löschen",
    approveBtn: "Angebot freigeben",
    approvedTitle: "ANGEBOT FREIGEGEBEN",
    printBtn: "Drucken / PDF",
  },
  es: {
    proposalBadge: "PRESUPUESTO DE OBRA",
    preparedFor: "Preparado para",
    projectLabel: "Proyecto",
    validDays: "Válido durante {d} días",
    descHeader: "Descripción",
    qtyHeader: "Cant.",
    unitPriceHeader: "Precio unit.",
    amountHeader: "Importe",
    laborLine: "Mano de obra e instalación",
    subtotal: "Subtotal",
    totalEstimate: "Total Presupuesto",
    approvedAddOns: "Extras Aprobados",
    adjustedTotal: "Total Contrato Actualizado",
    depositDue: "Anticipo ({p}%)",
    balanceDue: "Saldo al Finalizar",
    payDepositBtn: "Pagar Anticipo →",
    paymentTitle: "Condiciones de Pago y Anticipo",
    changeOrdersHeading: "Órdenes de Cambio / Extras",
    approveCoBtn: "Aprobar Extra",
    coApproved: "Aprobado",
    commentsHeading: "Consultas y Cambios",
    commentNamePlaceholder: "Su Nombre",
    commentTextPlaceholder: "Escriba una pregunta o solicitud de cambio...",
    postCommentBtn: "Enviar Nota",
    scopeHeading: "Alcance y Condiciones",
    signHeading: "Aprobación del Cliente y Firma Digital",
    signHint: "Firme abajo con el dedo o ratón, escriba su nombre y pulse Aprobar.",
    yourName: "Nombre completo",
    clearSig: "Borrar firma",
    approveBtn: "Aprobar y Firmar Presupuesto",
    approvedTitle: "PRESUPUESTO APROBADO",
    printBtn: "Imprimir / PDF",
  },
  pl: {
    proposalBadge: "KOSZTORYS I OFERTA",
    preparedFor: "Przygotowano dla",
    projectLabel: "Projekt",
    validDays: "Ważne przez {d} dni",
    descHeader: "Opis pozycji",
    qtyHeader: "Ilość",
    unitPriceHeader: "Cena jedn.",
    amountHeader: "Wartość",
    laborLine: "Robocizna i montaż",
    subtotal: "Suma częściowa",
    totalEstimate: "Razem do zapłaty",
    approvedAddOns: "Zatwierdzone roboty dodatkowe",
    adjustedTotal: "Łączna wartość po zmianach",
    depositDue: "Zaliczka ({p}%)",
    balanceDue: "Pozostała kwota po odbiorze",
    payDepositBtn: "Opłać zaliczkę →",
    paymentTitle: "Harmonogram płatności i zaliczka",
    changeOrdersHeading: "Aneksy i roboty dodatkowe",
    approveCoBtn: "Zatwierdź aneks",
    coApproved: "Zatwierdzono",
    commentsHeading: "Pytania i uwagi klienta",
    commentNamePlaceholder: "Twoje imię i nazwisko",
    commentTextPlaceholder: "Zadaj pytanie lub zgłoś zmianę zakresu...",
    postCommentBtn: "Wyślij wiadomość",
    scopeHeading: "Zakres i warunki",
    signHeading: "Akceptacja Klienta i Podpis Elektroniczny",
    signHint: "Podpisz poniżej, wpisz imię i nazwisko oraz zatwierdź kosztorys.",
    yourName: "Imię i nazwisko",
    clearSig: "Wyczyść podpis",
    approveBtn: "Zatwierdź i Podpisz Kosztorys",
    approvedTitle: "KOSZTORYS ZATWIERDZONY",
    printBtn: "Drukuj / PDF",
  },
  fr: {
    proposalBadge: "DEVIS & ESTIMATION TRAVAUX",
    preparedFor: "Préparé pour",
    projectLabel: "Projet",
    validDays: "Valable {d} jours",
    descHeader: "Désignation",
    qtyHeader: "Qté",
    unitPriceHeader: "Prix unit.",
    amountHeader: "Montant",
    laborLine: "Main-d'œuvre & pose",
    subtotal: "Sous-total",
    totalEstimate: "Total Devis",
    approvedAddOns: "Avenants acceptés",
    adjustedTotal: "Nouveau Total Marché",
    depositDue: "Acompte demandé ({p}%)",
    balanceDue: "Solde à la réception",
    payDepositBtn: "Régler l'acompte →",
    paymentTitle: "Acompte & Modalités de Règlement",
    changeOrdersHeading: "Avenants & Travaux Supplémentaires",
    approveCoBtn: "Accepter l'avenant",
    coApproved: "Accepté",
    commentsHeading: "Questions & Demandes de Modification",
    commentNamePlaceholder: "Votre nom",
    commentTextPlaceholder: "Poser une question ou demander une précision...",
    postCommentBtn: "Envoyer",
    scopeHeading: "Prestations & Conditions",
    signHeading: "Validation Client & Signature Électronique",
    signHint: "Signez ci-dessous, saisissez votre nom complet et cliquez sur Accepter le devis.",
    yourName: "Nom complet",
    clearSig: "Effacer",
    approveBtn: "Accepter et Signer le Devis",
    approvedTitle: "DEVIS ACCEPTÉ",
    printBtn: "Imprimer / PDF",
  },
};

export function renderHostedQuoteHtml(quote: HostedQuoteRecord): string {
  const langKey = (quote.locale || "en").slice(0, 2).toLowerCase();
  const t = QUOTE_LABELS[langKey] ?? QUOTE_LABELS.en!;
  const sym = escapeHtml(quote.currencySymbol || "$");
  const fmt = (n: number) => `${sym}${Number(n || 0).toFixed(2)}`;

  const grouped = new Map<string, HostedQuoteLine[]>();
  for (const line of quote.lines) {
    const r = (line.room || "General").trim() || "General";
    const list = grouped.get(r) ?? [];
    list.push(line);
    grouped.set(r, list);
  }
  const hasRooms = grouped.size > 1 || (grouped.size === 1 && !grouped.has("General"));

  let rowsHtml = "";
  for (const [room, lines] of grouped.entries()) {
    if (hasRooms) {
      const sub = lines.reduce((s, l) => s + l.clientLineTotal, 0);
      rowsHtml += `<tr class="room-row"><td colspan="3">${escapeHtml(room)}</td><td class="num">${fmt(sub)}</td></tr>`;
    }
    for (const l of lines) {
      rowsHtml += `<tr>
        <td>${escapeHtml(l.name)}</td>
        <td class="num">${escapeHtml(String(l.quantity))} ${escapeHtml(l.unitLabel)}</td>
        <td class="num">${fmt(l.clientUnitPrice)}</td>
        <td class="num strong">${fmt(l.clientLineTotal)}</td>
      </tr>`;
    }
  }
  if (quote.laborTotal > 0) {
    rowsHtml += `<tr class="labor-row"><td colspan="3"><strong>${escapeHtml(t.laborLine)}</strong></td><td class="num strong">${fmt(quote.laborTotal)}</td></tr>`;
  }

  const changeOrders = quote.changeOrders ?? [];
  const approvedCoTotal = changeOrders
    .filter((c) => c.status === "approved")
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);
  const adjustedTotal = Math.max(0, Number(quote.grandTotal || 0) + approvedCoTotal);
  const depositPct = Math.max(0, Math.min(100, Number(quote.depositPercent) || 0));
  const depositDue = depositPct > 0 ? Math.round(adjustedTotal * depositPct) / 100 : 0;
  const balanceDue = Math.max(0, adjustedTotal - depositDue);
  const safePayUrl = isSafePublicHttpsUrl(quote.paymentLinkUrl);

  const changeOrdersBlock =
    changeOrders.length > 0
      ? `<div class="co-box">
          <h3>${escapeHtml(t.changeOrdersHeading)}</h3>
          ${changeOrders
            .map(
              (co) => `<div class="co-row">
                <div>
                  <strong>${escapeHtml(co.title)}</strong>
                  <div class="meta">${escapeHtml(co.createdAt.slice(0, 10))}</div>
                </div>
                <div class="co-right">
                  <span class="num strong">${fmt(co.amount)}</span>
                  ${
                    co.status === "approved"
                      ? `<span class="pill-ok">✓ ${escapeHtml(t.coApproved)}</span>`
                      : `<button type="button" class="btn-secondary approve-co-btn" data-co-id="${escapeHtml(co.id)}">${escapeHtml(t.approveCoBtn)}</button>`
                  }
                </div>
              </div>`,
            )
            .join("")}
        </div>`
      : "";

  const depositBlock =
    depositPct > 0 || safePayUrl || (quote.paymentInstructions && quote.paymentInstructions.trim())
      ? `<div class="pay-box">
          <div class="pay-head">
            <div>
              <strong>${escapeHtml(t.paymentTitle)}</strong>
              ${
                depositPct > 0
                  ? `<div class="meta">${escapeHtml(t.depositDue.replace("{p}", String(depositPct)))}: <strong>${fmt(depositDue)}</strong> · ${escapeHtml(t.balanceDue)}: <strong>${fmt(balanceDue)}</strong></div>`
                  : ""
              }
            </div>
            ${
              safePayUrl
                ? `<a class="btn-primary pay-link" href="${escapeHtml(safePayUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.payDepositBtn)}</a>`
                : ""
            }
          </div>
          ${quote.paymentInstructions ? `<p class="meta" style="margin:8px 0 0">${escapeHtml(quote.paymentInstructions)}</p>` : ""}
        </div>`
      : "";

  const comments = quote.clientComments ?? [];
  const commentsBlock = `<div class="comments-box">
    <h3>${escapeHtml(t.commentsHeading)}</h3>
    ${
      comments.length > 0
        ? `<div class="comment-list">${comments
            .map(
              (c) => `<div class="comment-item">
                <div class="meta"><strong>${escapeHtml(c.author)}</strong> · ${escapeHtml(c.createdAt.slice(0, 16).replace("T", " "))}</div>
                <div>${escapeHtml(c.text)}</div>
              </div>`,
            )
            .join("")}</div>`
        : ""
    }
    <div class="comment-form">
      <input id="comment-author" type="text" placeholder="${escapeHtml(t.commentNamePlaceholder)}" maxlength="80" value="${escapeHtml(quote.clientName || "")}" />
      <textarea id="comment-text" rows="2" placeholder="${escapeHtml(t.commentTextPlaceholder)}" maxlength="500"></textarea>
      <div class="actions">
        <button type="button" id="comment-btn" class="btn-secondary">${escapeHtml(t.postCommentBtn)}</button>
        <span id="comment-err" class="err-msg"></span>
      </div>
    </div>
  </div>`;

  const safePhotos = (quote.photos ?? []).filter(
    (p) => p && typeof p.dataUrl === "string" && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(p.dataUrl) && p.dataUrl.length <= 95_000,
  ).slice(0, 4);
  const photosBlock = safePhotos.length > 0
    ? `<div class="notes"><strong>Site Photos &amp; Markup (${safePhotos.length})</strong><div class="photo-grid">${safePhotos
        .map(
          (p) =>
            `<figure class="photo-card"><img src="${escapeHtml(p.dataUrl)}" alt="${escapeHtml(p.caption || "Jobsite photo")}" loading="lazy" />${p.caption ? `<figcaption>${escapeHtml(p.caption)}</figcaption>` : ""}</figure>`,
        )
        .join("")}</div></div>`
    : "";

  const isApproved = quote.status === "approved" && Boolean(quote.approval);
  const approvalBlock = isApproved
    ? `<div class="approved-box">
        <div class="approved-title">✓ ${escapeHtml(t.approvedTitle)}</div>
        <p>${escapeHtml(quote.approval!.signerName)} · ${escapeHtml(new Date(quote.approval!.approvedAt).toLocaleString())}</p>
        ${quote.approval!.signatureDataUrl ? `<img class="sig-preview" src="${escapeHtml(quote.approval!.signatureDataUrl)}" alt="Client signature" />` : ""}
      </div>`
    : `<div id="sign-panel" class="sign-box">
        <h3>${escapeHtml(t.signHeading)}</h3>
        <p class="muted">${escapeHtml(t.signHint)}</p>
        <div class="sign-grid">
          <input id="signer-name" type="text" placeholder="${escapeHtml(t.yourName)}" maxlength="100" />
          <div class="pad-wrap">
            <canvas id="sig-canvas" width="520" height="140"></canvas>
            <button type="button" id="clear-sig" class="btn-secondary">${escapeHtml(t.clearSig)}</button>
          </div>
          <div class="actions">
            <button type="button" id="approve-btn" class="btn-primary">${escapeHtml(t.approveBtn)}</button>
            <span id="approve-err" class="err-msg"></span>
          </div>
        </div>
      </div>`;

  const contactBits = [quote.companyLicense, quote.companyPhone, quote.companyEmail]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => escapeHtml(v.trim()));

  return `<!doctype html>
<html lang="${escapeHtml(langKey)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${escapeHtml(quote.quoteNumber)} — ${escapeHtml(quote.companyName || "Client Proposal")}</title>
  <style>
    :root{--bg:#f7f5f0;--card:#ffffff;--ink:#141210;--muted:#686259;--line:#e3ded4;--accent:#d9622b;--ok:#15803d;--ok-bg:#ecfdf5;}
    *{box-sizing:border-box}
    body{margin:0;padding:24px 16px;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.45}
    .sheet{max-width:860px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 16px 40px -24px rgba(0,0,0,.15)}
    .hero{padding:24px;background:#faf8f4;border-bottom:1px solid var(--line);border-left:5px solid var(--accent);display:flex;justify-content:space-between;flex-wrap:wrap;gap:16px}
    .badge{font-size:11px;font-weight:700;letter-spacing:.08em;color:var(--accent)}
    h1{margin:6px 0 4px;font-size:24px}
    h3{margin:0 0 8px;font-size:15px}
    .meta{font-size:13px;color:var(--muted)}
    .right-meta{text-align:right}
    .qnum{font-family:ui-monospace,monospace;font-weight:700;color:var(--accent);font-size:14px}
    .body{padding:24px}
    .table-wrap{width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
    table{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px}
    @media (max-width:600px){body{padding:12px 8px}.hero,.body{padding:16px}th,td{padding:8px 5px;font-size:12px}.right-meta{text-align:left}}
    th{text-align:left;padding:10px 8px;background:#f2eee6;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
    th.num,td.num,.num{text-align:right;font-family:ui-monospace,monospace}
    td{padding:10px 8px;border-bottom:1px solid var(--line)}
    td.strong,.strong{font-weight:700}
    tr.room-row td{background:#faf8f4;font-size:12px;font-weight:700;text-transform:uppercase;color:var(--accent)}
    .totals{margin-top:20px;margin-left:auto;max-width:340px;background:#faf8f4;border:1px solid var(--line);border-radius:12px;padding:14px 16px}
    .tot-row{display:flex;justify-content:space-between;font-size:14px;margin:4px 0;color:var(--muted)}
    .tot-grand{display:flex;justify-content:space-between;font-size:18px;font-weight:800;margin-top:10px;padding-top:10px;border-top:1px solid var(--line);color:var(--ink)}
    .notes,.co-box,.pay-box,.comments-box{margin-top:18px;padding:14px 16px;background:#faf8f4;border:1px solid var(--line);border-radius:12px;font-size:13px}
    .pay-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
    .pay-link{text-decoration:none;display:inline-block}
    .co-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-top:1px solid var(--line)}
    .co-row:first-of-type{border-top:0}
    .co-right{display:flex;align-items:center;gap:10px}
    .pill-ok{background:var(--ok-bg);color:var(--ok);border:1px solid #86efac;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700}
    .comment-list{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
    .comment-item{background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px 10px}
    .comment-form{display:flex;flex-direction:column;gap:8px}
    .photo-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:10px}
    .photo-card{margin:0;background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px}
    .photo-card img{display:block;width:100%;height:180px;object-fit:cover;border-radius:6px}
    .photo-card figcaption{margin-top:6px;font-size:12px;color:var(--muted)}
    .sign-box,.approved-box{margin-top:20px;padding:18px;border:1px solid var(--line);border-radius:12px;background:#fcfbf8}
    .approved-box{border-color:#86efac;background:var(--ok-bg)}
    .approved-title{font-weight:800;color:var(--ok);font-size:15px;margin-bottom:4px}
    .sig-preview{display:block;max-width:280px;max-height:90px;margin-top:10px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:4px}
    .sign-grid{display:flex;flex-direction:column;gap:12px;margin-top:10px}
    input,textarea{padding:9px 12px;border:1px solid #cfc8bc;border-radius:8px;font-size:14px;max-width:420px;font-family:inherit}
    canvas{width:100%;max-width:520px;height:130px;background:#fff;border:1px dashed #b9b1a5;border-radius:10px;touch-action:none;cursor:crosshair}
    .pad-wrap{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
    .actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
    .btn-primary{background:var(--accent);color:#fff;border:0;border-radius:999px;padding:10px 20px;font-size:14px;font-weight:700;cursor:pointer}
    .btn-primary:disabled{opacity:.5;cursor:wait}
    .btn-secondary{background:#fff;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer}
    .err-msg{color:#b91c1c;font-size:13px}
    .toolbar{display:flex;justify-content:flex-end;margin-bottom:10px}
    @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border:0}.toolbar,#sign-panel button,.comment-form,.approve-co-btn{display:none}}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="hero">
      <div>
        <div class="badge">${escapeHtml(t.proposalBadge)}</div>
        <h1>${escapeHtml(quote.companyName || "Contractor Estimate")}</h1>
        ${contactBits.length > 0 ? `<div class="meta">${contactBits.join(" · ")}</div>` : ""}
        <div class="meta">${escapeHtml(t.preparedFor)}: <strong>${escapeHtml(quote.clientName || "Client")}</strong> · ${escapeHtml(t.projectLabel)}: <strong>${escapeHtml(quote.projectName)}</strong></div>
      </div>
      <div class="right-meta">
        <div class="qnum">#${escapeHtml(quote.quoteNumber)}</div>
        <div class="meta">${escapeHtml(quote.createdAt.slice(0, 10))} · ${escapeHtml(t.validDays.replace("{d}", String(quote.validDays)))}</div>
      </div>
    </div>
    <div class="body">
      <div class="toolbar"><button type="button" class="btn-secondary" onclick="window.print()">${escapeHtml(t.printBtn)}</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>${escapeHtml(t.descHeader)}</th><th class="num">${escapeHtml(t.qtyHeader)}</th><th class="num">${escapeHtml(t.unitPriceHeader)}</th><th class="num">${escapeHtml(t.amountHeader)}</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table></div>
      <div class="totals">
        <div class="tot-row"><span>${escapeHtml(t.subtotal)}</span><span>${fmt(quote.preTaxSubtotal)}</span></div>
        <div class="tot-row"><span>${escapeHtml(quote.taxLabel)} (${quote.taxPercent}%)</span><span>${fmt(quote.taxAmount)}</span></div>
        ${approvedCoTotal !== 0 ? `<div class="tot-row"><span>${escapeHtml(t.approvedAddOns)}</span><span>${fmt(approvedCoTotal)}</span></div>` : ""}
        <div class="tot-grand"><span>${escapeHtml(approvedCoTotal !== 0 ? t.adjustedTotal : t.totalEstimate)}</span><span>${fmt(adjustedTotal)}</span></div>
        ${depositPct > 0 ? `<div class="tot-row" style="margin-top:8px"><span>${escapeHtml(t.depositDue.replace("{p}", String(depositPct)))}</span><strong>${fmt(depositDue)}</strong></div>` : ""}
      </div>
      ${depositBlock}
      ${changeOrdersBlock}
      ${quote.notes ? `<div class="notes"><strong>${escapeHtml(t.scopeHeading)}:</strong><br/>${escapeHtml(quote.notes)}</div>` : ""}
      ${photosBlock}
      ${commentsBlock}
      ${approvalBlock}
    </div>
  </div>
  <script>
    (function(){
      var qId = ${JSON.stringify(quote.id).replace(/</g, "\\u003c")};
      var canvas = document.getElementById('sig-canvas');
      if (canvas) {
        var ctx = canvas.getContext('2d');
        ctx.strokeStyle = '#141210';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        var drawing = false, hasInk = false;
        function pt(e){
          var r = canvas.getBoundingClientRect();
          var sx = canvas.width / r.width, sy = canvas.height / r.height;
          return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy];
        }
        canvas.addEventListener('pointerdown', function(e){ drawing = true; hasInk = true; var p = pt(e); ctx.beginPath(); ctx.moveTo(p[0], p[1]); });
        canvas.addEventListener('pointermove', function(e){ if (!drawing) return; var p = pt(e); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
        window.addEventListener('pointerup', function(){ drawing = false; });
        document.getElementById('clear-sig').addEventListener('click', function(){ ctx.clearRect(0,0,canvas.width,canvas.height); hasInk = false; });
        document.getElementById('approve-btn').addEventListener('click', function(){
          var name = (document.getElementById('signer-name').value || '').trim();
          var errEl = document.getElementById('approve-err');
          if (name.length < 2) { errEl.textContent = 'Please enter your name.'; return; }
          errEl.textContent = '';
          var btn = document.getElementById('approve-btn');
          btn.disabled = true;
          var sig = hasInk ? canvas.toDataURL('image/png') : undefined;
          fetch('/api/quotes/' + encodeURIComponent(qId) + '/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ signerName: name, signatureDataUrl: sig })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (!d || !d.ok) { errEl.textContent = (d && d.error) || 'Failed to save approval.'; btn.disabled = false; return; }
            location.reload();
          }).catch(function(){ errEl.textContent = 'Network error.'; btn.disabled = false; });
        });
      }
      var coBtns = document.querySelectorAll('.approve-co-btn');
      coBtns.forEach(function(btn){
        btn.addEventListener('click', function(){
          var coId = btn.getAttribute('data-co-id');
          var signer = (document.getElementById('signer-name') && document.getElementById('signer-name').value.trim()) || (document.getElementById('comment-author') && document.getElementById('comment-author').value.trim()) || 'Client';
          btn.disabled = true;
          fetch('/api/quotes/' + encodeURIComponent(qId) + '/change-order/' + encodeURIComponent(coId) + '/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ signerName: signer })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (d && d.ok) location.reload();
            else btn.disabled = false;
          }).catch(function(){ btn.disabled = false; });
        });
      });
      var cBtn = document.getElementById('comment-btn');
      if (cBtn) {
        cBtn.addEventListener('click', function(){
          var author = (document.getElementById('comment-author').value || '').trim();
          var text = (document.getElementById('comment-text').value || '').trim();
          var errEl = document.getElementById('comment-err');
          if (author.length < 2 || text.length < 2) { errEl.textContent = 'Please enter your name and note.'; return; }
          errEl.textContent = '';
          cBtn.disabled = true;
          fetch('/api/quotes/' + encodeURIComponent(qId) + '/comment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ author: author, text: text })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (!d || !d.ok) { errEl.textContent = (d && d.error) || 'Failed to send note.'; cBtn.disabled = false; return; }
            location.reload();
          }).catch(function(){ errEl.textContent = 'Network error.'; cBtn.disabled = false; });
        });
      }
    })();
  </script>
</body>
</html>`;
}
