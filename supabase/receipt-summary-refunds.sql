DROP INDEX public.receipts_user_file_hash_unique;
CREATE UNIQUE INDEX receipts_user_file_hash_unique ON public.receipts(user_id,file_hash) WHERE file_hash IS NOT NULL AND parse_status <> 'FAILED';
CREATE OR REPLACE FUNCTION public.receipt_cost_summary(p_start date DEFAULT NULL, p_end date DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH c AS (
 SELECT * FROM receipt_item_costs WHERE user_id=auth.uid() AND NOT is_personal AND line_kind IN ('product','refund')
 AND (p_start IS NULL OR receipt_date>=p_start) AND (p_end IS NULL OR receipt_date<=p_end)
), sales AS (
 SELECT COALESCE(SUM(cash_amount+credit_amount),0) revenue FROM machine_sales WHERE user_id=auth.uid()
 AND (p_start IS NULL OR date>=p_start) AND (p_end IS NULL OR date<=p_end)
), metrics AS (
 SELECT COALESCE(SUM(cost_total),0) spend, COALESCE(SUM(units),0) units,
 SUM(cost_total) FILTER (WHERE units IS NOT NULL) / NULLIF(SUM(units),0) avg_cost,
 COUNT(*) FILTER (WHERE units IS NULL) unknown_lines, COUNT(*) FILTER (WHERE unverified) unverified_lines,
 COUNT(*) n FROM c
), latest AS (
 SELECT DISTINCT ON(sku_id) sku_id,cost_per_unit last_cost,receipt_date last_date
 FROM c WHERE units IS NOT NULL ORDER BY sku_id,receipt_date DESC,created_at DESC,id DESC
), products AS (
 SELECT c.sku_id,MAX(c.sku_name) sku_name, MAX(c.sell_price) sell_price,
 COALESCE(SUM(c.units),0) total_units, COALESCE(SUM(c.cost_total),0) total_spend,
 SUM(c.cost_total) FILTER(WHERE c.units IS NOT NULL)/NULLIF(SUM(c.units),0) avg_unit_cost,
 COUNT(*) FILTER(WHERE c.units IS NULL) unknown_lines,
 COUNT(*) FILTER(WHERE c.unverified) unverified_lines,
 MAX(l.last_cost) last_cost, MAX(l.last_date) last_date
 FROM c LEFT JOIN latest l ON l.sku_id=c.sku_id WHERE c.sku_id IS NOT NULL AND c.line_kind='product'
 GROUP BY c.sku_id
), stores AS (
 SELECT COALESCE(NULLIF(store_location,''),vendor::text) store, SUM(cost_total) total FROM c GROUP BY 1
)
SELECT jsonb_build_object('metrics',jsonb_build_object(
 'total_spend',m.spend,'total_revenue',s.revenue,'total_profit',s.revenue-m.spend,
 'avg_unit_cost',m.avg_cost,'total_units',m.units,'unknown_lines',m.unknown_lines,'unverified_lines',m.unverified_lines,'line_count',m.n),
 'skus',COALESCE((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('profit_per_unit',p.sell_price-p.avg_unit_cost) ORDER BY p.total_units DESC,p.sku_id) FROM products p),'[]'::jsonb),
 'stores',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.total DESC,t.store) FROM stores t),'[]'::jsonb))
FROM metrics m CROSS JOIN sales s;
$$;
REVOKE EXECUTE ON FUNCTION public.receipt_cost_summary(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.receipt_cost_summary(date,date) TO authenticated,service_role;