-- Limits live here and nowhere else. The app reads them through my_receipt_plan().
CREATE OR REPLACE FUNCTION public.receipt_limits()
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'free_receipts', 10,       -- ever, per account; only receipts that were read successfully count
    'free_tries_per_day', 20,  -- failed photos don't use up a free receipt, so tries are capped
    'free_site_per_day', 200,  -- all free accounts together, so a wave of sign-ups can't drain AI credits
    'pro_per_month', 150,
    'pro_per_day', 40,
    'per_minute', 6,
    'free_chip_per_month', 20,
    'pro_chip_per_month', 200,
    'chip_per_day', 40,
    'free_chip_site_per_day', 500,
    'csv_per_day', 20          -- after this, imports still work but product names aren't tidied up by AI
  );
$$;