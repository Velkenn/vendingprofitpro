import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { checkoutReady, LIVE_PAYMENTS_OPEN, PRO } from "@/lib/pro";
import { planChangeFor } from "../../supabase/functions/payments-webhook/plan-change";

const USER = "11111111-2222-3333-4444-555555555555";
const event = (eventType: string, status: string, over: Record<string, unknown> = {}) => ({
  eventType,
  occurredAt: "2026-12-28T22:00:00Z",
  data: {
    id: "sub_1",
    customerId: "ctm_1",
    status,
    customData: { userId: USER },
    currentBillingPeriod: { endsAt: "2027-01-28T22:00:00Z" },
    items: [{ price: { importMeta: { externalId: "vendingtrackr_pro_monthly" } } }],
    ...over,
  },
});
const active = (e: unknown, env: "sandbox" | "live" = "sandbox") => {
  const r = planChangeFor(e, env);
  return "change" in r ? r.change.p_active : r.ignored;
};

describe("checkout on the published site", () => {
  it("is on with a test token and off with a live token until live payments are opened", () => {
    expect(checkoutReady("test_abc", false)).toBe(true);
    expect(checkoutReady("live_abc", false)).toBe(false);
    expect(checkoutReady("live_abc", true)).toBe(true);
    expect(checkoutReady(undefined, true)).toBe(false);
  });
  it("live payments are open", () => {
    expect(LIVE_PAYMENTS_OPEN).toBe(true);
  });
});

describe("what a subscription event does to the plan", () => {
  it("active, trialing and past_due keep Pro", () => {
    expect(active(event("subscription.created", "active"))).toBe(true);
    expect(active(event("subscription.updated", "trialing"))).toBe(true);
    expect(active(event("subscription.past_due", "past_due"))).toBe(true);
    expect(active(event("subscription.resumed", "active"))).toBe(true);
  });
  it("paused and canceled end Pro", () => {
    expect(active(event("subscription.paused", "paused"))).toBe(false);
    expect(active(event("subscription.canceled", "canceled", { currentBillingPeriod: null }))).toBe(false);
  });
  it("set to cancel at period end is still active", () => {
    expect(active(event("subscription.updated", "active", { scheduledChange: { action: "cancel" } }))).toBe(true);
  });
  it("passes the period end, the event time and test/live from the endpoint", () => {
    const r = planChangeFor(event("subscription.activated", "active"), "live");
    expect(r).toEqual({
      change: {
        p_user: USER, p_env: "live", p_subscription: "sub_1", p_customer: "ctm_1", p_active: true,
        p_until: "2027-01-28T22:00:00Z", p_event_at: "2026-12-28T22:00:00Z",
      },
    });
    const t = planChangeFor(event("subscription.activated", "active"), "sandbox");
    expect("change" in t && t.change.p_env).toBe("test");
  });
  it("ignores other prices, other events and subscriptions with no user", () => {
    const other = [{ price: { importMeta: { externalId: "something_else" } } }];
    expect(active(event("subscription.created", "active", { items: other }))).toMatch(/Pro price/);
    expect(active(event("transaction.completed", "active"))).toMatch(/event/);
    expect(active(event("subscription.created", "active", { customData: null }))).toMatch(/user/);
  });
});

describe("what the pages say the plans are", () => {
  it("is 10 free receipts, then $29 a month", () => {
    expect(PRO.freeReceipts).toBe(10);
    expect(PRO.price).toBe(29);
  });
});
