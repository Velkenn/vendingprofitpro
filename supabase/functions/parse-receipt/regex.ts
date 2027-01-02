// Reads receipt text without AI. Only used when the AI is down, and every receipt it reads is marked for checking.
import { lineKindOf, packSizeFromName, type LineKind } from "../_shared/receipt-math.ts";

export interface ParsedItem {
  raw_name: string;
  normalized_name?: string;
  qty: number;
  pack_size?: number;
  pack_size_uom?: string;
  line_total: number;
  unit_cost?: number;
  line_kind?: LineKind;
}

export interface ParsedReceipt {
  receipt_type: string;
  vendor: string;
  /** Null when no date is printed; the upload date then stays */
  receipt_date: string | null;
  receipt_identifier?: string;
  store_location?: string;
  item_count: number;
  subtotal?: number;
  tax?: number;
  total?: number;
  items: ParsedItem[];
}

// Extract a date in MM/DD/YYYY or MM/DD/YY format and return as YYYY-MM-DD
function extractDate(text: string): string | null {
  const m = text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (!m) return null;
  const month = m[1].padStart(2, "0");
  const day = m[2].padStart(2, "0");
  let year = m[3];
  if (year.length === 2) year = "20" + year;
  return `${year}-${month}-${day}`;
}

// Extract a dollar amount from text
function extractAmount(text: string, pattern: RegExp): number | null {
  const m = text.match(pattern);
  if (!m) return null;
  return parseFloat(m[1]);
}

// Extract pack size info from item name
function extractPackSize(name: string): { pack_size?: number } {
  const n = packSizeFromName(name);
  return n ? { pack_size: n } : {};
}

// ─── SAM'S CLUB PARSER ────────────────────────────────────────────
export function parseSamsReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  // Detect Scan & Go vs regular Sam's
  const isScanAndGo = /scan\s*&\s*go/i.test(text);
  const receiptType = isScanAndGo ? "sams_scan_and_go" : "sams_scan_and_go"; // default to scan_and_go for sams

  // Extract date
  const receiptDate = extractDate(text);

  // Extract TC number
  const tcMatch = text.match(/TC#?\s*:?\s*(\d[\d\s\-]+\d)/i);
  const receiptIdentifier = tcMatch ? tcMatch[1].replace(/\s+/g, "") : undefined;

  // Extract store location
  const storeMatch = text.match(/(?:Sam'?s\s*Club)\s*#?\s*(\d+)/i) || text.match(/Club\s*#?\s*(\d+)/i);
  const storeLocation = storeMatch ? `Sam's Club #${storeMatch[1]}` : undefined;

  // Sam's Club item patterns:
  // Pattern 1: "981234  MONSTER ENRGY  1  8.98  E"
  // Pattern 2: "ITEM DESCRIPTION  8.98  E"
  const samsItemRegex = /^(\d{4,8})?\s*(.+?)\s{2,}(\d+)\s{2,}(-?\d+\.\d{2})\s*[A-Z]?\s*$/;
  const samsItemRegex2 = /^(.+?)\s{2,}(\d+)\s{2,}(-?\d+\.\d{2})\s*[A-Z]?\s*$/;
  // Simple pattern: description followed by price at end
  const simpleItemRegex = /^(\d{4,8})?\s*(.+?)\s+(-?\d+\.\d{2})\s*[A-Z]?\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip header/footer lines
    if (/^(subtotal|tax|sales\s*tax|total|change|visa|mastercard|amex|debit|cash|sam'?s\s*cash|payment|member|thank|---|page|\*)/i.test(line)) continue;
    if (/TC#|Scan\s*&\s*Go|Sam'?s\s*Club|^\d{1,2}[\/\-]\d{1,2}[\/\-]/i.test(line)) continue;

    let match = line.match(samsItemRegex);
    if (match) {
      const rawName = (match[1] ? match[1] + " " : "") + match[2].trim();
      const qty = parseInt(match[3]);
      const lineTotal = parseFloat(match[4]);
      const packInfo = extractPackSize(rawName);
      const divisor = qty * (packInfo.pack_size || 1);
      items.push({
        raw_name: rawName,
        qty,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
      continue;
    }

    match = line.match(samsItemRegex2);
    if (match) {
      const rawName = match[1].trim();
      const qty = parseInt(match[2]);
      const lineTotal = parseFloat(match[3]);
      if (rawName.length < 3) continue;
      const packInfo = extractPackSize(rawName);
      const divisor = qty * (packInfo.pack_size || 1);
      items.push({
        raw_name: rawName,
        qty,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
      continue;
    }

    match = line.match(simpleItemRegex);
    if (match) {
      const rawName = ((match[1] || "") + " " + match[2]).trim();
      const lineTotal = parseFloat(match[3]);
      if (rawName.length < 3 || lineTotal === 0) continue;
      // Skip if it looks like a summary line
      if (/subtotal|tax|total|balance|tender/i.test(rawName)) continue;
      const packInfo = extractPackSize(rawName);
      items.push({
        raw_name: rawName,
        qty: 1,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /(?<![a-z])total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

  return {
    receipt_type: receiptType,
    vendor: "sams",
    receipt_date: receiptDate,
    receipt_identifier: receiptIdentifier,
    store_location: storeLocation,
    item_count: items.length,
    subtotal: subtotal ?? undefined,
    tax: tax ?? undefined,
    total: total ?? undefined,
    items,
  };
}

// ─── WALMART IN-STORE PARSER ──────────────────────────────────────
export function parseWalmartStoreReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  const receiptDate = extractDate(text);

  // Extract identifiers like ST# OP# TE# TR#
  const idMatch = text.match(/TC#?\s*:?\s*([\d\s\-]+)/i) || text.match(/TR#?\s*:?\s*(\d+)/i);
  const receiptIdentifier = idMatch ? idMatch[1].trim().replace(/\s+/g, "") : undefined;

  // Store location
  const storeMatch = text.match(/ST#?\s*:?\s*(\d+)/i) || text.match(/Walmart\s*(?:Store)?\s*#?\s*(\d+)/i);
  const storeLocation = storeMatch ? `Walmart #${storeMatch[1]}` : undefined;

  // Walmart patterns:
  // "GREAT VALUE WATER  3.98 O"  (description, price, tax code)
  // Then optionally on next line: "2 @ 1.99/ea" (multi-qty)
  const walmartItemRegex = /^(.+?)\s{2,}(-?\d+\.\d{2})\s*([A-Z])?\s*$/;
  const qtyLineRegex = /^(\d+)\s*@\s*(\d+\.\d{2})/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip header/footer/summary lines
    if (/^(subtotal|tax|total|change|visa|mastercard|amex|debit|cash|tend|thank|---|ST#|OP#|TE#|TR#|\*|walmart|saving)/i.test(line)) continue;
    if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]/.test(line)) continue;

    const match = line.match(walmartItemRegex);
    if (match) {
      const rawName = match[1].trim();
      const lineTotal = parseFloat(match[2]);

      // Skip summary-like entries
      if (/subtotal|tax|total|balance|tender|change due/i.test(rawName)) continue;
      if (rawName.length < 2) continue;

      let qty = 1;
      // Check next line for qty pattern
      if (i + 1 < lines.length) {
        const qtyMatch = lines[i + 1].match(qtyLineRegex);
        if (qtyMatch) {
          qty = parseInt(qtyMatch[1]);
          i++; // skip qty line
        }
      }

      const packInfo = extractPackSize(rawName);
      const divisor = qty * (packInfo.pack_size || 1);
      items.push({
        raw_name: rawName,
        qty,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /(?<![a-z])total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

  return {
    receipt_type: "walmart_store",
    vendor: "walmart",
    receipt_date: receiptDate,
    receipt_identifier: receiptIdentifier,
    store_location: storeLocation,
    item_count: items.length,
    subtotal: subtotal ?? undefined,
    tax: tax ?? undefined,
    total: total ?? undefined,
    items,
  };
}

// ─── WALMART DELIVERY PARSER ──────────────────────────────────────
export function parseWalmartDeliveryReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  const receiptDate = extractDate(text);

  const orderMatch = text.match(/Order\s*#?\s*:?\s*([\d\-]+)/i);
  const receiptIdentifier = orderMatch ? orderMatch[1] : undefined;

  // Delivery items often appear as: "Product Name  Qty X  $Price" or similar
  // Pattern: description, qty, price
  const deliveryItemRegex = /^(.+?)\s{2,}(?:(?:Qty|x)\s*)?(\d+)\s{2,}\$?(-?\d+\.\d{2})\s*$/i;
  // Or: description then price (qty=1)
  const simpleDeliveryRegex = /^(.+?)\s{2,}\$?(-?\d+\.\d{2})\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (/^(subtotal|tax|total|order|delivery|shipping|thank|walmart|saving|fee|tip)/i.test(line)) continue;
    if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]/.test(line)) continue;

    let match = line.match(deliveryItemRegex);
    if (match) {
      const rawName = match[1].trim();
      const qty = parseInt(match[2]);
      const lineTotal = parseFloat(match[3]);
      if (rawName.length < 2 || /subtotal|tax|total|fee/i.test(rawName)) continue;
      const packInfo = extractPackSize(rawName);
      const divisor = qty * (packInfo.pack_size || 1);
      items.push({
        raw_name: rawName,
        qty,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
      continue;
    }

    match = line.match(simpleDeliveryRegex);
    if (match) {
      const rawName = match[1].trim();
      const lineTotal = parseFloat(match[2]);
      if (rawName.length < 2 || lineTotal === 0) continue;
      if (/subtotal|tax|total|fee|delivery|shipping|tip|order|balance/i.test(rawName)) continue;
      const packInfo = extractPackSize(rawName);
      items.push({
        raw_name: rawName,
        qty: 1,
        line_total: lineTotal,
        ...packInfo,
        line_kind: lineKindOf(undefined, lineTotal),
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /(?<![a-z])total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

  return {
    receipt_type: "walmart_delivery",
    vendor: "walmart",
    receipt_date: receiptDate,
    receipt_identifier: receiptIdentifier,
    store_location: undefined,
    item_count: items.length,
    subtotal: subtotal ?? undefined,
    tax: tax ?? undefined,
    total: total ?? undefined,
    items,
  };
}

// ─── ORCHESTRATOR ─────────────────────────────────────────────────
export function parseReceiptText(rawText: string): ParsedReceipt | null {
  const lower = rawText.toLowerCase();

  // Detect type and try appropriate parser
  if (/sam'?s\s*club|scan\s*&\s*go/i.test(rawText)) {
    const result = parseSamsReceipt(rawText);
    if (result && result.items.length > 0) return result;
  }

  if (/order\s*#|delivery|walmart\.com/i.test(rawText)) {
    const result = parseWalmartDeliveryReceipt(rawText);
    if (result && result.items.length > 0) return result;
  }

  if (/walmart/i.test(rawText)) {
    const result = parseWalmartStoreReceipt(rawText);
    if (result && result.items.length > 0) return result;
  }

  // Try all parsers as fallback
  for (const parser of [parseSamsReceipt, parseWalmartStoreReceipt, parseWalmartDeliveryReceipt]) {
    const result = parser(rawText);
    if (result && result.items.length > 0) return result;
  }

  return null;
}
