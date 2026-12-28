// Turns the app's price name into the id Paddle's checkout needs. That id differs between test and live.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { gatewayFetch } from '../_shared/paddle.ts';

const Body = z.object({
  priceId: z.literal('vendingtrackr_pro_monthly'),
  environment: z.enum(['sandbox', 'live']),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { priceId, environment } = parsed.data;

  try {
    const response = await gatewayFetch(environment, `/prices?external_id=${encodeURIComponent(priceId)}`);
    const data = await response.json();
    if (!data.data?.length) return json({ error: 'Price not found' }, 404);
    return json({ paddleId: data.data[0].id });
  } catch (e) {
    console.error('get-paddle-price failed:', e);
    return json({ error: 'Could not look up the price' }, 500);
  }
});
