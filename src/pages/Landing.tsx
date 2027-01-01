import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { PRO } from "@/lib/pro";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Machine } from "@/components/landing/Machine";
import { Product, ProductSprite } from "@/components/landing/ProductArt";
import { Item, coins, dollars, each, inSentence, itemById, keeps } from "@/components/landing/items";
import "@/components/landing/landing.css";

const SIGN_UP = "/auth?mode=signup";
const SIGN_IN = "/auth";

/** Items on each of Stephen's 135 store receipts, January to August 2026, oldest first. */
const RECEIPTS = [
  4, 48, 31, 15, 18, 55, 32, 1, 39, 8, 19, 13, 55, 12, 13, 21, 11, 4, 34, 1, 1, 20, 40, 21, 38, 27, 12, 35, 31, 17, 15, 1, 48, 19,
  37, 16, 27, 6, 39, 30, 23, 32, 3, 2, 17, 3, 13, 67, 10, 11, 8, 35, 19, 40, 35, 21, 22, 41, 17, 39, 11, 32, 21, 27, 13, 1, 9, 14,
  7, 12, 48, 9, 11, 14, 27, 24, 10, 16, 9, 21, 10, 31, 26, 6, 13, 32, 20, 32, 35, 9, 11, 24, 24, 10, 40, 10, 23, 26, 13, 31, 20,
  18, 28, 18, 15, 18, 16, 11, 19, 12, 15, 17, 12, 9, 36, 24, 35, 13, 23, 32, 22, 23, 32, 17, 21, 50, 23, 12, 15, 16, 26, 12, 12,
  9, 28,
];

const TWO_DOLLAR_ITEMS = [itemById("candy"), itemById("bun"), itemById("rings")];

const SAMPLE_RECEIPT = [
  { line: "ONION RINGS 50CT", paid: 18.98, count: 50 },
  { line: "CHIPS VARIETY 50CT", paid: 18.48, count: 50 },
  { line: "HONEY BUNS 12CT", paid: 7.18, count: 12 },
  { line: "CANDY BARS 48CT", paid: 52.48, count: 48 },
  { line: "ENERGY 16OZ 24PK", paid: 42.48, count: 24 },
];

const COMPARE: [string, string, string, string][] = [
  ["What each item cost you", "Read from the receipt", "You work it out", "You type it in"],
  ["What you keep on each one", "Yes", "If you build it", "Once costs are in"],
  ["Sales as they happen", "No, you log totals", "No", "Yes"],
  ["Sales by slot", "No", "No", "Yes"],
  ["Machines that only take cash", "Yes", "Yes", "Needs a reader"],
];

const QUESTIONS: [string, string][] = [
  [
    "Does it connect to my card reader?",
    "No. VendingTrackr doesn’t track sales on its own. You type in each machine’s cash and card totals when you collect. That means it works the same with Nayax, Cantaloupe or a machine that only takes cash.",
  ],
  [
    "Which stores can it read?",
    "Sam’s Club, Walmart, Costco, Target, Kroger and most stores that give you a printed or PDF receipt. If one won’t read, you can add the items by hand.",
  ],
  [
    "What does it cost?",
    `${PRO.freeReceipts} receipts free. No credit card required. That’s ${PRO.freeReceipts} in total for your account, not ${PRO.freeReceipts} a month. It’s $${PRO.price}/month after your ${PRO.freeReceipts} free receipts, and only if you choose Pro, which reads up to ${PRO.receiptsPerMonth} receipts a month. You can ask Chip ${PRO.freeChipPerMonth} questions a month for free, or ${PRO.chipPerMonth} with Pro. Logging sales and importing a CSV don’t count.`,
  ],
  ["Can I cancel?", "Yes, any time, in Settings. Pro keeps working until the end of the month you paid for, and your data stays in your account."],
  [
    "Can I bring in my spreadsheet?",
    "Yes. Use the CSV template: date, store, product, units, total cost and sell price. You can also export your receipts, items and products whenever you want.",
  ],
  [
    "Is there an app to download?",
    "It runs in your phone’s browser. Add it to your home screen and it opens like any other app.",
  ],
  ["Who can see my numbers?", "Your receipts and sales are tied to your login. Other operators can’t see them."],
];

/** True when this browser may already be signed in, or is arriving from a confirmation email. */
function mayBeSignedIn() {
  try {
    if (/access_token=|[?&]code=/.test(window.location.href)) return true;
    return Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"));
  } catch {
    return false;
  }
}

/** Bars drawn to the price on the tag: what the item cost, then what is left. */
const PriceBars = ({ items }: { items: Item[] }) => {
  const top = Math.max(...items.map((i) => i.price));
  return (
    <ul className="vt-bars">
      {items.map((i) => (
        <li key={i.id}>
          <Product id={i.id} />
          <span className="vt-bar-name">
            {i.name}
            <span className="vt-price">{dollars(i.price)}</span>
          </span>
          <span className="vt-bar" style={{ width: `${(i.price / top) * 100}%` }}>
            <span className="vt-bar-cost" style={{ flexGrow: each(i) }}>
              {coins(each(i))}
              <span className="vt-wide"> cost</span>
            </span>
            <span className="vt-bar-keep" style={{ flexGrow: keeps(i) }}>
              keep {coins(keeps(i))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
};

const Start = ({ className = "" }: { className?: string }) => (
  <Link to={SIGN_UP} className={`vt-start ${className}`}>
    Start free
  </Link>
);

export default function Landing() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [checkFirst] = useState(mayBeSignedIn);
  const [vended, setVended] = useState<Item>(itemById("rings"));

  useEffect(() => {
    if (!loading && session) navigate("/app", { replace: true });
  }, [session, loading, navigate]);

  // On a phone, a bar with the sign-up button stays at the bottom while neither of the page's own buttons is on screen.
  const topAct = useRef<HTMLDivElement>(null);
  const bottomAct = useRef<HTMLElement>(null);
  const [dock, setDock] = useState(false);
  const showingPage = !(session || (loading && checkFirst));
  useEffect(() => {
    const watched = [topAct.current, bottomAct.current];
    if (!showingPage || !watched[0] || !watched[1] || typeof IntersectionObserver === "undefined") return;
    const onScreen = new Map<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => onScreen.set(e.target, e.isIntersecting));
      setDock(onScreen.size === 2 && ![...onScreen.values()].some(Boolean));
    });
    watched.forEach((el) => io.observe(el!));
    return () => io.disconnect();
  }, [showingPage]);

  if (session || (loading && checkFirst)) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="vt">
      <ProductSprite />

      {/* The top of the machine: what it does, and the shelves that prove it */}
      <main>
        <section className="vt-machine">
          <div className="vt-wrap">
            <nav className="vt-nav" aria-label="Main">
              <span className="vt-name">
                <span aria-hidden>VT</span>VendingTrackr
              </span>
              <a href="#receipts" className="vt-nav-more">
                How it works
              </a>
              <a href="#questions" className="vt-nav-more">
                Questions
              </a>
              <Link to="/pricing">Pricing</Link>
              <Link to={SIGN_IN}>Sign in</Link>
            </nav>
            <div className="vt-top">
              <h1>Know what you keep on every item in your vending machine</h1>
              <div>
                <p className="vt-lead">
                  Upload your store receipts. VendingTrackr works out what each snack and drink cost you, and what you keep on
                  each one at your price. No hardware, works with any machine.
                </p>
                <div className="vt-act" ref={topAct}>
                  <Start />
                  <p>
                    <strong>{PRO.freeReceipts} receipts free.</strong> No credit card required.
                    <span className="vt-after">{`$${PRO.price}/month after your ${PRO.freeReceipts} free receipts.`}</span>
                  </p>
                </div>
              </div>
            </div>
            <Machine onVend={setVended} />
          </div>
        </section>

        {/* Real use, drawn from his own receipts */}
        <section className="vt-proof">
          <div className="vt-wrap">
            <div
              className="vt-strips"
              role="img"
              aria-label="135 strips of receipt paper, one for each trip to the store from January to August 2026. The longest has 67 items on it."
            >
              {RECEIPTS.map((n, i) => (
                <i key={i} style={{ "--n": n } as CSSProperties} />
              ))}
            </div>
            <div className="vt-pair">
              <h2>I ran 135 of my own receipts through it</h2>
              <div className="vt-copy">
                <p>
                  I’m Stephen. I run three machines in North Texas and built VendingTrackr for them. These are my store receipts
                  from January to August 2026, and they came to 17,670 snacks and drinks.
                </p>
                <p>Each strip is one trip to the store. The longer it is, the fuller the cart was.</p>
              </div>
            </div>
          </div>
        </section>

        {/* The reason to care, in three items */}
        <section className="vt-same">
          <div className="vt-wrap">
            <h2>All three sell for $2.00</h2>
            <PriceBars items={TWO_DOLLAR_ITEMS} />
            <p className="vt-same-copy">
              The candy bar costs me $1.09 to put in the machine. The onion rings cost 38¢. Sell 100 of each and the onion rings
              leave you $71 more.
            </p>
            <h3>My $8.00 sub keeps less than my $5.00 jerky</h3>
            <PriceBars items={[itemById("sub"), itemById("jerky")]} />
          </div>
        </section>

        {/* Where the numbers come from */}
        <section className="vt-feed" id="receipts">
          <div className="vt-wrap vt-feed-grid">
            <div className="vt-copy">
              <h2>Feed it your store receipts</h2>
              <p>
                Upload the PDF or take a photo. VendingTrackr reads the lines, splits each box into singles and updates what that
                item costs you. It handles Sam’s Club, Walmart, Costco, Target, Kroger and more.
              </p>
              <p>
                Pack sizes are what it gets wrong most, so check them the first time you buy something. Fix one and it uses your
                number from then on.
              </p>
              <p>
                Sales aren’t tracked for you. When you collect, you type in each machine’s cash and card totals, and the app
                sets them against what the stock cost.
              </p>
              <p className="vt-note">
                {`${PRO.freeReceipts} receipts free. No credit card required. $${PRO.price}/month after your ${PRO.freeReceipts} free receipts.`}
              </p>
              <Link to={SIGN_UP} className="vt-start vt-start-dark">
                Start free
              </Link>
            </div>
            <figure className="vt-paper-wrap">
              <div className="vt-paper">
                <p className="vt-paper-head">
                  WAREHOUSE CLUB
                  <br />
                  11/25/2026 6:02 PM
                </p>
                <ul>
                  {SAMPLE_RECEIPT.map((r) => (
                    <li key={r.line}>
                      <span className="vt-paper-line">
                        <span>{r.line}</span>
                        <span>{r.paid.toFixed(2)}</span>
                      </span>
                      <span className="vt-each">{coins(r.paid / r.count)} each</span>
                    </li>
                  ))}
                </ul>
                <p className="vt-paper-line vt-paper-total">
                  <span>TOTAL</span>
                  <span>{SAMPLE_RECEIPT.reduce((s, r) => s + r.paid, 0).toFixed(2)}</span>
                </p>
              </div>
              <div className="vt-slot-plate" aria-hidden />
              <figcaption>Sample receipt</figcaption>
            </figure>
          </div>
        </section>

        {/* The app itself */}
        <section className="vt-app">
          <div className="vt-wrap">
            <h2>What shows up on your phone</h2>
            <div className="vt-screens">
              <figure className="vt-screen-tall">
                <figcaption>
                  <h3>Which items earn their slot</h3>
                  <p>Every product, with what one costs you and what one keeps.</p>
                </figcaption>
                <img
                  src="/landing/items.webp"
                  width="750"
                  height="1143"
                  loading="lazy"
                  decoding="async"
                  alt="The product list in the app. Onion rings cost 38 cents a unit and make $1.62 profit. Caramel candy bars cost $1.09 and make 91 cents."
                />
              </figure>
              <figure>
                <figcaption>
                  <h3>Whether the month made money</h3>
                  <p>You type in the cash and card totals from each machine, and the app takes off what you spent on stock.</p>
                </figcaption>
                <img
                  src="/landing/month.webp"
                  width="840"
                  height="554"
                  loading="lazy"
                  decoding="async"
                  alt="The home screen in the app. November profit $2,714.78, from $4,763.00 in sales and $2,048.22 spent on stock."
                />
              </figure>
              <figure>
                <figcaption>
                  <h3>What a restock should bring back</h3>
                  <p>Each receipt shows the profit in it if everything sells.</p>
                </figcaption>
                <img
                  src="/landing/receipts.webp"
                  width="840"
                  height="814"
                  loading="lazy"
                  decoding="async"
                  alt="The receipts list in the app. A $384.68 Sam’s Club receipt has an estimated profit of $775.32."
                />
              </figure>
            </div>
            <p className="vt-sample">Real screens, sample numbers</p>
          </div>
        </section>

        <section className="vt-chip">
          <div className="vt-wrap vt-chip-grid">
            <div className="vt-copy">
              <h2>Ask Chip instead of digging</h2>
              <p>
                Chip is the AI assistant inside the app. It can see your receipts, products and machine sales, so you can ask it
                the way you’d ask a business partner.
              </p>
              <ul>
                <li>What is my most profitable item?</li>
                <li>Which machine is doing best?</li>
                <li>What should I restock soon?</li>
              </ul>
            </div>
            <figure>
              <img
                src="/landing/chip.webp"
                width="840"
                height="981"
                loading="lazy"
                decoding="async"
                alt="A sample chat. Asked what to stop buying, Chip lists the three weakest items by profit: sandwich crackers, sweet tea and chocolate milk. It suggests giving one cracker row to onion rings."
              />
              <figcaption>Sample conversation</figcaption>
            </figure>
          </div>
        </section>

        {/* An honest look at the alternatives */}
        <section className="vt-compare">
          <div className="vt-wrap">
            <h2>Compared to a spreadsheet or card reader</h2>
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">VendingTrackr</th>
                  <th scope="col">Spreadsheet</th>
                  <th scope="col">Card reader site</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([what, ...cells]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    {cells.map((c, i) => (
                      <td key={i}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="vt-compare-copy">
              <p>
                If your card reader already shows sales by slot, keep it. VendingTrackr covers the other half, which is what the
                stock cost you.
              </p>
              <p>
                And if you run 50 machines with route drivers and a warehouse, you need a full vending management system, not
                this.
              </p>
            </div>
          </div>
        </section>

        <section className="vt-faq" id="questions">
          <div className="vt-wrap vt-faq-grid">
            <h2>Questions before you start</h2>
            <div>
              {QUESTIONS.map(([q, a], i) => (
                <details key={q} open={i === 0}>
                  <summary>
                    {q}
                    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
                      <path
                        d="M4 7l6 6 6-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        {/* The bottom of the machine: whatever the visitor vended is waiting here */}
        <section className="vt-base" ref={bottomAct}>
          <div className="vt-wrap vt-base-grid">
            <div>
              <h2>Start with your last store receipt</h2>
              <p className="vt-lead">
                Make an account, upload one receipt and set your sell prices. You’ll see what you keep on everything in that cart.
              </p>
              <div className="vt-act">
                <Start />
                <p>
                  <strong>{PRO.freeReceipts} receipts free.</strong> No credit card required.
                  <span className="vt-after">{`$${PRO.price}/month after your ${PRO.freeReceipts} free receipts.`}</span>
                </p>
              </div>
            </div>
            <figure className="vt-bin-wrap">
              <div className="vt-bin" aria-hidden>
                <Product id={vended.id} className={`vt-bin-item is-${vended.id}`} />
                <div className="vt-flap">
                  <span>Push</span>
                </div>
              </div>
              <figcaption>Don’t forget your {inSentence(vended)}</figcaption>
            </figure>
          </div>
        </section>
      </main>

      <div className={`vt-dock${dock ? " is-on" : ""}`} aria-hidden={!dock}>
        <p>
          <strong>{PRO.freeReceipts} receipts free.</strong> No credit card required.
        </p>
        <Link to={SIGN_UP} className="vt-start" tabIndex={dock ? 0 : -1}>
          Start free
        </Link>
      </div>

      <footer className="vt-kick">
        <div className="vt-wrap">
          <span>© 2026 VendingTrackr</span>
          <span>Built by a vending operator in North Texas</span>
          <Link to="/pricing">Pricing</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/refunds">Refunds</Link>
          <Link to={SIGN_IN}>Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
