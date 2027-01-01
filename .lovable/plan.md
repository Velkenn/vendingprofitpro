# Receipt-to-number audit: findings and fix plan

Nothing was changed. Findings come from reading the code and from read-only counts over the stored data (233 receipts, 2,264 items, 200 products, mostly the owner's account).

## Headline

- Line totals are mostly right: on 220 of 222 AI-read receipts with a subtotal, the items add up to the printed subtotal to the cent.
- The weak link is units, not dollars. Every per-item cost and margin divides by `qty × pack_size`, and pack size is an unverified AI guess that nothing on the receipt can confirm. 1,038 of 2,264 items have pack size 1 or empty; 359 items were hand-edited after reading.
- The app never checks its own work. A receipt is "All items extracted successfully" without comparing items to the subtotal, and no number carries a "verified / guessed" marker.
- There are no receipt tests or fixtures. `src/test` holds billing tests only. The raw AI answer is not stored, so past accuracy cannot be measured after the fact.

## Confirmed bugs

| # | Sev | What | Where |
|---|---|---|---|
| 1 | High | "PARSED" needs no reconciliation. Status is PARSED when line count or total qty ≥ the AI's own `item_count`; with no count it defaults to the number found, so it always passes. Live: 2 PARSED receipts are missing one item each ($14.80 and $17.98 short; 10 lines vs 11). PARTIAL_PARSE has never occurred. | `parse-receipt/index.ts` 1354–1358; `ReceiptStatusBanner.tsx` |
| 2 | High | Remembered pack size overrides what this receipt says. The latest pack size for a product replaces the new one on every later purchase. 37 of 196 products have been bought in more than one pack size, so a 24-pack can silently be costed as a 12-pack. | `parse-receipt` 1542–1558; `import-csv` 536–547 |
| 3 | High | Empty pack size is treated as 1 everywhere, and shown as "1pk". A 30-count box with no pack size shows a cost 30× too high and a loss. | `Stats.tsx` 250/281, `Index.tsx` 151, `Receipts.tsx` 124, `SKUDetailModal.tsx` 88/285, `chip-chat` 415/536 |
| 4 | High | Receipts list "Est. Profit" is built from a truncated item set: one unpaged query for all receipts' items (2,264 rows against the 1,000-row cap), so many receipts get a wrong or missing figure. It also counts cost for unpriced items but revenue only for priced ones. | `Receipts.tsx` 107–133 |
| 5 | High | Loose product matching, accepted without review. "Name contains name" or 80% word overlap links an item to the first similar product (e.g. "Monster Energy" into "Monster Energy Zero Ultra"), sets `needs_review=false`, then applies that product's pack size (bug 2). New products are auto-created as not needing review. Only 17 of 2,264 items are flagged. | `parse-receipt` 932–947, 1512–1540, 1592–1598 |
| 6 | Med | Products with no sell price show "+$0.00 profit" instead of "no price". | `Stats.tsx` 272, 726 |
| 7 | Med | Stored `unit_cost` goes stale: the review queue and Add Item save qty/pack/total without recomputing it. 104 items disagree with their own line; Chip's store price comparisons read this column. | `NeedsReview.tsx` 124–135, `ReceiptAddItemForm.tsx`, `chip-chat` 732–756 |
| 8 | Med | No duplicate check on upload. The store+date+total check exists only in the hidden chat upload. The same receipt uploaded twice doubles spend. (No duplicates in the data today.) | `Receipts.tsx` 167–186, `Index.tsx` upload |
| 9 | Med | Two "spend" figures: month totals on the receipts lists use `receipts.total` (with tax); Stats and Home use item totals (no tax, personal items excluded). | `Receipts.tsx` 485, `Stats.tsx` 758 vs 279 |
| 10 | Med | Regex fallback (PDF only, when AI is down) is unsafe yet saved as PARSED: "16oz" becomes pack size 16; `total` matches "Subtotal" first; discount lines become items; a missing date becomes today. | `parse-receipt` 252–256, 259–548, 1310–1316 |
| 11 | Low | Alias matching compares the stored code (`sams`) with the printed name ("Sam's Club"), so it can never match. No aliases exist and no screen creates them. | `parse-receipt` 1481 |
| 12 | Low | Long answers cut off by the output limit are "repaired" by closing brackets, dropping the tail silently; PDF text over 60,000 characters is cut. | `parse-receipt` 622–637, 1298 |

## Risks and unknowns (not proven wrong)

- Discounts, coupons, refunds, deposits, fees, tips: the AI instructions say nothing about them (`SYSTEM_PROMPT`, 551–569). No negative lines are stored and subtotals reconcile, so discounts were probably netted, but that is model behaviour, not a rule. Unknown for Sam's Instant Savings, Walmart delivery substitutions/refunds and bottle deposits.
- Tax: item costs exclude sales tax (220 receipts carry tax; items match the pre-tax subtotal). Consistent, but taxed items cost more than shown, so margins are slightly high. Needs an owner decision.
- Weight/volume read as count: 263 items carry an oz/lb-style unit; 47 have pack size above 1. Some are legitimate (12 × 12 fl oz), some may be ounces used as a divisor.
- Quantity: missing qty silently becomes 1; "2.5" rounds. Item-level quantity vs pack quantity is left to the model in one sentence of instructions.
- Cost method: product cost is an all-time (or period) weighted average, never "last cost", and no screen says which. Chip only sees 90 days, so it can give a different cost than Stats.
- "Profit" means two things: Home/Stats = sales typed in minus stock bought that period (negative when no sales are logged); receipts and product cards = sell price × units bought minus cost "if everything sells". Both are shown as plain "Profit".
- Date: with no date read, the upload date stays, which can move spend into the wrong month.
- Costco, Target, Kroger: 2 non-Sam's/Walmart receipts exist. Unproven.
- Photos: 7 image files vs 136 PDFs. Photo accuracy is essentially untested.

## Answers to the seven questions

1. Sam's/Walmart multipacks: dollars reconcile; units do not get checked. Pack size is a guess, then overwritten by memory (bugs 2, 3, 5).
2. Tax is excluded consistently; discounts, refunds and deposits have no rule at all.
3. Cost per unit is only as right as `qty × pack_size`; it is not validated.
4. Repeat purchases feed a weighted average correctly if units are right; not transparent, and no last cost.
5. Yes: proven on 2 live receipts.
6. Yes: bugs 3, 4, 5, 6.
7. Yes: AI guesses, remembered values and hand-confirmed values look identical.

## Landing page claims not yet defensible

- "VendingTrackr reads the lines, splits each box into singles" and the table cell "What each item cost you: Read from the receipt": splitting into singles is the unverified step.
- "Sam's Club, Walmart, Costco, Target, Kroger and most stores": only Sam's and Walmart have real volume.
- "Upload the PDF or take a photo": photos barely exercised.
- "Each receipt shows the profit in it if everything sells": that figure is bug 4.
- "Know what you keep on every item" / "Profit on every item" (pricing): true only after the operator confirms pack sizes; should say so.
- "I ran 135 of my own receipts through it": defensible as a count, but those numbers include hand corrections.

## Fix plan, in order (each step needs approval; no landing copy changes until step 5)

1. Test harness first. Move the pure logic (status decision, pack/units, unit cost, matching, regex fallback) into testable modules and add tests that fail on bugs 1–7 and 10.
2. Stop false "success". Reconcile items against subtotal (and subtotal + tax against total); any gap, missing subtotal, fallback read or cut-off answer becomes "Needs checking" with the dollar gap shown. Store the raw AI answer and the read method per receipt.
3. Make units trustworthy. Record where each pack size came from (receipt, memory, operator). Memory suggests, never silently overrides a different value on the receipt; conflicts and empty pack sizes go to review. Never treat empty as 1: show "pack size needed" and leave those items out of margins. Tighten matching (no "contains"; fuzzy matches go to review). State rules for discounts, deposits, fees and weights in the AI instructions.
4. Fix the displays. Page the receipts-list query; one spend definition; "no price" instead of +$0.00; recompute unit cost on every edit; duplicate check on upload; label the two kinds of profit; mark unconfirmed values.
5. Prove it, then restore claims. Run the owner's gold set through the real reader, publish the measured accuracy internally, and only then revisit landing wording.

## Validation

Automatic: all arithmetic, status rules, matching, fallback parsing, paging, and a nightly reconciliation query over stored receipts.

Needs the owner: 10–15 real receipts with expected results (per line: name, qty, pack size, line total; plus subtotal, tax, total): Sam's Scan & Go PDF, Sam's in-club photo, Walmart store, Walmart delivery with a substitution or refund, one with Instant Savings, one with a deposit or fee, one with a personal item, one long (40+ lines), one Costco. The bucket holds 141 of the owner's files; I have not opened any and will not without permission.

## Decisions needed from the owner

- Include sales tax in item cost, or keep it out and say so?
- Which cost to show per product: all-time average, last cost, or both?
- May I use the stored receipt files as fixtures, and will you supply expected values for the gold set?

## Technical details

- Step 2–3 need a migration: `receipts.read_method`, `receipts.raw_result jsonb`, `receipts.items_gap numeric`, `receipt_items.pack_source`. No change to `account_plans` or billing.
- Functions touched: `parse-receipt`, `import-csv`, `chip-chat` (read-side only). Shared logic goes in `supabase/functions/_shared/` so both importers use one implementation.
- Existing rows are not rewritten; a one-off read-only report lists the receipts and products that would be flagged.
