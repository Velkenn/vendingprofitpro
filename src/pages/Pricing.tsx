import { useEffect } from "react";
import { Link } from "react-router-dom";
import { CHECKOUT_READY, PRO, SUPPORT_EMAIL } from "@/lib/pro";
import "@/components/landing/landing.css";

const ROWS: [string, string, string][] = [
  ["Receipts read for you", `${PRO.freeReceipts} in total, one time`, `Up to ${PRO.receiptsPerMonth} a month`],
  ["Questions to Chip, the assistant", `${PRO.freeChipPerMonth} a month`, `${PRO.chipPerMonth} a month`],
  ["Machines, products and the sales totals you type in", "Included", "Included"],
  ["Profit on every item", "Included", "Included"],
  ["CSV import and export", "Included", "Included"],
];

export default function Pricing() {
  useEffect(() => {
    const before = document.title;
    document.title = "Pricing | VendingTrackr";
    window.scrollTo(0, 0);
    return () => { document.title = before; };
  }, []);

  return (
    <div className="vt">
      <header className="vt-machine">
        <nav className="vt-wrap vt-nav" aria-label="Main">
          <Link to="/" className="vt-name"><span aria-hidden>VT</span>VendingTrackr</Link>
          <Link to="/auth?mode=signup">Start free</Link>
          <Link to="/auth">Sign in</Link>
        </nav>
      </header>
      <main className="vt-wrap vt-legal">
        <h1>Pricing</h1>
        <p>
          VendingTrackr reads your store receipts and works out what you keep on every item in your vending machines.
          You type in your own sell prices and sales totals.
        </p>
        <p>
          <strong>{PRO.freeReceipts} receipts free. No credit card required.</strong> It’s ${PRO.price}/month after your{" "}
          {PRO.freeReceipts} free receipts, and only if you choose Pro.
        </p>
        <Link to="/auth?mode=signup" className="vt-start vt-buy">Start free</Link>

        <table className="vt-plans">
          <thead>
            <tr>
              <td />
              <th scope="col">Free <span>$0</span></th>
              <th scope="col">Pro <span>${PRO.price}/mo</span></th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([name, free, pro]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{free}</td>
                <td>{pro}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Link to="/auth?mode=signup" className="vt-start vt-buy">Start free</Link>
        <p>{PRO.freeReceipts} receipts free. No credit card required.</p>
        {!CHECKOUT_READY && <p>Pro isn’t open for purchase yet. You can start on Free today.</p>}

        <h2>How Pro billing works</h2>
        <ul>
          <li>
            The {PRO.freeReceipts} free receipts are a one-time allowance for your account. Only receipts that were read
            successfully count, so a photo that fails doesn’t use one up.
          </li>
          <li>Pro is ${PRO.price} US dollars a month, plus any tax that applies where you live.</li>
          <li>It renews every month until you cancel. Cancel any time in Settings, and Pro keeps working until the end of the month you paid for.</li>
          <li>You can get a full refund of any payment if you ask within 14 days. See the <Link to="/refunds">refund policy</Link>.</li>
          <li>Payments are handled by Paddle.com, our reseller and Merchant of Record.</li>
          <li>Receipts and questions you don’t use don’t carry over to the next month.</li>
        </ul>
        <p>
          The <Link to="/terms">terms of service</Link> have the full details. Questions? Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </main>
      <footer className="vt-kick">
        <div className="vt-wrap">
          <span>© 2026 VendingTrackr</span>
          <Link to="/pricing">Pricing</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/refunds">Refunds</Link>
        </div>
      </footer>
    </div>
  );
}
