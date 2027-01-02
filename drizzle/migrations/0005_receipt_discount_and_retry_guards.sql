ALTER TABLE public.receipts ADD COLUMN discount_total numeric, ADD COLUMN file_hash text;
CREATE UNIQUE INDEX receipts_user_file_hash_unique ON public.receipts(user_id, file_hash) WHERE file_hash IS NOT NULL;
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
  CASE WHEN c.line_kind = 'product' THEN c.line_total + c.tax_share + c.savings_share END AS cost_total,
  c.units,
  CASE WHEN c.units IS NOT NULL THEN (c.line_total + c.tax_share + c.savings_share) / c.units END AS cost_per_unit,
  (c.pack_source IS NULL OR c.pack_source <> 'operator' OR c.needs_review) AS unverified
FROM costed c;


CREATE OR REPLACE FUNCTION public.start_receipt_read(p_user uuid, p_receipt uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_plan text;
  v_max jsonb := receipt_limits();
  v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('receipt_read:' || p_user::text, 0));
  IF EXISTS (SELECT 1 FROM receipt_reads WHERE user_id = p_user AND receipt_id = p_receipt
             AND (status = 'done' OR (status = 'started' AND created_at > now() - interval '10 minutes')))
     OR EXISTS (SELECT 1 FROM receipt_items WHERE receipt_id = p_receipt AND user_id = p_user) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'already_read');
  END IF;
  v_plan := plan_for(p_user);

  IF v_plan = 'free' AND receipts_used(p_user, '-infinity') >= (v_max->>'free_receipts')::int THEN
    RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'free_used');
  END IF;

  IF (SELECT count(*) FROM receipt_reads WHERE user_id = p_user AND created_at > now() - interval '1 minute')
     >= (v_max->>'per_minute')::int THEN
    RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'too_fast');
  END IF;

  IF v_plan = 'free' THEN
    IF (SELECT count(*) FROM receipt_reads WHERE user_id = p_user AND created_at > now() - interval '1 day')
       >= (v_max->>'free_tries_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'day_limit');
    END IF;
    IF (SELECT count(*) FROM receipt_reads WHERE plan = 'free' AND created_at > now() - interval '1 day')
       >= (v_max->>'free_site_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'busy');
    END IF;
  ELSIF v_plan = 'pro' THEN
    IF (SELECT count(*) FROM receipt_reads WHERE user_id = p_user AND created_at > now() - interval '1 day')
       >= (v_max->>'pro_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'day_limit');
    END IF;
    IF receipts_used(p_user, date_trunc('month', now())) >= (v_max->>'pro_per_month')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'month_limit');
    END IF;
  END IF;

  INSERT INTO receipt_reads (user_id, receipt_id, plan) VALUES (p_user, p_receipt, v_plan) RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok', true, 'plan', v_plan, 'read_id', v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.start_receipt_read(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_receipt_read(uuid, uuid) TO service_role;
