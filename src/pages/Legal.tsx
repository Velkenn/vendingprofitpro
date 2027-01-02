import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LEGAL_NAME, PRO, SUPPORT_EMAIL } from "@/lib/pro";
import "@/components/landing/landing.css";

const Mail = () => <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

const Out = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>
);
const PaddleNet = () => <Out to="https://paddle.net">paddle.net</Out>;
const BuyerTerms = () => <Out to="https://www.paddle.com/legal/checkout-buyer-terms">Paddle’s Buyer Terms</Out>;
const PaddleRefunds = () => <Out to="https://www.paddle.com/legal/refund-policy">Paddle’s refund policy</Out>;
const PaddlePrivacy = () => <Out to="https://www.paddle.com/legal/privacy">Paddle’s privacy policy</Out>;

const PAGES: Record<"privacy" | "terms" | "refunds", { title: string; body: ReactNode }> = {
  privacy: {
    title: "Privacy policy",
    body: (
      <>
        <p>
          VendingTrackr is run by {LEGAL_NAME}, based in Texas (“we” and “us” below). We’re the data controller for the
          personal data described here, which means we decide what’s collected and why, and we’re the ones to ask about
          it. Write to <Mail />.
        </p>

        <h2>What we collect, and why we’re allowed to</h2>
        <ul>
          <li>
            <strong>Your account:</strong> your email address and a scrambled version of your password. We need these to
            give you the service you signed up for (performing our contract with you).
          </li>
          <li>
            <strong>Your receipts:</strong> the photos and PDFs you upload, and the store, date, items and prices read
            from them (contract).
          </li>
          <li>
            <strong>What you type in:</strong> products, sell prices, machines, their locations, sales totals and
            the notes you save from Chip (contract).
          </li>
          <li>
            <strong>Your chats with Chip:</strong> your questions, Chip’s answers, and any thumbs up or down. We may read
            them to check that the answers are right and fix the ones that aren’t. We have a legitimate interest in
            making Chip more accurate. Chats from before January 2027 weren’t saved.
          </li>
          <li>
            <strong>Your plan:</strong> whether you’re on Free or Pro, plus the customer and subscription numbers Paddle
            gives us (contract).
          </li>
          <li>
            <strong>Usage counts:</strong> how many receipts and AI requests you’ve used. We have a legitimate interest
            in enforcing plan limits, stopping abuse and knowing what the service costs to run.
          </li>
          <li>
            <strong>Technical logs:</strong> things like IP address, browser and errors, which our hosting provider
            records. We have a legitimate interest in keeping the service secure and fixing problems.
          </li>
          <li><strong>Your own AI key,</strong> if you added one (contract).</li>
        </ul>
        <p>We also use and keep data where the law requires it, such as for tax or a valid legal request.</p>
        <p>
          A receipt can show things like the last digits of a card or a member number. Cover anything you don’t want
          stored before you take the photo.
        </p>

        <h2>Who else handles it</h2>
        <ul>
          <li><strong>Lovable</strong> and its hosting providers store the app’s data and files for us.</li>
          <li>
            <strong>Google</strong> supplies the AI model (Gemini) that reads receipts and answers for Chip, through
            Lovable. It gets the receipt or question, plus the product and sales details needed to answer. If you added
            your own AI key, your data goes to that provider under your own agreement with them.
          </li>
          <li>
            <strong>Paddle</strong> is the Merchant of Record for Pro, so it’s the seller on your order. It collects your
            name, email, billing details and card, and handles payment, tax, invoices and refunds. It’s a separate data
            controller for that, under <PaddlePrivacy />. We never see or store your card number.
          </li>
        </ul>
        <p>
          We don’t sell your data or share it for advertising, and there are no ad trackers in the app. Beyond this list,
          we’d share it only if the law required it, or with a new owner if VendingTrackr were ever sold. These companies
          may process data in the United States and other countries, using the legal safeguards those transfers require.
        </p>

        <h2>How long we keep it</h2>
        <ul>
          <li><strong>Account, receipts and everything else you enter:</strong> as long as you have an account.</li>
          <li><strong>A receipt you delete:</strong> the photo or PDF and its items are deleted right away.</li>
          <li><strong>Chats with Chip:</strong> 90 days, then they’re deleted automatically.</li>
          <li><strong>Usage counts and plan details:</strong> as long as you have an account.</li>
          <li>
            <strong>After you ask us to delete your account:</strong> everything above is deleted within 30 days. Copies
            in our hosting provider’s backups and logs disappear as those expire.
          </li>
          <li>
            <strong>Emails you send us:</strong> up to 2 years after the last one, so we can follow up.
          </li>
          <li><strong>Payment and tax records:</strong> Paddle keeps these for as long as the law requires.</li>
        </ul>

        <h2>How we protect it</h2>
        <ul>
          <li>Data is encrypted on its way between your device and our servers, and encrypted where it’s stored.</li>
          <li>Database rules let each account reach only its own records. Receipt files are private, not public links.</li>
          <li>Passwords are stored only as a one-way hash, so nobody can read them, including us.</li>
          <li>AI keys get a second layer of encryption and are never shown again after you save them.</li>
          <li>Only the person who runs VendingTrackr, and the providers above, can reach the systems behind it.</li>
        </ul>
        <p>
          No system is perfectly secure. If a breach puts your data at risk, we’ll tell you and the authorities as the
          law requires.
        </p>

        <h2>Your rights</h2>
        <p>
          You can export your receipts, items and products in Settings, and delete receipts in the app. You can also ask
          us for a copy of your data, to correct or delete it, to limit how we use it, or to stop using it where we rely
          on legitimate interest. Email <Mail /> from the address you signed up with and we’ll answer within 30 days.
          It’s free, and we won’t treat you differently for asking. If you’re not happy with our answer, you can complain
          to your data protection authority or, in the United States, your state’s attorney general.
        </p>

        <h2>What’s stored on your device</h2>
        <p>
          Your browser keeps you signed in and saves a copy of the app so it opens faster and works with a weak signal.
          The app needs both to work, and neither is used to track you. If you open the payment page, Paddle may set its
          own cookies there.
        </p>

        <h2>Children</h2>
        <p>VendingTrackr is for people running a business. It isn’t meant for anyone under 18, and we don’t knowingly collect their data.</p>

        <h2>Changes</h2>
        <p>If this page changes in a way that matters, we’ll email you or tell you in the app before it takes effect.</p>
      </>
    ),
  },
  terms: {
    title: "Terms of service",
    body: (
      <>
        <p>
          These terms are an agreement between you and {LEGAL_NAME}, based in Texas, who runs VendingTrackr (“we” and
          “us” below). By making an account or using the app, you agree to them. You need to be 18 or older. If you’re
          signing up for a business, you’re confirming you’re allowed to agree on its behalf.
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
          <li>
            Pro renews every month on its own until you cancel. You can cancel any time in Settings or
            at <PaddleNet />, and Pro keeps working until the end of the month you paid for.
          </li>
          <li>There are also limits on how much you can do in a minute or a day, to keep the service working for everyone.</li>
          <li>If the price goes up, you’ll get an email at least 30 days before you’d pay the new one.</li>
        </ul>

        <h2>Paying through Paddle</h2>
        <p>
          Our orders are processed by our online reseller, Paddle.com. Paddle.com is the Merchant of Record for all our
          orders. Paddle answers questions about orders and billing, and handles refunds. When you buy Pro, you buy it
          from Paddle, and <BuyerTerms /> apply to that purchase as well as these terms. “PADDLE.NET” will show up on
          your card statement.
        </p>
        <p>We provide the app itself and the support for it. Refunds are covered in the <Link to="/refunds">refund policy</Link>.</p>

        <h2>Check the numbers</h2>
        <p>
          Receipts are read by AI, and it makes mistakes, most often with pack sizes. Chip can be wrong too. Check
          anything you plan to act on. VendingTrackr isn’t tax, accounting or financial advice.
        </p>

        <h2>Who owns what</h2>
        <p>
          <strong>Yours:</strong> your receipts, products, sales and everything else you put in. You let us store and
          process it so the app can work for you, as described in the <Link to="/privacy">privacy policy</Link>. That
          permission ends when you delete it.
        </p>
        <p>
          <strong>Ours:</strong> the VendingTrackr app, its name, logo, design, text and code belong to {LEGAL_NAME} or
          the people who license them to us. While you have an account, you get a personal, non-exclusive right to use the
          app for your own business. You can’t transfer it. You also can’t copy, resell or rebuild the app, or take
          apart its code, except where the law says you may.
        </p>
        <p>If you send us an idea for the app, we can use it without owing you anything.</p>

        <h2>Fair use</h2>
        <p>
          Don’t upload things you have no right to, try to get into other accounts, interfere with the service, make
          extra accounts to get around the limits, or do anything illegal with the app. We can suspend or close an
          account that does.
        </p>

        <h2>If something goes wrong</h2>
        <p>
          We work to keep VendingTrackr running, but it’s provided “as is” and “as available”, with no promise that it
          will always be up, free of errors or right for a particular purpose. As far as the law allows, our total
          responsibility to you is limited to what you paid for VendingTrackr in the 12 months before the problem, and we
          aren’t responsible for lost profits or other indirect losses. Some places don’t allow limits like these, so
          parts of this may not apply to you. Nothing here takes away rights you have by law as a consumer.
        </p>

        <h2>Ending things</h2>
        <p>
          You can stop using VendingTrackr or ask us to delete your account whenever you like. Cancel Pro first so it
          doesn’t renew. If we ever shut the service down, we’ll give you at least 30 days to export your data, and
          you’ll get a refund for any Pro time you paid for and didn’t get.
        </p>

        <h2>The law that applies</h2>
        <p>
          These terms follow the laws of Texas, plus any consumer protections where you live that can’t be waived. If one
          part turns out not to be enforceable, the rest still stands. If we change these terms in a way that matters,
          we’ll tell you before it takes effect.
        </p>

        <h2>Contact</h2>
        <p>{LEGAL_NAME}, VendingTrackr, <Mail /></p>
      </>
    ),
  },
  refunds: {
    title: "Refund policy",
    body: (
      <>
        <p>
          You can get a full refund of any Pro payment, first month or renewal, if you ask within 14 days of being
          charged. You don’t have to give a reason.
        </p>
        <p>
          Your first {PRO.freeReceipts} receipts are free, so you can see whether VendingTrackr reads your store’s
          receipts before you pay.
        </p>

        <h2>How to ask</h2>
        <p>Pro is sold by Paddle.com, our reseller and Merchant of Record, so Paddle handles refunds.</p>
        <ul>
          <li>Go to <PaddleNet />, find your purchase with the email you paid with, and ask for a refund.</li>
          <li>Or use the support link in the receipt Paddle emailed you.</li>
        </ul>
        <p>
          If you get stuck, email <Mail /> and we’ll help. <PaddleRefunds /> and <BuyerTerms /> also apply to your
          purchase. Where they give you less than this page does, this page is what we’ll honor.
        </p>

        <h2>After 14 days</h2>
        <p>
          You can still ask at <PaddleNet />, and requests are looked at case by case. If you were charged by mistake, or
          the app didn’t work and we couldn’t fix it, we’ll support your refund.
        </p>

        <h2>Refunding and cancelling are different</h2>
        <p>
          To stop future charges, cancel in Settings or at <PaddleNet />. Pro keeps working until the end of the month
          you paid for. If you get a refund, the Pro time it paid for ends.
        </p>

        <h2>How long it takes</h2>
        <p>
          Paddle processes approved refunds within 14 days, back to the way you paid where possible. Your bank may take a
          few more days to show it.
        </p>

        <h2>Your legal rights</h2>
        <p>
          Some places give you extra rights, such as a 14-day right to withdraw in the EU and UK. This policy doesn’t
          take any of them away.
        </p>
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
        <p className="vt-date">Last changed {page === "privacy" ? "January 1, 2027" : "December 28, 2026"}</p>
        {body}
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
