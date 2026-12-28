import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PRO, SUPPORT_EMAIL } from "@/lib/pro";
import "@/components/landing/landing.css";

const Mail = () => <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

const PAGES: Record<"privacy" | "terms" | "refunds", { title: string; body: ReactNode }> = {
  privacy: {
    title: "Privacy",
    body: (
      <>
        <p>
          VendingTrackr is run by Stephen, a vending operator in North Texas. This page says what the app keeps about
          you, who else handles it and how to get it deleted. Questions go to <Mail />.
        </p>

        <h2>What we keep</h2>
        <ul>
          <li>Your email address and a scrambled version of your password, so you can sign in.</li>
          <li>The receipts you upload and what was read from them: store, date, items and prices.</li>
          <li>What you type in: products, sell prices, machines, their locations and sales totals.</li>
          <li>Notes you save from Chip, the AI assistant.</li>
          <li>A count of the receipts and AI requests you’ve used, for plan limits and cost tracking.</li>
          <li>If you added your own AI key, that key, stored encrypted.</li>
        </ul>
        <p>A receipt can show things like the last digits of a card or a member number. Cover anything you don’t want stored before you take the photo.</p>

        <h2>Who else handles it</h2>
        <ul>
          <li>Lovable and its hosting providers store the app’s data and files.</li>
          <li>
            When you upload a receipt, import a CSV or ask Chip something, the receipt or question goes to an AI model
            through Lovable, along with the product and sales details needed to answer. Right now that’s Google’s Gemini.
            If you added your own AI key, it goes to that company under your account with them.
          </li>
          <li>If you buy Pro, our payment company takes your card details. VendingTrackr never sees or stores your card number.</li>
        </ul>
        <p>We don’t sell your data, and there are no ads or ad trackers in the app. We’d share it beyond this list only if the law required it.</p>

        <h2>Who can see it</h2>
        <p>
          Other operators can’t see your account. The person who runs VendingTrackr can reach the database to fix
          problems and keep the service running.
        </p>

        <h2>What’s stored on your device</h2>
        <p>Your browser keeps you signed in and saves a copy of the app so it opens faster and works with a weak signal. Signing out ends the session.</p>

        <h2>Getting your data, or getting rid of it</h2>
        <p>
          You can export your receipts, items and products in Settings, and delete receipts in the app. To delete your
          whole account and everything in it, email <Mail /> from the address you signed up with. We’ll do it within 30
          days. Payment records may be kept longer where tax rules require it.
        </p>

        <h2>Children</h2>
        <p>VendingTrackr is for people running a business. It isn’t meant for anyone under 18.</p>

        <h2>Changes</h2>
        <p>If this page changes in a way that matters, we’ll email you or tell you in the app before it takes effect.</p>
      </>
    ),
  },
  terms: {
    title: "Terms",
    body: (
      <>
        <p>
          These are the rules for using VendingTrackr, which is run by Stephen, a vending operator in North Texas. By
          making an account you agree to them. You need to be 18 or older.
        </p>

        <h2>Your account</h2>
        <p>Keep your password to yourself. You’re responsible for what happens under your login, so tell us at <Mail /> if you think someone else got in.</p>

        <h2>Free and Pro</h2>
        <ul>
          <li>Every account can have {PRO.freeReceipts} receipts read for free, and can ask Chip {PRO.freeChipPerMonth} questions a month.</li>
          <li>
            Pro costs ${PRO.price} a month, plus any tax that applies. It reads up to {PRO.receiptsPerMonth} receipts per
            calendar month and answers up to {PRO.chipPerMonth} Chip questions. What you don’t use doesn’t carry over.
          </li>
          <li>Pro renews every month on its own until you cancel. You can cancel any time in Settings, and it keeps working until the end of the month you paid for.</li>
          <li>There are also limits on how much you can do in a minute or a day, to keep the service working for everyone.</li>
          <li>If the price goes up, we’ll email you at least 30 days before you’d pay the new one.</li>
        </ul>
        <p>Refunds are covered on the <Link to="/refunds">refunds page</Link>.</p>

        <h2>Check the numbers</h2>
        <p>
          Receipts are read by AI, and it makes mistakes, most often with pack sizes. Chip can be wrong too. Check
          anything you plan to act on. VendingTrackr isn’t tax, accounting or financial advice.
        </p>

        <h2>Your data</h2>
        <p>What you put in is yours. You let us store and process it so the app can work for you, as described on the <Link to="/privacy">privacy page</Link>.</p>

        <h2>Fair use</h2>
        <p>
          Don’t upload things you have no right to, try to get into other accounts, get around the receipt limits, or do
          anything illegal with the app. We can suspend an account that does.
        </p>

        <h2>If something goes wrong</h2>
        <p>
          We work to keep VendingTrackr running, but it’s provided as is, with no promise that it will always be up or
          free of errors. As far as the law allows, our total responsibility to you is limited to what you paid us in
          the 12 months before the problem, and we aren’t responsible for lost profits or other indirect losses. Some
          places don’t allow limits like these, so parts of this may not apply to you.
        </p>

        <h2>Ending things</h2>
        <p>
          You can stop using VendingTrackr whenever you like. If we ever shut it down, we’ll give you at least 30 days to
          export your data and refund any Pro time you paid for and didn’t get.
        </p>

        <h2>The law that applies</h2>
        <p>These terms follow the laws of Texas. If one part turns out not to be enforceable, the rest still stands. If we change these terms in a way that matters, we’ll tell you before it takes effect.</p>
      </>
    ),
  },
  refunds: {
    title: "Refunds",
    body: (
      <>
        <p>Your first {PRO.freeReceipts} receipts are free, so you can see whether VendingTrackr reads your store’s receipts before you pay.</p>

        <h2>Your first payment</h2>
        <p>If Pro isn’t for you, email <Mail /> within 14 days of your first payment and we’ll refund all of it.</p>

        <h2>Later months</h2>
        <p>
          Cancel any time in Settings and you won’t be charged again. Pro keeps working until the end of the month you
          paid for. We don’t usually refund part of a month, but if you were charged by mistake or the app was down when
          you needed it, write to us and we’ll make it right.
        </p>

        <h2>How long it takes</h2>
        <p>Refunds go back to the card you paid with. Banks usually take 5 to 10 business days to show them. None of this takes away refund rights you have by law.</p>
      </>
    ),
  },
};

export default function Legal({ page }: { page: keyof typeof PAGES }) {
  const { title, body } = PAGES[page];

  useEffect(() => {
    const before = document.title;
    document.title = `${title} | VendingTrackr`;
    window.scrollTo(0, 0);
    return () => { document.title = before; };
  }, [title]);

  return (
    <div className="vt">
      <header className="vt-machine">
        <nav className="vt-wrap vt-nav" aria-label="Main">
          <Link to="/" className="vt-name"><span aria-hidden>VT</span>VendingTrackr</Link>
          <Link to="/auth">Sign in</Link>
        </nav>
      </header>
      <main className="vt-wrap vt-legal">
        <h1>{title}</h1>
        <p className="vt-date">Last changed December 28, 2026</p>
        {body}
      </main>
      <footer className="vt-kick">
        <div className="vt-wrap">
          <span>© 2026 VendingTrackr</span>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/refunds">Refunds</Link>
        </div>
      </footer>
    </div>
  );
}
