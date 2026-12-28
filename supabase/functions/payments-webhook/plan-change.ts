// Works out what a Paddle subscription event means for someone's plan. No imports, so it can be unit tested.

export const PRO_PRICE_ID = 'vendingtrackr_pro_monthly';

export const SUBSCRIPTION_EVENTS = [
  'subscription.created',
  'subscription.activated',
  'subscription.updated',
  'subscription.past_due',
  'subscription.paused',
  'subscription.canceled',
  'subscription.resumed',
];

/** The arguments of the database function set_pro_from_billing(). */
export interface PlanChange {
  p_user: string;
  p_env: 'test' | 'live';
  p_subscription: string;
  p_customer: string | null;
  p_active: boolean;
  p_until: string | null;
  p_event_at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (v: unknown): string | null =>
  v instanceof Date ? v.toISOString() : typeof v === 'string' && v ? v : null;

/**
 * `event` is a verified event as the Paddle SDK hands it over (camelCase).
 * `env` comes from which signing secret verified it, never from the event itself.
 */
// deno-lint-ignore no-explicit-any
export function planChangeFor(event: any, env: 'sandbox' | 'live'): { change: PlanChange } | { ignored: string } {
  if (!SUBSCRIPTION_EVENTS.includes(event?.eventType)) return { ignored: `event ${event?.eventType}` };
  const sub = event.data ?? {};

  // deno-lint-ignore no-explicit-any
  const isPro = (sub.items ?? []).some((i: any) => i?.price?.importMeta?.externalId === PRO_PRICE_ID);
  if (!isPro) return { ignored: 'not the VendingTrackr Pro price' };

  const user = sub.customData?.userId;
  if (typeof user !== 'string' || !UUID.test(user)) return { ignored: 'no user id on the subscription' };

  const status = event.eventType === 'subscription.canceled' ? 'canceled' : sub.status;
  let active: boolean;
  // Set to cancel at period end is still 'active' here; it only ends when Paddle sends 'canceled'.
  if (status === 'active' || status === 'trialing' || status === 'past_due') active = true;
  else if (status === 'paused' || status === 'canceled') active = false;
  else return { ignored: `status ${status}` };

  const eventAt = iso(event.occurredAt);
  if (!sub.id || !eventAt) return { ignored: 'no subscription id or event time' };

  return {
    change: {
      p_user: user,
      p_env: env === 'sandbox' ? 'test' : 'live',
      p_subscription: sub.id,
      p_customer: sub.customerId ?? null,
      p_active: active,
      p_until: iso(sub.currentBillingPeriod?.endsAt) ?? iso(sub.nextBilledAt),
      p_event_at: eventAt,
    },
  };
}
