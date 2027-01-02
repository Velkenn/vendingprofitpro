// Pure receipt rules shared by parse-receipt, import-csv and the app.
// No imports, so Deno, Vite and Vitest can all load this file.
// Product cost itself (tax spread, savings, deposits left out) is worked out in the
// database view receipt_item_costs, so old and new receipts follow the same rule.

export type LineKind = "product" | "discount" | "deposit" | "fee" | "refund";
export const LINE_KINDS: LineKind[] = ["product", "discount", "deposit", "fee", "refund"];

/** What kind of line this is. A negative line with no kind is a discount. */
export function lineKindOf(kind: unknown, lineTotal: number): LineKind {
  const k = typeof kind === "string" ? kind.toLowerCase().trim() : "";
  if (k === "product" && lineTotal < 0) return "refund";
  if ((LINE_KINDS as string[]).includes(k)) return k as LineKind;
  return lineTotal < 0 ? "discount" : "product";
}

/** Sellable singles on a line. Unknown pack size means unknown units, never 1. */
export function unitsOf(qty: number | null | undefined, packSize: number | null | undefined): number | null {
  if (!qty || qty <= 0 || !packSize || packSize <= 0) return null;
  return qty * packSize;
}

const cents = (n: number) => Math.round(n * 100) / 100;

// ─── Is the receipt complete? ────────────────────────────────────

/** Reasons that mean the receipt needs checking. */
export const PROBLEM_CODES = [
  "no_subtotal",
  "no_total",
  "items_dont_match_subtotal",
  "total_mismatch",
  "large_savings",
  "items_missing_by_count",
  "fallback_reader",
  "cut_off",
  "no_date",
  "possible_duplicate",
  "has_refund",
  "invalid_lines",
] as const;
/** Reasons that are only worth knowing. */
export const NOTE_CODES = ["savings_spread", "items_to_check"] as const;
export type CheckCode = (typeof PROBLEM_CODES)[number] | (typeof NOTE_CODES)[number];

export interface CheckLine { kind: LineKind; line_total: number; qty: number }
export interface CheckInput {
  lines: CheckLine[];
  subtotal: number | null;
  discountTotal?: number | null;
  tax: number | null;
  total: number | null;
  /** The item count printed on the receipt, if any */
  headerCount: number | null;
  readMethod: "ai" | "fallback" | "csv";
  cutOff: boolean;
  dateFound: boolean;
  duplicate: boolean;
  /** Lines that still need a pack size or a look */
  linesToCheck: number;
  invalidLines?: boolean;
}
export interface CheckResult {
  ok: boolean;
  reasons: CheckCode[];
  /** Lines minus printed subtotal, in dollars. Null without a subtotal. */
  itemsGap: number | null;
  /** Savings in the total that no line shows, spread over products. */
  savingsSpread: number;
}

/** Savings above this share of the subtotal are too big to spread without a look. */
export const LARGE_SAVINGS_SHARE = 0.1;
const TOLERANCE = 0.02;

export function checkReceipt(input: CheckInput): CheckResult {
  const reasons: CheckCode[] = [];
  const sum = (kinds: LineKind[]) =>
    input.lines.filter((l) => kinds.includes(l.kind)).reduce((s, l) => s + l.line_total, 0);
  const inSubtotal = sum(["product", "discount", "deposit", "refund"]);
  const fees = sum(["fee"]);
  const hasItemizedDiscount = input.lines.some((l) => l.kind === "discount");

  let itemsGap: number | null = null;
  let feesAfterSubtotal = 0;
  if (input.subtotal == null) {
    // Spreadsheets have no subtotal to compare with.
    if (input.readMethod !== "csv") reasons.push("no_subtotal");
  } else {
    // Fees print either above the subtotal (bag fee) or below it (delivery fee, tip).
    const without = cents(inSubtotal - input.subtotal);
    const withFees = cents(inSubtotal + fees - input.subtotal);
    if (Math.abs(without) <= Math.abs(withFees)) {
      itemsGap = without;
      feesAfterSubtotal = fees;
    } else {
      itemsGap = withFees;
    }
    if (Math.abs(itemsGap) > TOLERANCE) reasons.push("items_dont_match_subtotal");
  }

  let savingsSpread = 0;
  if (input.total == null) {
    reasons.push("no_total");
  } else if (input.subtotal != null) {
    const diff = cents(input.total - (input.subtotal + (input.tax ?? 0) + feesAfterSubtotal - (input.discountTotal ?? 0)));
    if (Math.abs(diff) > TOLERANCE) reasons.push("total_mismatch");
    if ((input.discountTotal ?? 0) > 0 && !hasItemizedDiscount) {
      savingsSpread = input.discountTotal!;
      reasons.push("savings_spread");
    }
  }

  const productLines = input.lines.filter((l) => l.kind === "product");
  const qtySum = productLines.reduce((s, l) => s + (l.qty || 0), 0);
  if (input.headerCount != null && input.headerCount > productLines.length && input.headerCount > qtySum) {
    reasons.push("items_missing_by_count");
  }
  if (input.readMethod === "fallback") reasons.push("fallback_reader");
  if (input.cutOff) reasons.push("cut_off");
  if (input.invalidLines) reasons.push("invalid_lines");
  if (!input.dateFound) reasons.push("no_date");
  if (input.duplicate) reasons.push("possible_duplicate");
  if (input.lines.some((l) => l.kind === "refund")) reasons.push("has_refund");
  if (input.linesToCheck > 0) reasons.push("items_to_check");

  const ok = !reasons.some((r) => (PROBLEM_CODES as readonly string[]).includes(r));
  return { ok, reasons, itemsGap, savingsSpread };
}

// ─── Pack size ───────────────────────────────────────────────────

export type PackSource = "receipt" | "memory" | "alias" | "operator";
export interface PackChoice {
  packSize: number | null;
  source: PackSource | null;
  /** The receipt says one size, an earlier purchase another */
  conflict: boolean;
  needsReview: boolean;
}

/**
 * Which pack size a new line gets.
 * A pack size the operator set on a product alias wins. Otherwise what this receipt says wins,
 * and a different remembered size sends the line to review instead of replacing it.
 * Memory only fills a pack size the receipt does not give. With neither, the line goes to review.
 */
export function choosePackSize(o: { fromReceipt: number | null; remembered: number | null; alias: number | null }): PackChoice {
  if (o.alias && o.alias > 0) return { packSize: o.alias, source: "alias", conflict: false, needsReview: false };
  const read = o.fromReceipt && o.fromReceipt > 0 ? o.fromReceipt : null;
  const mem = o.remembered && o.remembered > 0 ? o.remembered : null;
  if (read && mem && read !== mem) return { packSize: read, source: "receipt", conflict: true, needsReview: true };
  if (read) return { packSize: read, source: "receipt", conflict: false, needsReview: false };
  if (mem) return { packSize: mem, source: "memory", conflict: false, needsReview: false };
  return { packSize: null, source: null, conflict: false, needsReview: true };
}

/** A pack size printed in a product name: "24 pk.", "48 ct", "Pack of 3". Weights and volumes are not counts. */
export function packSizeFromName(name: string): number | null {
  const m = name.match(/\b(\d{1,4})\s*-?\s*(pk|pack|ct|count|cans|bottles|bars)\b\.?/i) || name.match(/\bpack\s+of\s+(\d{1,4})\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n > 0 ? n : null;
}

// ─── Product matching ────────────────────────────────────────────

const tidy = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

/**
 * "exact": same name once case and punctuation are ignored, so the line is linked.
 * "close": at least 80% of the words in the longer name are shared; linked, but sent to review.
 * One name being part of another ("Monster Energy" / "Monster Energy Zero Ultra") is not enough.
 */
export function matchNames(a: string, b: string): "exact" | "close" | "none" {
  const n1 = tidy(a);
  const n2 = tidy(b);
  if (!n1 || !n2) return "none";
  if (n1 === n2) return "exact";
  const w1 = new Set(n1.split(" ").filter((w) => w.length > 1));
  const w2 = new Set(n2.split(" ").filter((w) => w.length > 1));
  if (!w1.size || !w2.size) return "none";
  let shared = 0;
  for (const w of w1) if (w2.has(w)) shared++;
  return shared / Math.max(w1.size, w2.size) >= 0.8 ? "close" : "none";
}

// ─── Cost of a product over time ─────────────────────────────────

export interface CostRow {
  cost_total: number | null;
  units: number | null;
  receipt_date: string;
  created_at: string;
}
export interface CostSummary {
  /** Weighted average: all cost divided by all units, over lines with a known pack size */
  avgCost: number | null;
  /** Cost per unit on the most recent purchase with a known pack size */
  lastCost: number | null;
  lastDate: string | null;
  units: number;
  /** Lines left out because their pack size is unknown */
  linesWithoutUnits: number;
}

export function costSummary(rows: CostRow[]): CostSummary {
  let cost = 0;
  let units = 0;
  let linesWithoutUnits = 0;
  let last: CostRow | null = null;
  for (const r of rows) {
    if (r.cost_total == null) continue;
    if (!r.units) { linesWithoutUnits++; continue; }
    cost += Number(r.cost_total);
    units += Number(r.units);
    if (!last || r.receipt_date > last.receipt_date || (r.receipt_date === last.receipt_date && r.created_at > last.created_at)) last = r;
  }
  return {
    avgCost: units > 0 ? cost / units : null,
    lastCost: last ? Number(last.cost_total) / Number(last.units) : null,
    lastDate: last?.receipt_date ?? null,
    units,
    linesWithoutUnits,
  };
}

/** Pre-tax cost of one single, stored on the line for reference. Null when units are unknown. */
export function lineUnitCost(lineTotal: number, qty: number | null, packSize: number | null): number | null {
  const u = unitsOf(qty, packSize);
  return u ? cents(lineTotal / u) : null;
}
