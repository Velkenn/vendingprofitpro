import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type CostItem = Tables<"receipt_items"> & {
  units: number | null;
  cost_total: number | null;
  cost_per_unit: number | null;
  unverified: boolean;
  receipts: { receipt_date: string; vendor: string; store_location: string | null };
  skus: { sku_name: string; sell_price: number | null } | null;
};

/** Full, stable pagination. Continue by actual rows received, even with a lower server cap. */
export async function allRows<T>(makeQuery: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await makeQuery(rows.length);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

/** Costs are computed in Lovable Cloud, never by changing the historical receipt line. */
export async function getCostItems(userId?: string, start?: string, end?: string): Promise<CostItem[]> {
  const rows = await allRows((offset) => {
    let q = supabase.from("receipt_item_costs").select("*").order("id").range(offset, offset + 999);
    if (userId) q = q.eq("user_id", userId);
    if (start) q = q.gte("receipt_date", start);
    if (end) q = q.lte("receipt_date", end);
    return q;
  });
  return rows.filter((r) => r.line_kind === "product" || r.line_kind === "refund").map((r) => ({
    ...r,
    // Existing screen formulas now consume adjusted product cost, not pre-tax line spend.
    raw_total: Number(r.line_total),
    line_total: Number(r.cost_total ?? 0),
    unit_cost: r.cost_per_unit,
    updated_at: r.created_at,
    unverified: !!r.unverified,
    receipts: { receipt_date: r.receipt_date, vendor: r.vendor, store_location: r.store_location },
    skus: r.sku_id ? { sku_name: r.sku_name, sell_price: r.sell_price } : null,
  })) as unknown as CostItem[];
}
