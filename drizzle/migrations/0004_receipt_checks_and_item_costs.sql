ALTER TABLE public.receipts
  ADD COLUMN read_method text,
  ADD COLUMN raw_result jsonb,
  ADD COLUMN items_gap numeric,
  ADD COLUMN check_reasons text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.receipt_items
  ADD COLUMN line_kind text NOT NULL DEFAULT 'product',
  ADD COLUMN pack_source text;

ALTER TABLE public.receipt_items
  ADD CONSTRAINT receipt_items_line_kind_check CHECK (line_kind IN ('product', 'discount', 'deposit', 'fee', 'refund')),
  ADD CONSTRAINT receipt_items_pack_source_check CHECK (pack_source IS NULL OR pack_source IN ('receipt', 'memory', 'alias', 'operator'));

COMMENT ON COLUMN public.receipt_items.unit_cost IS 'Pre-tax line_total / (qty * pack_size) at save time. Screens read cost_per_unit from receipt_item_costs instead.';

-- Product cost per line, worked out at read time so stored rows are never rewritten.
-- Tax is spread over product lines in proportion to their price. Savings come from itemized
-- discount lines, or when there are none, from a total lower than subtotal + tax (Sam's prints
-- savings only in the total). Deposits, fees and refunds carry no product cost.
CREATE VIEW public.receipt_item_costs WITH (security_invoker = true) AS
WITH lines AS (
  SELECT i.*,
    r.receipt_date, r.vendor, r.store_location,
    r.tax AS receipt_tax, r.subtotal AS receipt_subtotal, r.total AS receipt_total,
    s.sku_name, s.sell_price,
    SUM(i.line_total) FILTER (WHERE i.line_kind = 'product') OVER w AS product_base,
    SUM(i.line_total) FILTER (WHERE i.line_kind = 'discount') OVER w AS itemized_discounts
  FROM public.receipt_items i
  JOIN public.receipts r ON r.id = i.receipt_id
  LEFT JOIN public.skus s ON s.id = i.sku_id
  WINDOW w AS (PARTITION BY i.receipt_id)
), pools AS (
  SELECT l.*,
    COALESCE(l.receipt_tax, 0) AS tax_pool,
    CASE
      WHEN COALESCE(l.itemized_discounts, 0) <> 0 THEN l.itemized_discounts
      WHEN l.receipt_total IS NOT NULL AND l.receipt_subtotal IS NOT NULL
           AND l.receipt_total - l.receipt_subtotal - COALESCE(l.receipt_tax, 0) < -0.02
        THEN l.receipt_total - l.receipt_subtotal - COALESCE(l.receipt_tax, 0)
      ELSE 0
    END AS savings_pool
  FROM lines l
), costed AS (
  SELECT p.*,
    CASE WHEN p.line_kind = 'product' AND p.product_base > 0 THEN p.line_total * p.tax_pool / p.product_base ELSE 0 END AS tax_share,
    CASE WHEN p.line_kind = 'product' AND p.product_base > 0 THEN p.line_total * p.savings_pool / p.product_base ELSE 0 END AS savings_share,
    CASE WHEN p.line_kind = 'product' AND p.pack_size > 0 AND p.qty > 0 THEN p.qty * p.pack_size END AS units
  FROM pools p
)
SELECT
  c.id, c.receipt_id, c.user_id, c.sku_id, c.raw_name, c.normalized_name,
  c.qty, c.pack_size, c.pack_size_uom, c.pack_source, c.line_kind, c.line_total,
  c.is_personal, c.needs_review, c.created_at,
  c.receipt_date, c.vendor, c.store_location, c.sku_name, c.sell_price,
  c.tax_share, c.savings_share,
  CASE WHEN c.line_kind = 'product' THEN c.line_total + c.tax_share + c.savings_share END AS cost_total,
  c.units,
  CASE WHEN c.units IS NOT NULL THEN (c.line_total + c.tax_share + c.savings_share) / c.units END AS cost_per_unit
FROM costed c;

GRANT SELECT ON public.receipt_item_costs TO authenticated;
GRANT SELECT ON public.receipt_item_costs TO service_role;

-- "Profit if everything sells" per receipt, for the signed-in person only.
CREATE FUNCTION public.receipt_estimates()
RETURNS TABLE(receipt_id uuid, est_profit numeric, priced_lines integer, business_lines integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT c.receipt_id,
    SUM(c.sell_price * c.units - c.cost_total) FILTER (WHERE c.sell_price IS NOT NULL AND c.units IS NOT NULL),
    (COUNT(*) FILTER (WHERE c.sell_price IS NOT NULL AND c.units IS NOT NULL))::integer,
    COUNT(*)::integer
  FROM public.receipt_item_costs c
  WHERE c.line_kind = 'product' AND NOT c.is_personal AND c.user_id = auth.uid()
  GROUP BY c.receipt_id
  ORDER BY c.receipt_id;
$$;

REVOKE EXECUTE ON FUNCTION public.receipt_estimates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receipt_estimates() TO authenticated, service_role;