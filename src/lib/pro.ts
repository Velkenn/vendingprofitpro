/** What Pro costs and includes. The limits themselves are enforced in the database (receipt_limits). */
export const PRO = {
  price: 29,
  receiptsPerMonth: 150,
  freeReceipts: 3,
  chipPerMonth: 200,
  freeChipPerMonth: 20,
};

/**
 * Off until payments are connected. While it's off, the Pro screen says so instead of
 * showing a button that goes nowhere.
 */
export const CHECKOUT_READY = false;

/** Opens the payment page for the signed-in person. */
export async function openCheckout(): Promise<void> {
  throw new Error("Payments aren’t connected yet.");
}

/** Opens the page where a Pro customer can change their card or cancel. */
export async function openBillingPortal(): Promise<void> {
  throw new Error("Payments aren’t connected yet.");
}

/** Where people write for help, refunds and data requests. Shown on the privacy, terms and refund pages. */
export const SUPPORT_EMAIL = "sdodd987@gmail.com";
