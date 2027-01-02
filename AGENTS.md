# Project rules

- Plans change only through the database function `set_pro_from_billing()`, called by `payments-webhook` with the service role after the Paddle signature is verified. Why: `account_plans` is the single source of truth for Pro and must stay read-only for users; no other table may decide who has Pro.
- Test vs live in the webhook comes from which endpoint/secret verified the event, never from the payload. Why: the preview and published site share one database.
- Live checkout is gated by one constant, `LIVE_PAYMENTS_OPEN` in `src/lib/pro.ts`. Why: opening real payments must be a one-line change the owner asks for.
- The app's single QueryClient lives in `src/lib/query-client.ts`. Why: non-React code (payments) refreshes queries.
- Receipt arithmetic, pack selection and matching rules live in `supabase/functions/_shared/receipt-math.ts`, re-exported for the app. Why: image/PDF reads, imports and screens must use one rule set.
- Read tax-inclusive, discount-adjusted product costs from the security-invoker `receipt_item_costs` view; never update historical rows to apply accounting changes. Why: consistent costs without destroying the original receipt values.
