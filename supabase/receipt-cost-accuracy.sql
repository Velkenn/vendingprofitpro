CREATE FUNCTION public.receipt_product_cost(p_line numeric,p_base numeric,p_tax numeric,p_discount numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT CASE WHEN p_base>0 THEN p_line + p_line*(COALESCE(p_tax,0)+COALESCE(p_discount,0))/p_base ELSE p_line END;
$$;
REVOKE EXECUTE ON FUNCTION public.receipt_product_cost(numeric,numeric,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.receipt_product_cost(numeric,numeric,numeric,numeric) TO authenticated,service_role;
CREATE OR REPLACE VIEW public.receipt_item_costs WITH (security_invoker = true) AS
WITH lines AS (
  SELECT i.*,
    r.receipt_date, r.vendor, r.store_location,
    r.discount_total AS receipt_discount, r.tax AS receipt_tax, r.subtotal AS receipt_subtotal, r.total AS receipt_total,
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
      WHEN l.receipt_discount IS NOT NULL THEN -ABS(l.receipt_discount)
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
  CASE WHEN c.line_kind = 'product' THEN public.receipt_product_cost(c.line_total,c.product_base,c.tax_pool,c.savings_pool) WHEN c.line_kind='refund' THEN c.line_total END AS cost_total,
  c.units,
  CASE WHEN c.units IS NOT NULL THEN (c.line_total + c.tax_share + c.savings_share) / c.units END AS cost_per_unit,
  (c.pack_source IS NULL OR c.pack_source NOT IN ('operator','alias') OR c.needs_review) AS unverified
FROM costed c;

