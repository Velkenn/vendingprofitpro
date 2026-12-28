// Gives a signed-in Pro customer a link to Paddle's page for changing their card or cancelling.
// Whose page it is comes from their own account_plans row, never from what the browser sends.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { getPaddleClient } from '../_shared/paddle.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Unauthorized' }, 401);
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ error: 'Unauthorized' }, 401);

  const { data: row, error } = await supabase
    .from('account_plans')
    .select('billing_customer_id, billing_subscription_id, billing_env')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('billing-portal: could not read the plan:', error.message);
    return json({ error: 'Could not open billing' }, 500);
  }
  if (!row?.billing_customer_id || !row.billing_env) return json({ error: 'No subscription to manage' }, 404);

  try {
    const paddle = getPaddleClient(row.billing_env === 'test' ? 'sandbox' : 'live');
    const session = await paddle.customerPortalSessions.create(
      row.billing_customer_id,
      row.billing_subscription_id ? [row.billing_subscription_id] : [],
    );
    return json({ url: session.urls.general.overview });
  } catch (e) {
    console.error('billing-portal: Paddle refused:', e instanceof Error ? e.message : e);
    return json({ error: 'Could not open billing' }, 502);
  }
});
