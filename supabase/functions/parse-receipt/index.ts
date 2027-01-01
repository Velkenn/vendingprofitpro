import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getDocument } from "https://esm.sh/pdfjs-serverless@0.3.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// The AI built into Lovable, paid for with the workspace's AI credits. Accounts with their own key don't use these.
const READ_MODEL = "google/gemini-3.8-flash";
const NAME_MODEL = "google/gemini-3.1-flash-lite";
const MAX_FILE_BYTES = 12 * 1024 * 1024;

const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "google/gemini-3.8-flash": { input: 1.50, output: 7.50 },
  "google/gemini-3.1-flash-lite": { input: 0.25, output: 1.50 },
  "google/gemini-2.5-flash-lite": { input: 0.075, output: 0.30 },
  "google/gemini-2.5-flash": { input: 0.15, output: 0.60 },
  "google/gemini-3-flash-preview": { input: 0.15, output: 0.60 },
  "google/gemini-2.5-pro": { input: 1.25, output: 10.00 },
};
const DEFAULT_PRICING = { input: 0.50, output: 1.50 };

interface TokenUsage { input: number; output: number }

async function logUsage(supabase: any, userId: string, featureType: string, model: string, inputChars: number, outputChars: number, usage?: TokenUsage) {
  try {
    // The built-in AI reports what it really used. Own-key calls are still estimated from length.
    const inputTokens = usage?.input ?? Math.ceil(inputChars / 4);
    const outputTokens = usage?.output ?? Math.ceil(outputChars / 4);
    const pricing = MODEL_PRICING[model] || DEFAULT_PRICING;
    const cost = (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;
    await supabase.from("api_usage_logs").insert({
      user_id: userId,
      feature_type: featureType,
      model_used: model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      estimated_cost_usd: cost,
    });
  } catch (e) {
    console.error("Failed to log usage:", e);
  }
}

function getAIErrorCode(message: string): number | null {
  const match = message.match(/AI_ERROR:(\d{3})/);
  return match ? Number(match[1]) : null;
}

function isRetryableAIError(message: string): boolean {
  const code = getAIErrorCode(message);
  return code === 500 || code === 503;
}

async function retryTransientAIRequest<T>(
  label: string,
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1500,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);

      if (!isRetryableAIError(message) || attempt === maxAttempts) {
        throw error;
      }

      const delayMs = baseDelayMs * (2 ** (attempt - 1));
      const code = getAIErrorCode(message);
      console.warn(`${label} hit transient AI error (${code ?? "unknown"}). Retrying ${attempt + 1}/${maxAttempts} in ${delayMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`${label} failed`);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Why a receipt wasn't read, in words for the person holding it.
const LIMIT_MESSAGES: Record<string, { status: number; error: string }> = {
  free_used: { status: 402, error: "You’ve used your 10 free receipts. Get Pro to keep reading them." },
  too_fast: { status: 429, error: "That’s a lot of receipts at once. Wait a minute, then upload this one again." },
  day_limit: { status: 429, error: "You’ve reached today’s limit for receipts. Try this one again tomorrow." },
  month_limit: { status: 429, error: "You’ve read 150 receipts this month, which is the Pro limit. It resets on the 1st." },
  busy: { status: 429, error: "Free receipt reading is full for today. Try again tomorrow. This one didn’t count." },
};

function buildAIErrorResponse(provider: string, message: string, fallbackMessage: string): Response {
  const code = getAIErrorCode(message);

  if (provider === "lovable") {
    if (code === 402) console.error("OUT OF AI CREDITS: receipts can't be read until the Lovable workspace has credits.");
    if (code === 402 || code === 429 || code === 500 || code === 503) {
      return json({ error: "Receipt reading is down right now. Try again in a few minutes. This one didn’t count.", code: "ai_down" }, 503);
    }
    return json({ error: "I couldn’t read that receipt. Try a flatter, brighter photo with the whole receipt in it. This one didn’t count.", code: "unreadable" }, 422);
  }

  if (code === 429) {
    return new Response(JSON.stringify({ error: `Rate limited by ${provider}. Please try again later.` }), {
      status: 429,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (code === 401 || code === 403) {
    return new Response(JSON.stringify({ error: `Invalid or expired ${provider} API key. Please check your key in Settings → AI Settings.` }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (code === 500 || code === 503) {
    return new Response(JSON.stringify({ error: `The AI model is temporarily unavailable after multiple retries. Please try again in a minute.` }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ error: `${fallbackMessage} with ${provider}. Check your API key in Settings.` }), {
    status: 500,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const EXTRACT_TOOL = {
  type: "function",
  function: {
    name: "extract_receipt",
    description: "Extract structured data from a receipt",
    parameters: {
      type: "object",
      properties: {
        receipt_type: { type: "string", description: "Type of receipt, e.g. in_store, delivery, scan_and_go, online" },
        vendor: { type: "string", description: "Store name, e.g. Sam's Club, Walmart, Costco, Target, Kroger" },
        receipt_date: { type: "string", description: "YYYY-MM-DD format" },
        receipt_identifier: { type: "string", description: "TC number or Order number" },
        store_location: { type: "string" },
        item_count: { type: "integer" },
        subtotal: { type: "number" },
        tax: { type: "number" },
        total: { type: "number" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              raw_name: { type: "string" },
              normalized_name: { type: "string" },
              qty: { type: "integer" },
              pack_size: { type: "integer" },
              pack_size_uom: { type: "string" },
              line_total: { type: "number" },
              unit_cost: { type: "number" },
            },
            required: ["raw_name", "qty", "line_total"],
          },
        },
      },
      required: ["receipt_type", "vendor", "receipt_date", "items"],
    },
  },
};

interface ParsedItem {
  raw_name: string;
  normalized_name?: string;
  qty: number;
  pack_size?: number;
  pack_size_uom?: string;
  line_total: number;
  unit_cost?: number;
}

interface ParsedReceipt {
  receipt_type: string;
  vendor: string;
  receipt_date: string;
  receipt_identifier?: string;
  store_location?: string;
  item_count: number;
  subtotal?: number;
  tax?: number;
  total?: number;
  items: ParsedItem[];
}

// Extract text from PDF preserving line structure by grouping by Y-coordinate
async function extractPdfText(pdfBytes: Uint8Array): Promise<string> {
  const doc = await getDocument(pdfBytes).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const textContent = await page.getTextContent();
    
    // Group text items by Y position to reconstruct lines
    const lineMap = new Map<number, { x: number; str: string }[]>();
    for (const item of textContent.items as any[]) {
      if (!item.str || item.str.trim() === "") continue;
      // Round Y to nearest integer to group items on the same line
      const y = Math.round(item.transform[5]);
      if (!lineMap.has(y)) lineMap.set(y, []);
      lineMap.get(y)!.push({ x: item.transform[4], str: item.str });
    }
    
    // Sort by Y descending (PDF coordinates: top = higher Y), then X ascending within each line
    const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);
    const lineTexts: string[] = [];
    for (const y of sortedYs) {
      const items = lineMap.get(y)!.sort((a, b) => a.x - b.x);
      lineTexts.push(items.map(i => i.str).join("  "));
    }
    
    pages.push(`--- Page ${i} ---\n${lineTexts.join("\n")}`);
  }
  return pages.join("\n\n");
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
function extractPackSize(name: string): { pack_size?: number; pack_size_uom?: string } {
  const m = name.match(/(\d+)\s*(pk|ct|oz|fl\s*oz|count|pack)\b/i);
  if (!m) return {};
  return { pack_size: parseInt(m[1]), pack_size_uom: m[2].toLowerCase().replace(/\s+/g, "") };
}

// ─── SAM'S CLUB PARSER ────────────────────────────────────────────
function parseSamsReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  // Detect Scan & Go vs regular Sam's
  const isScanAndGo = /scan\s*&\s*go/i.test(text);
  const receiptType = isScanAndGo ? "sams_scan_and_go" : "sams_scan_and_go"; // default to scan_and_go for sams

  // Extract date
  const receiptDate = extractDate(text) || new Date().toISOString().slice(0, 10);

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
    if (/^(subtotal|tax|total|change|visa|mastercard|amex|debit|cash|member|thank|---|page|\*)/i.test(line)) continue;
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
        unit_cost: divisor > 0 ? Math.round((lineTotal / divisor) * 100) / 100 : undefined,
        ...packInfo,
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
        unit_cost: divisor > 0 ? Math.round((lineTotal / divisor) * 100) / 100 : undefined,
        ...packInfo,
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
        unit_cost: lineTotal / (packInfo.pack_size || 1),
        ...packInfo,
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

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
function parseWalmartStoreReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  const receiptDate = extractDate(text) || new Date().toISOString().slice(0, 10);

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
        unit_cost: divisor > 0 ? Math.round((lineTotal / divisor) * 100) / 100 : undefined,
        ...packInfo,
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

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
function parseWalmartDeliveryReceipt(text: string): ParsedReceipt | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];

  const receiptDate = extractDate(text) || new Date().toISOString().slice(0, 10);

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
        unit_cost: divisor > 0 ? Math.round((lineTotal / divisor) * 100) / 100 : undefined,
        ...packInfo,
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
        unit_cost: lineTotal / (packInfo.pack_size || 1),
        ...packInfo,
      });
    }
  }

  if (items.length === 0) return null;

  const subtotal = extractAmount(text, /subtotal\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const tax = extractAmount(text, /tax\s*:?\s*\$?\s*(\d+\.\d{2})/i);
  const total = extractAmount(text, /total\s*:?\s*\$?\s*(\d+\.\d{2})/i);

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
function parseReceiptText(rawText: string): ParsedReceipt | null {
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

const SYSTEM_PROMPT = `You are a receipt parser. Parse the raw receipt text and extract ALL line items from ANY store (Walmart, Sam's Club, Costco, Target, Kroger, etc.).

STORE NAME EXTRACTION: Extract the store/vendor name STRICTLY from the receipt header, logo, or printed store name text. Do NOT guess or infer the store based on the products listed. If no store name can be clearly identified from the receipt text, return "Unknown Store" as the vendor.

DATE EXTRACTION: Extract the date exactly as printed on the receipt. Do NOT infer or guess the date. If no date is found on the receipt, return null for receipt_date.

For the vendor field, return the store name as it appears on the receipt (e.g. "Sam's Club", "Walmart", "Costco").
For receipt_type, return one of: "in_store", "delivery", "scan_and_go", "online", or whatever best describes the receipt.

Items typically appear as product descriptions with quantities and prices. Look for ALL of these patterns:
- Item number + description + qty + price
- Description followed by price at end of line
- "qty @ price/ea" multi-quantity patterns
- Any line that represents a purchased product with a price

CRITICAL: You MUST extract EVERY item from the text. Count carefully and do not miss any items. Do NOT include subtotals, taxes, totals, payment methods, or non-item lines.

Compute unit_cost = line_total / (qty * pack_size) if pack size exists, else line_total / qty.
For normalized names, use format: {Brand/Product} – {Flavor/Variant}`;

const NORMALIZE_TOOL = {
  type: "function",
  function: {
    name: "normalize_names",
    description: "Return normalized product names for a batch of raw receipt item names",
    parameters: {
      type: "object",
      properties: {
        names: {
          type: "array",
          items: {
            type: "object",
            properties: {
              raw_name: { type: "string" },
              normalized_name: { type: "string" },
            },
            required: ["raw_name", "normalized_name"],
          },
        },
      },
      required: ["names"],
    },
  },
};

function buildNormalizeSystem(existingSkuNames: string[]): string {
  let base = `You normalize raw receipt product names into clean, short, consistent Title Case names.
Rules:
- Keep the brand name and key product identifier (flavor/variant) intact
- Strip pack sizes, weights, counts, UPCs, and redundant descriptors
- Use proper capitalization and punctuation (e.g. Smucker's not SMUCKERS)
- Keep names short but distinct so different variants of the same brand are distinguishable
- IMPORTANT: If a raw name clearly refers to the same product as one of the user's existing SKU names below, return that EXACT existing name. Only create a new name if the product is genuinely new.
- Examples:
  "SMUCKERS UNCRUSTABLES PB&J SANDWICH 2PK" → "Smucker's Uncrustables PB&J"
  "SMUCKERS UNCRUSTABLES GRAPE 2PK" → "Smucker's Uncrustables Grape"
  "MONSTER ENRGY ZERO ULT 12PK 16OZ" → "Monster Energy Zero Ultra"
  "GV 2% REDUCED FAT MILK GAL" → "Great Value 2% Milk"
  "TIDE PODS ORIG 42CT" → "Tide Pods Original"
Return a normalized_name for every raw_name provided.`;

  if (existingSkuNames.length > 0) {
    base += `\n\nUser's existing SKU names (reuse these when the raw name matches):\n${existingSkuNames.map(n => `- ${n}`).join("\n")}`;
  }
  return base;
}

function buildUserPrompt(rawText: string): string {
  return `Here is the complete raw text extracted from ALL pages of the receipt:\n\n${rawText}\n\nParse ALL items from this text. Extract every single line item.`;
}

function parseToolCallResult(toolCall: any): any {
  try {
    return JSON.parse(toolCall.function.arguments);
  } catch {
    let cleaned = toolCall.function.arguments || "";
    cleaned = cleaned.replace(/,\s*$/g, "").replace(/[\x00-\x1F\x7F]/g, "");
    let braces = 0, brackets = 0;
    for (const ch of cleaned) {
      if (ch === '{') braces++; if (ch === '}') braces--;
      if (ch === '[') brackets++; if (ch === ']') brackets--;
    }
    while (brackets > 0) { cleaned += "]"; brackets--; }
    while (braces > 0) { cleaned += "}"; braces--; }
    cleaned = cleaned.replace(/,\s*]/g, "]").replace(/,\s*}/g, "}");
    return JSON.parse(cleaned);
  }
}

// ─── AI PARSING WITH USER'S PROVIDER ─────────────────────────────
async function parseWithUserProvider(
  rawText: string,
  provider: string,
  apiKey: string,
  model: string
): Promise<any> {
  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 16384,
        system: SYSTEM_PROMPT,
        tools: [{
          name: "extract_receipt",
          description: EXTRACT_TOOL.function.description,
          input_schema: EXTRACT_TOOL.function.parameters,
        }],
        tool_choice: { type: "tool", name: "extract_receipt" },
        messages: [{ role: "user", content: buildUserPrompt(rawText) }],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const toolUse = result.content?.find((c: any) => c.type === "tool_use");
    if (!toolUse) throw new Error("AI did not return structured data");
    return toolUse.input;
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 16384,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(rawText) },
        ],
        tools: [EXTRACT_TOOL],
        tool_choice: { type: "function", function: { name: "extract_receipt" } },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const toolCall = result.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("AI did not return structured data");
    return parseToolCallResult(toolCall);
  }

  if (provider === "google") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ parts: [{ text: buildUserPrompt(rawText) }] }],
          tools: [{
            functionDeclarations: [{
              name: "extract_receipt",
              description: EXTRACT_TOOL.function.description,
              parameters: EXTRACT_TOOL.function.parameters,
            }],
          }],
          toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["extract_receipt"] } },
          generationConfig: { maxOutputTokens: 16384 },
        }),
      }
    );
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const fc = result.candidates?.[0]?.content?.parts?.find((p: any) => p.functionCall);
    if (!fc) throw new Error("AI did not return structured data");
    return fc.functionCall.args;
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// ─── BUILT-IN AI (LOVABLE) ───────────────────────────────────────
async function callBuiltInAI(
  apiKey: string,
  model: string,
  system: string,
  content: unknown,
  tool: { function: { name: string } },
  maxTokens: number,
): Promise<{ result: any; usage?: TokenUsage }> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content },
      ],
      tools: [tool],
      tool_choice: { type: "function", function: { name: tool.function.name } },
    }),
  });
  if (!res.ok) throw new Error(`AI_ERROR:${res.status}:${await res.text()}`);
  const data = await res.json();
  const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
  if (!toolCall) throw new Error("AI did not return structured data");
  const u = data.usage;
  return {
    result: parseToolCallResult(toolCall),
    usage: u ? { input: u.prompt_tokens ?? 0, output: (u.total_tokens ?? 0) - (u.prompt_tokens ?? 0) } : undefined,
  };
}

const IMAGE_PROMPT = "Parse ALL items from this receipt image. Extract every single line item with quantities, prices, store name, date, and totals.";

// ─── IMAGE DETECTION ──────────────────────────────────────────────
function isImageFile(bytes: Uint8Array, filePath: string): boolean {
  // Check magic bytes: JPEG (FF D8), PNG (89 50 4E 47)
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xD8) return true;
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return true;
  // Fallback: check file extension
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  return ["jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "bmp"].includes(ext);
}

function getImageMimeType(bytes: Uint8Array, filePath: string): string {
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xD8) return "image/jpeg";
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return "image/png";
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  const mimeMap: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    webp: "image/webp", gif: "image/gif", bmp: "image/bmp",
    heic: "image/heic", heif: "image/heif",
  };
  return mimeMap[ext] || "image/jpeg";
}

// Base64 encode bytes
function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 32768;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

// ─── IMAGE PARSING WITH USER'S AI PROVIDER (VISION) ──────────────
async function parseImageWithUserProvider(
  imageBytes: Uint8Array,
  filePath: string,
  provider: string,
  apiKey: string,
  model: string
): Promise<any> {
  const mimeType = getImageMimeType(imageBytes, filePath);
  const base64Data = bytesToBase64(imageBytes);
  const userPrompt = "Parse ALL items from this receipt image. Extract every single line item with quantities, prices, store name, date, and totals.";

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 16384,
        system: SYSTEM_PROMPT,
        tools: [{
          name: "extract_receipt",
          description: EXTRACT_TOOL.function.description,
          input_schema: EXTRACT_TOOL.function.parameters,
        }],
        tool_choice: { type: "tool", name: "extract_receipt" },
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mimeType, data: base64Data } },
            { type: "text", text: userPrompt },
          ],
        }],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const toolUse = result.content?.find((c: any) => c.type === "tool_use");
    if (!toolUse) throw new Error("AI did not return structured data");
    return toolUse.input;
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 16384,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64Data}` } },
              { type: "text", text: userPrompt },
            ],
          },
        ],
        tools: [EXTRACT_TOOL],
        tool_choice: { type: "function", function: { name: "extract_receipt" } },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const toolCall = result.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("AI did not return structured data");
    return parseToolCallResult(toolCall);
  }

  if (provider === "google") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              { text: userPrompt },
            ],
          }],
          tools: [{
            functionDeclarations: [{
              name: "extract_receipt",
              description: EXTRACT_TOOL.function.description,
              parameters: EXTRACT_TOOL.function.parameters,
            }],
          }],
          toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["extract_receipt"] } },
          generationConfig: { maxOutputTokens: 16384 },
        }),
      }
    );
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI_ERROR:${res.status}:${t}`);
    }
    const result = await res.json();
    const fc = result.candidates?.[0]?.content?.parts?.find((p: any) => p.functionCall);
    if (!fc) throw new Error("AI did not return structured data");
    return fc.functionCall.args;
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// Fuzzy match: check if two product names are similar enough to be the same SKU
function fuzzyMatchSku(name1: string, name2: string): boolean {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
  const n1 = normalize(name1);
  const n2 = normalize(name2);
  if (n1 === n2) return true;
  if (n1.includes(n2) || n2.includes(n1)) return true;
  
  const words1 = new Set(n1.split(" ").filter(w => w.length > 1));
  const words2 = new Set(n2.split(" ").filter(w => w.length > 1));
  if (words1.size === 0 || words2.size === 0) return false;
  
  let overlap = 0;
  for (const w of words1) { if (words2.has(w)) overlap++; }
  const smaller = Math.min(words1.size, words2.size);
  return smaller > 0 && (overlap / smaller) >= 0.8;
}

// Normalize raw names using the user's AI
async function normalizeNamesWithAI(
  rawNames: string[],
  provider: string,
  apiKey: string,
  model: string,
  existingSkuNames: string[],
  onUsage?: (usage?: TokenUsage) => void
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (rawNames.length === 0) return result;

  const systemPrompt = buildNormalizeSystem(existingSkuNames);
  const prompt = `Normalize these raw receipt product names:\n${rawNames.map((n, i) => `${i + 1}. "${n}"`).join("\n")}`;

  try {
    if (provider === "lovable") {
      const { result: named, usage } = await callBuiltInAI(apiKey, model, systemPrompt, prompt, NORMALIZE_TOOL, 4096);
      onUsage?.(usage);
      for (const n of named?.names || []) result.set(n.raw_name.toLowerCase(), n.normalized_name);
    } else if (provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          system: systemPrompt,
          tools: [{
            name: "normalize_names",
            description: NORMALIZE_TOOL.function.description,
            input_schema: NORMALIZE_TOOL.function.parameters,
          }],
          tool_choice: { type: "tool", name: "normalize_names" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) { console.error("Normalize AI error:", await res.text()); return result; }
      const data = await res.json();
      const toolUse = data.content?.find((c: any) => c.type === "tool_use");
      if (toolUse?.input?.names) {
        for (const n of toolUse.input.names) {
          result.set(n.raw_name.toLowerCase(), n.normalized_name);
        }
      }
    } else if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt },
          ],
          tools: [NORMALIZE_TOOL],
          tool_choice: { type: "function", function: { name: "normalize_names" } },
        }),
      });
      if (!res.ok) { console.error("Normalize AI error:", await res.text()); return result; }
      const data = await res.json();
      const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
      if (toolCall) {
        const parsed = parseToolCallResult(toolCall);
        if (parsed?.names) {
          for (const n of parsed.names) {
            result.set(n.raw_name.toLowerCase(), n.normalized_name);
          }
        }
      }
    } else if (provider === "google") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{
              functionDeclarations: [{
                name: "normalize_names",
                description: NORMALIZE_TOOL.function.description,
                parameters: NORMALIZE_TOOL.function.parameters,
              }],
            }],
            toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["normalize_names"] } },
            generationConfig: { maxOutputTokens: 4096 },
          }),
        }
      );
      if (!res.ok) { console.error("Normalize AI error:", await res.text()); return result; }
      const data = await res.json();
      const fc = data.candidates?.[0]?.content?.parts?.find((p: any) => p.functionCall);
      if (fc?.functionCall?.args?.names) {
        for (const n of fc.functionCall.args.names) {
          result.set(n.raw_name.toLowerCase(), n.normalized_name);
        }
      }
    }
  } catch (e) {
    console.error("Name normalization failed:", e);
  }

  return result;
}

// Get user's configured AI provider
async function getUserAIConfig(supabase: any, userId: string, encryptionKey: string) {
  const { data, error } = await supabase
    .from("ai_provider_settings")
    .select("provider, encrypted_api_key, model, is_default")
    .eq("user_id", userId)
    .eq("is_default", true)
    .single();

  if (error || !data) {
    const { data: any_provider } = await supabase
      .from("ai_provider_settings")
      .select("provider, encrypted_api_key, model")
      .eq("user_id", userId)
      .limit(1)
      .single();
    if (!any_provider) return null;

    const { data: decrypted } = await supabase.rpc("decrypt_ai_key", {
      encrypted_text: any_provider.encrypted_api_key,
      enc_key: encryptionKey,
    });
    return { provider: any_provider.provider, apiKey: decrypted, model: any_provider.model };
  }

  const { data: decrypted } = await supabase.rpc("decrypt_ai_key", {
    encrypted_text: data.encrypted_api_key,
    enc_key: encryptionKey,
  });
  return { provider: data.provider, apiKey: decrypted, model: data.model };
}

// The model can hand back a missing date, "2.5" of something or a price as text. Any of those would stop the save.
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v.replace(/[^0-9.-]/g, "")) : v;
  return typeof n === "number" && isFinite(n) ? n : null;
};
const count = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n >= 0.5 ? Math.round(n) : null;
};

// ─── MAIN HANDLER ─────────────────────────────────────────────────
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Set once the database has agreed to this read. It only counts if the read worked.
  let settle: (ok: boolean) => Promise<void> = async () => {};
  const res = await readReceipt(req, (fn) => { settle = fn; });
  await settle(res.ok);
  return res;
});

async function readReceipt(req: Request, onStarted: (settle: (ok: boolean) => Promise<void>) => void): Promise<Response> {
  let failReceipt: () => Promise<void> = async () => {};
  try {
    const { receipt_id, file_path, model_override } = await req.json();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const encryptionKey = Deno.env.get("AI_ENCRYPTION_KEY") || "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    // ─── AUTH: require a valid JWT and receipt ownership ───
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "").trim();
    if (!token) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (typeof receipt_id !== "string" || typeof file_path !== "string") {
      return new Response(JSON.stringify({ error: "Invalid request" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: ownedReceipt } = await supabase
      .from("receipts")
      .select("id, user_id")
      .eq("id", receipt_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!ownedReceipt) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Files must live under the caller's own storage folder
    if (!file_path.startsWith(`${user.id}/`) || file_path.split("/").includes("..")) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── PLAN AND LIMITS: 10 free receipts, then Pro ───
    const { data: turn, error: turnError } = await supabase.rpc("start_receipt_read", { p_user: user.id, p_receipt: receipt_id });
    if (turnError || !turn) {
      console.error("Could not check receipt limits:", turnError);
      await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
      return json({ error: "Receipt reading is down right now. Try again in a few minutes.", code: "ai_down" }, 503);
    }
    if (!turn.ok) {
      // Take the unread upload back out, so it doesn't sit in the list as a failed receipt.
      const { data: removed } = await supabase.from("receipts").delete()
        .eq("id", receipt_id).eq("user_id", user.id).eq("parse_status", "PENDING").select("id");
      if (removed?.length) await supabase.storage.from("receipts").remove([file_path]);
      const why = LIMIT_MESSAGES[turn.code] ?? LIMIT_MESSAGES.busy;
      return json({ error: why.error, code: turn.code, plan: turn.plan }, why.status);
    }
    onStarted(async (ok) => {
      const { error } = await supabase.rpc("finish_receipt_read", { p_read: turn.read_id, p_ok: ok });
      if (error) console.error("Could not record the receipt read:", error);
    });
    failReceipt = async () => {
      await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
    };

    // Download the PDF
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("receipts")
      .download(file_path);

    if (downloadError || !fileData) {
      console.error("Download error:", downloadError);
      await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
      return new Response(JSON.stringify({ error: "Failed to download PDF" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length > MAX_FILE_BYTES) {
      await failReceipt();
      return json({ error: "That file is over 12 MB. Take a new photo or send a smaller one. This one didn’t count.", code: "too_big" }, 413);
    }

    // Detect if file is an image or PDF
    const imageFile = isImageFile(bytes, file_path);
    console.log(`File type: ${imageFile ? "IMAGE" : "PDF"}`);

    // Get receipt user_id for AI config lookup
    const { data: receiptForAI } = await supabase
      .from("receipts")
      .select("user_id")
      .eq("id", receipt_id)
      .single();

    if (!receiptForAI) {
      return new Response(JSON.stringify({ error: "Receipt not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Accounts that had their own key before Pro existed keep using it. Everyone else gets the built-in AI.
    const builtInKey = Deno.env.get("LOVABLE_API_KEY");
    const aiConfig = turn.plan === "own_key"
      ? await getUserAIConfig(supabase, receiptForAI.user_id, encryptionKey)
      : builtInKey ? { provider: "lovable", apiKey: builtInKey, model: READ_MODEL } : null;
    let readUsage: TokenUsage | undefined;
    if (aiConfig && turn.plan === "own_key" && model_override) {
      // Strip provider prefix (e.g. "google/gemini-2.5-flash" -> "gemini-2.5-flash")
      const slashIdx = model_override.indexOf("/");
      aiConfig.model = slashIdx !== -1 ? model_override.slice(slashIdx + 1) : model_override;
    }
    let parsed: any = null;

    if (imageFile) {
      // IMAGE PATH: requires AI provider with vision capabilities
      if (!aiConfig) {
        await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
        console.error("No AI available: LOVABLE_API_KEY is missing.");
        return json({ error: "Receipt reading is down right now. Try again in a few minutes. This one didn’t count.", code: "ai_down" }, 503);
      }
      console.log(`Parsing image with AI vision (${aiConfig.provider}/${aiConfig.model})...`);
      try {
        parsed = await retryTransientAIRequest(
          "Image receipt parse",
          async () => {
            if (aiConfig.provider !== "lovable") {
              return parseImageWithUserProvider(bytes, file_path, aiConfig.provider, aiConfig.apiKey, aiConfig.model);
            }
            const url = `data:${getImageMimeType(bytes, file_path)};base64,${bytesToBase64(bytes)}`;
            const { result, usage } = await callBuiltInAI(aiConfig.apiKey, aiConfig.model, SYSTEM_PROMPT, [
              { type: "image_url", image_url: { url } },
              { type: "text", text: IMAGE_PROMPT },
            ], EXTRACT_TOOL, 16384);
            readUsage = usage;
            return result;
          },
        );
        console.log(`AI vision succeeded: ${parsed.items?.length || 0} items`);
        const outputEstimate = JSON.stringify(parsed).length;
        await logUsage(supabase, receiptForAI.user_id, "receipt_parse", aiConfig.model, bytes.length, outputEstimate, readUsage);
      } catch (aiErr: any) {
        const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
        console.error("AI vision error:", msg);
        await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
        return buildAIErrorResponse(aiConfig.provider, msg, "Image parsing failed");
      }
    } else {
      // PDF PATH: extract text first, then parse
      console.log("Phase 1: Extracting text from PDF with pdfjs...");
      let rawText: string;
      try {
        rawText = await extractPdfText(bytes);
        console.log(`Phase 1 complete: extracted ${rawText.length} chars`);
      } catch (pdfErr) {
        console.error("PDF text extraction failed:", pdfErr);
        await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
        return new Response(JSON.stringify({ error: "PDF text extraction failed. Please ensure the file is a valid PDF." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log("Phase 2: Parsing extracted text...");
      if (aiConfig) {
        console.log(`Using AI (${aiConfig.provider}/${aiConfig.model}) as primary parser...`);
        try {
          parsed = await retryTransientAIRequest(
            "PDF receipt parse",
            async () => {
              if (aiConfig.provider !== "lovable") {
                return parseWithUserProvider(rawText, aiConfig.provider, aiConfig.apiKey, aiConfig.model);
              }
              const { result, usage } = await callBuiltInAI(
                aiConfig.apiKey, aiConfig.model, SYSTEM_PROMPT, buildUserPrompt(rawText.slice(0, 60000)), EXTRACT_TOOL, 16384);
              readUsage = usage;
              return result;
            },
          );
          console.log(`AI succeeded: ${parsed.items?.length || 0} items`);
          const outputEstimate = JSON.stringify(parsed).length;
          await logUsage(supabase, receiptForAI.user_id, "receipt_parse", aiConfig.model, rawText.length + SYSTEM_PROMPT.length, outputEstimate, readUsage);
        } catch (aiErr: any) {
          const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
          console.error("AI error:", msg);

          if (isRetryableAIError(msg) || aiConfig.provider === "lovable") {
            console.warn("AI remained unavailable after retries, attempting regex fallback...");
            const fallbackParsed = parseReceiptText(rawText);
            if (fallbackParsed && fallbackParsed.items.length > 0) {
              parsed = fallbackParsed;
              console.log(`Regex fallback succeeded: ${parsed.items.length} items`);
            } else {
              await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
              return buildAIErrorResponse(aiConfig.provider, msg, "Parsing failed");
            }
          } else {
            await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
            return buildAIErrorResponse(aiConfig.provider, msg, "Parsing failed");
          }
        }
      } else {
        console.log("No AI provider configured, falling back to regex parser...");
        parsed = parseReceiptText(rawText);
        if (parsed && parsed.items.length > 0) {
          console.log(`Regex parser found ${parsed.items.length} items`);
        } else {
          console.log("Regex parser found 0 items");
          await supabase.from("receipts").update({ parse_status: "FAILED" }).eq("id", receipt_id);
          return json({ error: "Receipt reading is down right now. Try again in a few minutes. This one didn’t count.", code: "ai_down" }, 503);
        }
      }
    }

    // Reuse receiptForAI as receiptData (same query)
    const receiptData = receiptForAI;

    const extractedItems = (Array.isArray(parsed.items) ? parsed.items : [])
      .filter((item: any) => typeof item?.raw_name === "string" && item.raw_name.trim() && num(item.line_total) !== null)
      .map((item: any) => ({
        ...item,
        qty: count(item.qty) ?? 1,
        pack_size: count(item.pack_size),
        line_total: num(item.line_total),
        unit_cost: num(item.unit_cost),
      }));
    if (extractedItems.length === 0) {
      await failReceipt();
      return json({ error: "I couldn’t find any items on that. Try a flatter, brighter photo with the whole receipt in it. This one didn’t count.", code: "unreadable" }, 422);
    }
    const headerCount = count(parsed.item_count) ?? extractedItems.length;
    const totalQty = extractedItems.reduce((sum: number, item: any) => sum + (item.qty || 1), 0);
    console.log(`${extractedItems.length} line items, total qty ${totalQty} (header says ${headerCount})`);

    const parseStatus = (extractedItems.length >= headerCount || totalQty >= headerCount) ? "PARSED" : "PARTIAL_PARSE";
    console.log(`Final status: ${parseStatus}`);

    // Map vendor string to enum value, store original in store_location if needed
    const vendorLower = (parsed.vendor || "").toLowerCase();
    let vendorEnum: string = "other";
    if (vendorLower.includes("walmart")) vendorEnum = "walmart";
    else if (vendorLower.includes("sam")) vendorEnum = "sams";

    // Map receipt_type to enum if possible
    const rtLower = (parsed.receipt_type || "").toLowerCase();
    let receiptTypeEnum: string | null = null;
    if (rtLower.includes("scan") && rtLower.includes("go")) receiptTypeEnum = "sams_scan_and_go";
    else if (vendorEnum === "walmart" && rtLower.includes("delivery")) receiptTypeEnum = "walmart_delivery";
    else if (vendorEnum === "walmart" && rtLower.includes("store")) receiptTypeEnum = "walmart_store";

    // Stores other than Sam's and Walmart are known only by this text, so it has to start with the name:
    // "Costco Wholesale, LEWISVILLE #691". The Stats page reads the store as whatever is before the comma.
    const storeName = typeof parsed.vendor === "string" ? parsed.vendor.replace(/,/g, "").trim() : "";
    const place = typeof parsed.store_location === "string" ? parsed.store_location.trim() : "";
    const storeLocation = vendorEnum === "other" && storeName && !place.toLowerCase().startsWith(storeName.toLowerCase())
      ? [storeName, place].filter(Boolean).join(", ")
      : place || storeName || null;

    // Update receipt header
    // With no date on the receipt, the upload date it was created with stays.
    const { error: headerError } = await supabase.from("receipts").update({
      vendor: vendorEnum,
      receipt_type: receiptTypeEnum,
      ...(isDate(parsed.receipt_date) ? { receipt_date: parsed.receipt_date } : {}),
      receipt_identifier: parsed.receipt_identifier || null,
      store_location: storeLocation,
      item_count: headerCount,
      subtotal: num(parsed.subtotal),
      tax: num(parsed.tax),
      total: num(parsed.total),
    }).eq("id", receipt_id);
    if (headerError) throw new Error(`Saving the receipt failed: ${headerError.message}`);

    // Match items against SKU aliases and previously reviewed items
    const { data: aliases } = await supabase
      .from("sku_aliases")
      .select("*, skus!inner(user_id)")
      .eq("skus.user_id", receiptData.user_id);

    const { data: reviewedItems } = await supabase
      .from("receipt_items")
      .select("raw_name, sku_id, is_personal, pack_size")
      .eq("user_id", receiptData.user_id)
      .eq("needs_review", false)
      .not("sku_id", "is", null)
      .order("created_at", { ascending: false });

    const reviewedMap = new Map<string, { sku_id: string; is_personal: boolean; pack_size: number | null }>();
    const skuPackSizeMap = new Map<string, number>();
    if (reviewedItems) {
      for (const ri of reviewedItems) {
        const key = ri.raw_name.toLowerCase();
        if (!reviewedMap.has(key)) {
          reviewedMap.set(key, { sku_id: ri.sku_id!, is_personal: ri.is_personal, pack_size: ri.pack_size });
        }
        // Remember the most recent non-null pack size per SKU (rows ordered newest first)
        if (ri.sku_id && ri.pack_size && !skuPackSizeMap.has(ri.sku_id)) {
          skuPackSizeMap.set(ri.sku_id, ri.pack_size);
        }
      }
    }


    if (extractedItems.length > 0) {
      // Fetch existing SKUs for this user FIRST (needed for normalization)
      const { data: existingSkus } = await supabase
        .from("skus")
        .select("id, sku_name")
        .eq("user_id", receiptData.user_id);

      const skuByName = new Map<string, string>();
      const existingSkuNames: string[] = [];
      if (existingSkus) {
        for (const sku of existingSkus) {
          skuByName.set(sku.sku_name.toLowerCase(), sku.id);
          existingSkuNames.push(sku.sku_name);
        }
      }

      // Phase 3: Normalize names with AI if available
      const rawNamesToNormalize = extractedItems
        .map((item: any) => item.raw_name as string)
        .filter(Boolean);

      let normalizedMap = new Map<string, string>();
      let nameUsage: TokenUsage | undefined;
      const nameModel = aiConfig?.provider === "lovable" ? NAME_MODEL : aiConfig?.model ?? "";
      if (aiConfig && rawNamesToNormalize.length > 0) {
        console.log(`Phase 3: Normalizing ${rawNamesToNormalize.length} item names with AI (${existingSkuNames.length} existing SKUs as reference)...`);
        normalizedMap = await normalizeNamesWithAI(
          rawNamesToNormalize,
          aiConfig.provider,
          aiConfig.apiKey,
          nameModel,
          existingSkuNames,
          (usage) => { nameUsage = usage; }
        );
        console.log(`Normalized ${normalizedMap.size} names`);
        const normInputChars = rawNamesToNormalize.join("").length + 500;
        const normOutputChars = Array.from(normalizedMap.values()).join("").length;
        await logUsage(supabase, receiptForAI.user_id, "receipt_normalize", nameModel, normInputChars, normOutputChars, nameUsage);
      }

      // Build items, matching/creating SKUs as needed
      const itemsToInsert: any[] = [];
      const skusToCreate = new Map<string, { sku_name: string; user_id: string }>();

      for (const item of extractedItems) {
        let matchedSkuId: string | null = null;
        let matchedPackSize = item.pack_size || null;
        let matchedIsPersonal = false;
        let needsReview = true;
        let aliasPackOverride = false;

        // 1. Check aliases
        if (aliases) {
          for (const alias of aliases) {
            if (alias.vendor === parsed.vendor) {
              const pattern = alias.raw_name_pattern.toLowerCase();
              const rawName = item.raw_name.toLowerCase();
              if (rawName.includes(pattern) || pattern.includes(rawName)) {
                matchedSkuId = alias.sku_id;
                if (alias.pack_size_override) {
                  matchedPackSize = alias.pack_size_override;
                  aliasPackOverride = true;
                }
                needsReview = false;
                break;
              }
            }
          }
        }


        // 2. Check previously reviewed items
        if (needsReview) {
          const prev = reviewedMap.get(item.raw_name.toLowerCase());
          if (prev) {
            matchedSkuId = prev.sku_id;
            matchedIsPersonal = prev.is_personal;
            if (prev.pack_size) matchedPackSize = prev.pack_size;
            needsReview = false;
          }
        }

        // 3. Get normalized name and try to match existing SKU
        const normalizedName = normalizedMap.get(item.raw_name.toLowerCase()) || item.normalized_name || null;

        if (needsReview && normalizedName) {
          // Exact match first
          let existingSkuId = skuByName.get(normalizedName.toLowerCase());
          
          // Fuzzy match fallback
          if (!existingSkuId && existingSkus) {
            for (const sku of existingSkus) {
              if (fuzzyMatchSku(normalizedName, sku.sku_name)) {
                existingSkuId = sku.id;
                console.log(`Fuzzy matched "${normalizedName}" → "${sku.sku_name}"`);
                break;
              }
            }
          }
          
          if (existingSkuId) {
            matchedSkuId = existingSkuId;
            needsReview = false;
          } else {
            // Queue SKU creation with normalized name
            const key = normalizedName.toLowerCase();
            if (!skusToCreate.has(key)) {
              skusToCreate.set(key, {
                sku_name: normalizedName,
                user_id: receiptData.user_id,
              });
            }
          }
        }

        // 4. Remembered pack size for this SKU always beats a fresh guess
        // (but never overrides an explicit alias pack_size_override)
        let finalUnitCost = item.unit_cost ?? null;
        if (matchedSkuId && !aliasPackOverride) {
          const remembered = skuPackSizeMap.get(matchedSkuId);
          if (remembered && remembered !== matchedPackSize) {
            console.log(
              `Pack size memory: "${item.raw_name}" guessed=${matchedPackSize ?? "none"} remembered=${remembered}`
            );
            matchedPackSize = remembered;
            const qty = item.qty || 1;
            const divisor = qty * remembered;
            if (divisor > 0 && typeof item.line_total === "number") {
              finalUnitCost = Math.round((item.line_total / divisor) * 100) / 100;
            }
          }
        }

        itemsToInsert.push({
          receipt_id,
          user_id: receiptData.user_id,
          sku_id: matchedSkuId,
          raw_name: item.raw_name,
          normalized_name: normalizedName,
          qty: item.qty || 1,
          pack_size: matchedPackSize,
          pack_size_uom: item.pack_size_uom || null,
          unit_cost: finalUnitCost || null,

          line_total: item.line_total,
          is_personal: matchedIsPersonal,
          needs_review: needsReview,
        });
      }

      // Create new SKUs for unmatched items with normalized names
      if (skusToCreate.size > 0) {
        const skuRows = Array.from(skusToCreate.values());
        console.log(`Creating ${skuRows.length} new SKUs...`);
        const { data: newSkus } = await supabase
          .from("skus")
          .insert(skuRows)
          .select("id, sku_name");

        if (newSkus) {
          const newSkuMap = new Map<string, string>();
          for (const sku of newSkus) {
            newSkuMap.set(sku.sku_name.toLowerCase(), sku.id);
          }
          // Link items to newly created SKUs
          for (const item of itemsToInsert) {
            if (!item.sku_id && item.normalized_name) {
              const skuId = newSkuMap.get(item.normalized_name.toLowerCase());
              if (skuId) {
                item.sku_id = skuId;
                item.needs_review = false;
              }
            }
          }
        }
      }

      const { error: itemsError } = await supabase.from("receipt_items").insert(itemsToInsert);
      if (itemsError) throw new Error(`Saving the items failed: ${itemsError.message}`);
    }

    // Marked finished last, because the app shows the receipt as soon as this changes.
    await supabase.from("receipts").update({ parse_status: parseStatus }).eq("id", receipt_id);

    return new Response(JSON.stringify({ success: true, parse_status: parseStatus }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("parse-receipt error:", e);
    await failReceipt();
    return json({ error: "Something went wrong saving that receipt. Try it again. This one didn’t count.", code: "error" }, 500);
  }
}
