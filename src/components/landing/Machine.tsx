import { useCallback, useEffect, useRef, useState } from "react";
import { ITEMS, Item, coins, dollars, each, inSentence, keeps } from "./items";
import { Product } from "./ProductArt";

// The front of the machine: stocked slots on one side, the display on the other.
// Pressing a slot vends the item and loads its numbers. Every number on the display can be typed over.

const FIRST = ITEMS[1]; // onion rings

const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Digits and one decimal point, the way a keypad would take them. */
function typed(raw: string, decimals: number, whole: number): string {
  const v = raw.replace(/[^0-9.]/g, "");
  const [a = "", ...rest] = v.split(".");
  if (!rest.length || decimals === 0) return a.slice(0, whole);
  return `${a.slice(0, whole)}.${rest.join("").slice(0, decimals)}`;
}

/** Runs the result up from zero each time something vends, like a register. */
function useRunUp(target: number | null, run: number) {
  const [shown, setShown] = useState<number | null>(target);
  const lastRun = useRef(0);
  useEffect(() => {
    if (target === null || run === lastRun.current || calm()) {
      lastRun.current = run;
      setShown(target);
      return;
    }
    lastRun.current = run;
    // Timed from the first frame. A frame can be stamped earlier than performance.now(), which ran the sum below zero.
    let start: number | null = null;
    let frame = 0;
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = Math.min(1, Math.max(0, (now - start) / 620));
      setShown(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setShown(target);
    };
  }, [target, run]);
  return shown;
}

const Coil = () => (
  <svg viewBox="0 0 120 120" className="vt-coil" aria-hidden focusable="false">
    <g fill="none" strokeLinecap="round">
      <circle cx="60" cy="52" r="46" stroke="#53665b" strokeWidth="3" />
      <circle cx="60" cy="56" r="50" stroke="#7d9186" strokeWidth="3.4" />
      <g className="vt-coil-end">
        <path d="M60 114A54 54 0 1 1 112 74" stroke="#a9bab0" strokeWidth="4.4" />
        <path d="M60 113A53 53 0 1 1 111 74" stroke="#e6eee9" strokeWidth="1.2" />
      </g>
    </g>
  </svg>
);

const Slot = ({ item, on, vendKey, onPress }: { item: Item; on: boolean; vendKey: number; onPress: (i: Item) => void }) => {
  const [vending, setVending] = useState(false);
  const seen = useRef(0);

  useEffect(() => {
    if (!vendKey || vendKey === seen.current) return;
    seen.current = vendKey;
    if (!calm()) setVending(true);
  }, [vendKey]);

  return (
    <li className={`vt-slot${vending ? " is-vending" : ""}`}>
      <button
        type="button"
        aria-pressed={on}
        aria-label={`${item.code}, ${item.name}. Sells for ${dollars(item.price)}, you keep ${dollars(keeps(item))}.`}
        onClick={() => onPress(item)}
      >
        <span className="vt-bay">
          <Coil />
          <Product id={item.id} className="vt-pack vt-pack-next" />
          <span className="vt-pack-front" onAnimationEnd={() => setVending(false)}>
            <Product id={item.id} className="vt-pack" />
          </span>
        </span>
        <span className="vt-lip">
          <span className="vt-tag">
            <span className="vt-tag-price">
              <span className="vt-tag-code">{item.code}</span>
              {dollars(item.price)}
            </span>
            <span className="vt-tag-keep">
              <span className="vt-wide">you </span>keep {dollars(keeps(item))}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
};

const Field = ({
  id,
  long,
  short,
  money,
  value,
  onChange,
  decimals,
  whole,
}: {
  id: string;
  long: string;
  short: string;
  money?: boolean;
  value: string;
  onChange: (v: string) => void;
  decimals: number;
  whole: number;
}) => (
  <label className="vt-field" htmlFor={id}>
    <span className="vt-field-name">
      <span className="vt-wide">{long}</span>
      <span className="vt-tight" aria-hidden>
        {short}
      </span>
    </span>
    <span className="vt-field-box">
      {money && <span aria-hidden>$</span>}
      <input
        id={id}
        type="text"
        inputMode={decimals ? "decimal" : "numeric"}
        autoComplete="off"
        aria-label={long}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(typed(e.target.value, decimals, whole))}
      />
    </span>
  </label>
);

export const Machine = ({ onVend }: { onVend: (item: Item) => void }) => {
  const [item, setItem] = useState<Item | null>(FIRST);
  const [box, setBox] = useState(FIRST.box.toFixed(2));
  const [count, setCount] = useState(String(FIRST.count));
  const [price, setPrice] = useState(FIRST.price.toFixed(2));
  const [vend, setVend] = useState<{ code: string; n: number }>({ code: "", n: 0 });
  const touched = useRef(false);

  const press = useCallback(
    (next: Item) => {
      touched.current = true;
      setItem(next);
      setBox(next.box.toFixed(2));
      setCount(String(next.count));
      setPrice(next.price.toFixed(2));
      setVend((v) => ({ code: next.code, n: v.n + 1 }));
      onVend(next);
    },
    [onVend],
  );

  // One vend on arrival, so it is clear the machine works. Skipped if the visitor got there first.
  useEffect(() => {
    if (calm()) return;
    const t = window.setTimeout(() => {
      if (!touched.current) setVend((v) => ({ code: FIRST.code, n: v.n + 1 }));
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  const type = (set: (v: string) => void) => (v: string) => {
    touched.current = true;
    setItem(null);
    set(v);
  };

  const b = parseFloat(box);
  const c = parseInt(count, 10);
  const p = parseFloat(price);
  const ready = b > 0 && c > 0 && p > 0;
  const one = ready ? each({ box: b, count: c }) : 0;
  const keep = ready ? p - one : null;
  const shown = useRunUp(keep, vend.n);
  const costShare = ready ? Math.min(100, (one / p) * 100) : 0;

  const note = !ready
    ? "Fill in all three to see what you keep"
    : keep! < 0.005
      ? `Each one costs you ${coins(one)}, so there’s nothing left`
      : `${coins(one)} for the ${item ? inSentence(item) : "item"}, ${coins(keep!)} for you`;

  return (
    <div className="vt-front">
      <p className="vt-how">Press a slot, or type in a box you just bought</p>

      <div className="vt-panel">
        <div className="vt-lcd" role="group" aria-label="What you keep on one item">
          <p className="vt-lcd-item">
            {item ? (
              <>
                <span>{item.code}</span> {item.name}
              </>
            ) : (
              <>Your item</>
            )}
          </p>
          <div className="vt-fields">
            <Field
              id="vt-box"
              long="Paid for the box"
              short="Box"
              money
              value={box}
              onChange={type(setBox)}
              decimals={2}
              whole={3}
            />
            <Field
              id="vt-count"
              long="How many in it"
              short="Count"
              value={count}
              onChange={type(setCount)}
              decimals={0}
              whole={3}
            />
            <Field
              id="vt-price"
              long="You sell it for"
              short="Price"
              money
              value={price}
              onChange={type(setPrice)}
              decimals={2}
              whole={2}
            />
          </div>
          <div className="vt-keep">
            <span className="vt-keep-name">You keep</span>
            <span className={`vt-keep-sum${keep !== null && keep < 0.005 ? " is-loss" : ""}`} aria-hidden>
              <span>{shown !== null && shown < 0 ? "-$" : "$"}</span>
              {shown === null ? "-.--" : Math.abs(shown).toFixed(2)}
            </span>
          </div>
          <div className="vt-split" aria-hidden>
            <span style={{ transform: `scaleX(${costShare / 100})` }} />
          </div>
          <p className="vt-lcd-note" aria-live="polite">
            {note}
          </p>
        </div>
      </div>

      <div className="vt-glass">
        <ul className="vt-shelves" aria-label="Items in the machine">
          {ITEMS.map((i) => (
            <Slot key={i.code} item={i} on={item?.code === i.code} vendKey={vend.code === i.code ? vend.n : 0} onPress={press} />
          ))}
        </ul>
      </div>

      <p className="vt-fine">
        These are real costs and prices from the three machines I run, before card fees, commission and anything that expires.
      </p>
    </div>
  );
};
