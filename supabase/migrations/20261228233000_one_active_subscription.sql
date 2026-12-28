-- One paying subscription per account. While the current one still gives Pro, a different one can't replace it,
-- so nobody can take over someone else's plan by paying with their user id and then cancelling.
-- Everything else in set_pro_from_billing() is unchanged.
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
  -- A second subscription waits until the first has ended. A real one may still replace a test one.
  IF a.billing_subscription_id <> p_subscription AND a.plan = 'pro' AND a.pro_until > now()
     AND NOT (a.billing_env = 'test' AND p_env = 'live') THEN
    RAISE WARNING 'set_pro_from_billing: second subscription % for an account already on Pro', p_subscription;
    RETURN 'ignored: another subscription is active';
  END IF;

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
REVOKE ALL ON FUNCTION public.set_pro_from_billing(uuid, text, text, text, boolean, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_pro_from_billing(uuid, text, text, text, boolean, timestamptz, timestamptz) TO service_role;
