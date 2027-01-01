import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { queryClient } from "@/lib/query-client";

/**
 * What Pro costs and includes. The limits themselves are enforced in the database (receipt_limits).
 * Free is a one-time allowance per account, not a monthly one.
 */
export const PRO = {
  price: 29,
  receiptsPerMonth: 150,
  freeReceipts: 10,
  chipPerMonth: 200,
  freeChipPerMonth: 20,
};

/**
 * Real payments on the published site. Open since Paddle approved the account on December 28, 2026.
 * Set to false to stop new purchases; the Pro screen and pricing page then say Pro isn’t open.
 */
export const LIVE_PAYMENTS_OPEN = true;

const PRO_PRICE_ID = "vendingtrackr_pro_monthly";
/** The preview is built with a test token (test_...), the published site with a live one (live_...). */
const paymentsToken: string | undefined = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN;
const paymentsEnv = paymentsToken?.startsWith("test_") ? "sandbox" : "live";

/** Test payments are always on. Live payments only once LIVE_PAYMENTS_OPEN says so. */
export function checkoutReady(token: string | undefined, livePaymentsOpen: boolean): boolean {
  if (!token) return false;
  return token.startsWith("test_") || livePaymentsOpen;
}

/** While this is false the Pro screen says Pro isn't open yet, and nothing from the payment provider is loaded. */
export const CHECKOUT_READY = checkoutReady(paymentsToken, LIVE_PAYMENTS_OPEN);

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Paddle: any;
  }
}

/** The openCheckout() call that is waiting to hear whether the overlay appeared. */
let waiting: { resolve: () => void; reject: (e: Error) => void } | null = null;
const settle = (error?: Error) => {
  const w = waiting;
  waiting = null;
  if (error) w?.reject(error);
  else w?.resolve();
};

let refreshing = false;
/** The webhook takes a moment to turn the account into Pro, so keep asking for about 20 seconds. */
async function refreshPlanUntilPro() {
  if (refreshing) return;
  refreshing = true;
  try {
    const stopAt = Date.now() + 20_000;
    for (;;) {
      await queryClient.refetchQueries({ queryKey: ["receipt-plan"] });
      const isPro = queryClient
        .getQueriesData<{ plan?: string }>({ queryKey: ["receipt-plan"] })
        .some(([, plan]) => plan?.plan === "pro");
      if (isPro) {
        toast.success(`You’re on Pro. You can read up to ${PRO.receiptsPerMonth} receipts a month.`);
        return;
      }
      if (Date.now() >= stopAt) {
        toast("Your payment went through. Pro will show up here in a minute or two.");
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  } finally {
    refreshing = false;
  }
}

function onPaddleEvent(event: { name?: string }) {
  if (event.name === "checkout.loaded") settle();
  else if (event.name === "checkout.error") settle(new Error("The payment page didn’t open."));
  else if (event.name === "checkout.closed") settle(new Error("The payment page was closed."));
  else if (event.name === "checkout.completed") {
    window.Paddle.Checkout.close();
    void refreshPlanUntilPro();
  }
}

let paddleLoading: Promise<void> | null = null;
function loadPaddle(): Promise<void> {
  if (!CHECKOUT_READY || !paymentsToken) return Promise.reject(new Error("Payments aren’t open yet."));
  paddleLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = () => {
      try {
        window.Paddle.Environment.set(paymentsEnv === "sandbox" ? "sandbox" : "production");
        window.Paddle.Initialize({ token: paymentsToken, eventCallback: onPaddleEvent });
        resolve();
      } catch (e) {
        reject(e);
      }
    };
    script.onerror = () => reject(new Error("The payment page didn’t load."));
    document.head.appendChild(script);
  }).catch((e) => {
    paddleLoading = null;
    throw e;
  });
  return paddleLoading;
}

/** Opens the payment page for the signed-in person. Rejects if nobody is signed in or it can't open. */
export async function openCheckout(): Promise<void> {
  if (!CHECKOUT_READY) throw new Error("Payments aren’t open yet.");
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error("Sign in first.");

  const [, price] = await Promise.all([
    loadPaddle(),
    supabase.functions.invoke("get-paddle-price", { body: { priceId: PRO_PRICE_ID, environment: paymentsEnv } }),
  ]);
  if (price.error || !price.data?.paddleId) throw new Error("The price couldn’t be found.");

  settle(new Error("Another payment page was opened."));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!waiting) return;
      settle(new Error("The payment page didn’t open."));
      window.Paddle.Checkout.close();
    }, 15_000);
    waiting = {
      resolve: () => { clearTimeout(timer); resolve(); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    };
    try {
      window.Paddle.Checkout.open({
        items: [{ priceId: price.data.paddleId, quantity: 1 }],
        customer: user.email ? { email: user.email } : undefined,
        // The webhook uses this to know whose plan to change.
        customData: { userId: user.id },
        settings: { displayMode: "overlay", variant: "one-page", allowLogout: false },
      });
    } catch (e) {
      settle(e instanceof Error ? e : new Error("The payment page didn’t open."));
    }
  });
}

/** Opens the page where a Pro customer can change their card or cancel. */
export async function openBillingPortal(): Promise<void> {
  if (!CHECKOUT_READY) throw new Error("Payments aren’t open yet.");
  // Opened straight away, before any waiting, or phones block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Sign in first.");
    const { data, error } = await supabase.functions.invoke("billing-portal");
    if (error || typeof data?.url !== "string") throw new Error("The billing page didn’t open.");
    if (!tab) throw new Error("The billing page was blocked from opening.");
    tab.opener = null;
    tab.location.href = data.url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** The person or company behind VendingTrackr. Has to match the name on the Paddle account exactly. */
export const LEGAL_NAME = "Stephen Dodd";

/** Where people write for help, refunds and data requests. Shown on the privacy, terms and refund pages. */
export const SUPPORT_EMAIL = "sdodd987@gmail.com";
