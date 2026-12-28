// Paddle tells us here when a subscription starts, changes or ends.
// The only thing this does to anyone's plan is call set_pro_from_billing().
import { createClient } from 'npm:@supabase/supabase-js@2';
import { verifyWebhook, type PaddleEnv } from '../_shared/paddle.ts';
import { planChangeFor } from './plan-change.ts';

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Paddle calls a separate address for test and for live. Each has its own signing secret,
  // so an event only passes the check for the environment it really came from.
  const envParam = new URL(req.url).searchParams.get('env');
  if (envParam !== 'sandbox' && envParam !== 'live') return json({ error: 'Unknown environment' }, 400);
  const env: PaddleEnv = envParam;

  let event;
  try {
    event = await verifyWebhook(req, env);
  } catch (e) {
    console.warn('Refused a webhook call:', e instanceof Error ? e.message : e);
    return json({ error: 'Invalid signature' }, 401);
  }

  const result = planChangeFor(event, env);
  if ('ignored' in result) {
    console.log(`Ignored ${event.eventType} (${event.eventId}): ${result.ignored}`);
    return json({ received: true, result: 'ignored' }, 200);
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await supabase.rpc('set_pro_from_billing', result.change);
  if (error) {
    // Not 2xx, so Paddle sends it again later.
    console.error(`set_pro_from_billing failed for ${event.eventType} (${event.eventId}):`, error.message);
    return json({ error: 'Could not update the plan' }, 500);
  }
  console.log(`${event.eventType} (${event.eventId}) for ${result.change.p_subscription}: ${data}`);
  return json({ received: true, result: data }, 200);
});
