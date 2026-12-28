-- Free accounts get 3 receipts, then Pro. Everything here is written by the server only:
-- people can see their own rows but can't change them.

CREATE TABLE public.account_plans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  -- NULL means Pro doesn't run out (the owner, or someone given Pro).
  pro_until timestamptz,
  -- Accounts that were already using their own AI key before Pro existed. They keep it, with no receipt limit.
  own_key boolean NOT NULL DEFAULT false,
  -- Test cards only unlock Pro for accounts marked as testers. The preview and the live site share this database.
  tester boolean NOT NULL DEFAULT false,
  -- Filled in by set_pro_from_billing() when a payment comes in.
  billing_env text CHECK (billing_env IN ('test', 'live')),
  billing_subscription_id text UNIQUE,
  billing_customer_id text,
  billing_event_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own plan" ON public.account_plans
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER update_account_plans_updated_at BEFORE UPDATE ON public.account_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- One row per receipt someone asked us to read. receipt_id has no foreign key on purpose:
-- deleting a receipt must not hand back a free read.
CREATE TABLE public.receipt_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receipt_id uuid NOT NULL,
  plan text NOT NULL CHECK (plan IN ('free', 'pro', 'own_key')),
  status text NOT NULL DEFAULT 'started' CHECK (status IN ('started', 'done', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.receipt_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own receipt reads" ON public.receipt_reads
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_receipt_reads_user_created ON public.receipt_reads (user_id, created_at DESC);
CREATE INDEX idx_receipt_reads_free_created ON public.receipt_reads (created_at DESC) WHERE plan = 'free';

REVOKE ALL ON public.account_plans, public.receipt_reads FROM anon, authenticated;
GRANT SELECT ON public.account_plans, public.receipt_reads TO authenticated;
GRANT ALL ON public.account_plans, public.receipt_reads TO service_role;

-- Everyone who already saved an AI key keeps using it.
INSERT INTO public.account_plans (user_id, own_key)
SELECT DISTINCT s.user_id, true
FROM public.ai_provider_settings s JOIN auth.users u ON u.id = s.user_id
ON CONFLICT (user_id) DO UPDATE SET own_key = true;

-- 'own_key', 'pro' or 'free'
CREATE OR REPLACE FUNCTION public.plan_for(p_user uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN a.own_key AND EXISTS (SELECT 1 FROM ai_provider_settings s WHERE s.user_id = p_user) THEN 'own_key'
    WHEN a.plan = 'pro' AND (a.pro_until IS NULL OR a.pro_until > now()) THEN 'pro'
    ELSE 'free'
  END
  FROM (SELECT 1) one LEFT JOIN account_plans a ON a.user_id = p_user;
$$;

-- The one way a payment changes someone's plan. Called by the payment webhook after it has checked the signature.
-- p_active: the subscription still entitles them to Pro. p_until: the end of the period they've paid for.
CREATE OR REPLACE FUNCTION public.set_pro_from_billing(
  p_user uuid, p_env text, p_subscription text, p_customer text, p_active boolean, p_until timestamptz, p_event_at timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a account_plans;
BEGIN
  IF p_env NOT IN ('test', 'live') OR p_subscription IS NULL OR p_event_at IS NULL OR (p_active AND p_until IS NULL) THEN
    RAISE EXCEPTION 'set_pro_from_billing: missing or bad values';
  END IF;
  INSERT INTO account_plans (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO a FROM account_plans WHERE user_id = p_user FOR UPDATE;

  IF p_env = 'test' AND NOT a.tester THEN RETURN 'ignored: test payment on a real account'; END IF;
  -- Events can arrive late or out of order.
  IF a.billing_subscription_id = p_subscription AND a.billing_event_at > p_event_at THEN RETURN 'ignored: older event'; END IF;
  -- An old subscription ending must not switch off a newer one.
  IF a.billing_subscription_id IS DISTINCT FROM p_subscription AND NOT p_active THEN RETURN 'ignored: not the current subscription'; END IF;

  UPDATE account_plans SET
    plan = CASE WHEN p_active THEN 'pro' ELSE 'free' END,
    -- 3 spare days, so a slow renewal doesn't lock out someone who is paying.
    pro_until = CASE WHEN p_active THEN p_until + interval '3 days' END,
    billing_env = p_env,
    billing_subscription_id = p_subscription,
    billing_customer_id = COALESCE(p_customer, billing_customer_id),
    billing_event_at = p_event_at
  WHERE user_id = p_user;
  RETURN 'updated';
END;
$$;

-- Limits live here and nowhere else. The app reads them through my_receipt_plan().
CREATE OR REPLACE FUNCTION public.receipt_limits()
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'free_receipts', 3,        -- ever
    'free_tries_per_day', 10,  -- failed photos don't use up a free receipt, so tries are capped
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

-- A read that never finished stops counting after 10 minutes.
CREATE OR REPLACE FUNCTION public.receipts_used(p_user uuid, p_since timestamptz)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM receipt_reads
  WHERE user_id = p_user AND created_at >= p_since AND plan <> 'own_key'
    AND (status = 'done' OR (status = 'started' AND created_at > now() - interval '10 minutes'));
$$;

-- Asks for permission to read one receipt. The lock stops several uploads at once from sharing the last one.
CREATE OR REPLACE FUNCTION public.start_receipt_read(p_user uuid, p_receipt uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_plan text;
  v_max jsonb := receipt_limits();
  v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('receipt_read:' || p_user::text, 0));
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

CREATE OR REPLACE FUNCTION public.finish_receipt_read(p_read uuid, p_ok boolean)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE receipt_reads SET status = CASE WHEN p_ok THEN 'done' ELSE 'failed' END WHERE id = p_read AND status = 'started';
$$;

-- Chip questions and spreadsheet imports, which also spend AI credits.
CREATE TABLE public.ai_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('chip', 'csv')),
  plan text NOT NULL CHECK (plan IN ('free', 'pro', 'own_key')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_uses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own AI use" ON public.ai_uses
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_ai_uses_user_kind_created ON public.ai_uses (user_id, kind, created_at DESC);
CREATE INDEX idx_ai_uses_free_chip_created ON public.ai_uses (created_at DESC) WHERE plan = 'free' AND kind = 'chip';
REVOKE ALL ON public.ai_uses FROM anon, authenticated;
GRANT SELECT ON public.ai_uses TO authenticated;
GRANT ALL ON public.ai_uses TO service_role;

CREATE OR REPLACE FUNCTION public.start_ai_use(p_user uuid, p_kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_plan text;
  v_max jsonb := receipt_limits();
  v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('ai_use:' || p_user::text, 0));
  v_plan := plan_for(p_user);

  IF p_kind = 'csv' THEN
    IF (SELECT count(*) FROM ai_uses WHERE user_id = p_user AND kind = 'csv' AND created_at > now() - interval '1 day')
       >= (v_max->>'csv_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'day_limit');
    END IF;
  ELSE
    IF v_plan <> 'own_key' AND
       (SELECT count(*) FROM ai_uses WHERE user_id = p_user AND kind = 'chip' AND plan <> 'own_key' AND created_at >= date_trunc('month', now()))
       >= (v_max->>(v_plan || '_chip_per_month'))::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'month_limit');
    END IF;
    IF (SELECT count(*) FROM ai_uses WHERE user_id = p_user AND kind = 'chip' AND created_at > now() - interval '1 minute')
       >= (v_max->>'per_minute')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'too_fast');
    END IF;
    IF v_plan <> 'own_key' AND
       (SELECT count(*) FROM ai_uses WHERE user_id = p_user AND kind = 'chip' AND created_at > now() - interval '1 day')
       >= (v_max->>'chip_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'day_limit');
    END IF;
    IF v_plan = 'free' AND
       (SELECT count(*) FROM ai_uses WHERE plan = 'free' AND kind = 'chip' AND created_at > now() - interval '1 day')
       >= (v_max->>'free_chip_site_per_day')::int THEN
      RETURN jsonb_build_object('ok', false, 'plan', v_plan, 'code', 'busy');
    END IF;
  END IF;

  INSERT INTO ai_uses (user_id, kind, plan) VALUES (p_user, p_kind, v_plan) RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok', true, 'plan', v_plan, 'use_id', v_id);
END;
$$;

-- What the app shows the signed-in person about their own account.
CREATE OR REPLACE FUNCTION public.my_receipt_plan()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'plan', p.plan,
    'used', CASE p.plan
      WHEN 'free' THEN receipts_used(auth.uid(), '-infinity')
      ELSE receipts_used(auth.uid(), date_trunc('month', now())) END,
    'limit', CASE p.plan
      WHEN 'free' THEN (receipt_limits()->>'free_receipts')::int
      WHEN 'pro' THEN (receipt_limits()->>'pro_per_month')::int END,
    -- true when there's a subscription to manage, so not for someone who was given Pro
    'has_billing', COALESCE((SELECT billing_subscription_id IS NOT NULL FROM account_plans WHERE user_id = auth.uid()), false),
    'chip_used', (SELECT count(*) FROM ai_uses WHERE user_id = auth.uid() AND kind = 'chip' AND plan <> 'own_key'
      AND created_at >= date_trunc('month', now())),
    'chip_limit', (receipt_limits()->>(p.plan || '_chip_per_month'))::int,
    -- true even after they disconnect the key, so they can add it back
    'may_use_own_key', COALESCE((SELECT own_key FROM account_plans WHERE user_id = auth.uid()), false)
  )
  FROM (SELECT plan_for(auth.uid()) AS plan) p
  WHERE auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.plan_for(uuid), public.receipt_limits(), public.receipts_used(uuid, timestamptz),
  public.start_receipt_read(uuid, uuid), public.finish_receipt_read(uuid, boolean),
  public.start_ai_use(uuid, text), public.my_receipt_plan(),
  public.set_pro_from_billing(uuid, text, text, text, boolean, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_for(uuid), public.receipt_limits(), public.receipts_used(uuid, timestamptz),
  public.start_receipt_read(uuid, uuid), public.finish_receipt_read(uuid, boolean),
  public.start_ai_use(uuid, text),
  public.set_pro_from_billing(uuid, text, text, text, boolean, timestamptz, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.my_receipt_plan() TO authenticated, service_role;
