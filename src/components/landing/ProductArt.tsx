import type { ReactNode } from "react";
import type { ItemId } from "./items";

// Snack and drink packaging for the landing page machine, drawn in code.
// Every design is invented. Each one sits on a 120 x 150 box with its base at y=148.

type P = { children?: ReactNode };

/** A seal across the end of a bag, with a pinked outer edge. */
const seal = (l: number, r: number, inner: number, outer: number, teeth: number) => {
  const w = (r - l) / teeth;
  const tip = outer < inner ? outer - 2.4 : outer + 2.4;
  let d = `M${l} ${inner}L${l} ${outer}`;
  for (let i = 0; i < teeth; i++) d += `L${(l + w * (i + 0.5)).toFixed(2)} ${tip}L${(l + w * (i + 1)).toFixed(2)} ${outer}`;
  return `${d}L${r} ${inner}Z`;
};

const ridges = (l: number, r: number, y0: number, y1: number, step = 4) => {
  let d = "";
  for (let x = l + step; x < r - 1; x += step) d += `M${x} ${y0}V${y1}`;
  return d;
};

const pillow = (l: number, r: number, t: number, b: number, k: number) => {
  const h = b - t;
  return `M${l} ${t}C${l - k} ${t + h * 0.28} ${l - k} ${t + h * 0.72} ${l} ${b}L${r} ${b}C${r + k} ${t + h * 0.72} ${r + k} ${t + h * 0.28} ${r} ${t}Z`;
};

/** A pillow bag: two crimped seals, a puffed body and the light it catches. */
const Bag = ({
  c,
  dark,
  l = 14,
  r = 106,
  t = 16,
  b = 138,
  children,
}: P & {
  c: string;
  dark: string;
  l?: number;
  r?: number;
  t?: number;
  b?: number;
}) => {
  const body = pillow(l, r, t, b, 5);
  const teeth = Math.round((r - l) / 6.5);
  return (
    <>
      <path d={seal(l, r, t + 1, t - 9, teeth)} fill={dark} />
      <path d={seal(l, r, b - 1, b + 8, teeth)} fill={dark} />
      <path d={ridges(l, r, t - 8, t) + ridges(l, r, b, b + 8)} stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
      <path d={body} fill={c} />
      {children}
      <path d={body} fill="url(#vt-puff-x)" />
      <path d={body} fill="url(#vt-puff-y)" />
      <path
        d={`M${l + 4} ${t + 14}c-4 ${(b - t) * 0.26}-4 ${(b - t) * 0.46}-1 ${(b - t) * 0.7}c4-${(b - t) * 0.2} 5-${(b - t) * 0.5} 1-${(b - t) * 0.7}z`}
        fill="#fff"
        opacity=".4"
      />
      <path
        d={`M${l + 18} ${t}l5 9l3-9zM${l + 46} ${t}l3 12l4-12zM${r - 26} ${t}l2 10l5-10zM${l + 24} ${b}l4-9l4 9zM${r - 34} ${b}l3-11l4 11z`}
        fill="#000"
        opacity=".13"
      />
    </>
  );
};

/** A drink can. w is half its width. */
const Can = ({ c, x = 60, w, t, children }: P & { c: string; x?: number; w: number; t: number }) => {
  const b = 146;
  const body = `M${x - w} ${t + 11}Q${x - w} ${t + 5} ${x - w + 5} ${t + 3}H${x + w - 5}Q${x + w} ${t + 5} ${x + w} ${t + 11}V${b - 7}Q${x + w} ${b - 2} ${x + w - 6} ${b}Q${x} ${b + 3} ${x - w + 6} ${b}Q${x - w} ${b - 2} ${x - w} ${b - 7}Z`;
  return (
    <>
      <ellipse cx={x} cy={b} rx={w - 4} ry="3" fill="#6f7b75" />
      <path d={body} fill={c} />
      {children}
      <path d={body} fill="url(#vt-round)" />
      <ellipse cx={x} cy={t + 3} rx={w - 4} ry="4" fill="#8d9a93" />
      <ellipse cx={x} cy={t + 2} rx={w - 5} ry="3.2" fill="#e4eae6" />
      <ellipse cx={x} cy={t + 2.4} rx={w - 9} ry="2" fill="#aab6af" />
    </>
  );
};

const Word = ({
  x,
  y,
  size,
  fill,
  w,
  rotate,
  children,
  anchor = "middle",
}: {
  x: number;
  y: number;
  size: number;
  fill: string;
  w?: number;
  rotate?: number;
  children: string;
  anchor?: "middle" | "start";
}) => (
  <text
    x={x}
    y={y}
    fontSize={size}
    fill={fill}
    textAnchor={anchor}
    textLength={w}
    lengthAdjust="spacingAndGlyphs"
    transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
    className="vt-pack-word"
  >
    {children}
  </text>
);

const Crisp = ({ x, y, r, s = 1 }: { x: number; y: number; r: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <ellipse rx="17" ry="11.5" fill="#e3a93c" />
    <ellipse rx="15" ry="9.6" fill="#f7cf6b" />
    <path d="M-9 -3q5 -4 9 0t9 -1M-8 3q4 -3 8 0t8 -1" stroke="#e3a93c" strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </g>
);

const Ring = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g fill="none">
    <circle cx={x} cy={y} r={r} stroke="#b97c2e" strokeWidth="9" />
    <circle cx={x} cy={y} r={r} stroke="#f0c878" strokeWidth="6" />
    <circle cx={x} cy={y} r={r + 0.8} stroke="#fbe6b4" strokeWidth="1.4" strokeDasharray="5 7" />
  </g>
);

const ART: Record<ItemId, ReactNode> = {
  chips: (
    <Bag c="#d8412d" dark="#b7301f">
      <Word x={60} y={63} size={40} w={76} fill="#fff4dc" rotate={-7}>
        Chips
      </Word>
      <path d="M22 76Q60 60 100 66" stroke="#fff4dc" strokeWidth="3" fill="none" strokeLinecap="round" />
      <Crisp x={42} y={104} r={-18} />
      <Crisp x={78} y={100} r={14} />
      <Crisp x={60} y={117} r={-4} s={1.08} />
    </Bag>
  ),
  rings: (
    <Bag c="#1c8f86" dark="#15746d">
      <Word x={60} y={49} size={27} w={64} fill="#fdf6e3">
        Onion
      </Word>
      <Word x={60} y={73} size={27} w={64} fill="#fdf6e3">
        rings
      </Word>
      <Ring x={42} y={106} r={14} />
      <Ring x={77} y={101} r={12} />
      <Ring x={65} y={117} r={10} />
    </Bag>
  ),
  candy: (
    <Bag c="#74305f" dark="#59234a" l={34} r={86} t={14} b={138}>
      <path d="M29 34L91 24V40L29 50Z" fill="#f4b8c4" />
      <path d="M29 112L91 102V118L29 128Z" fill="#f4b8c4" />
      <Word x={69} y={106} size={27} w={60} fill="#fff4dc" rotate={-90} anchor="start">
        Candy
      </Word>
    </Bag>
  ),
  bun: (
    <g>
      <path
        d="M10 66l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4h10V66zM110 66l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4l3 4l-3 4h-10V66z"
        fill="#c9801d"
      />
      <path d="M18 62Q60 54 102 62V146Q60 151 18 146Z" fill="#efa733" />
      <Word x={60} y={80} size={21} w={72} fill="#5a2c10">
        Honey bun
      </Word>
      <circle cx="60" cy="114" r="27" fill="#fff1cf" />
      <circle cx="60" cy="115" r="23.5" fill="#a9632a" />
      <circle cx="60" cy="113.6" r="22.4" fill="#d08a45" />
      <path
        d="M60 114a4 4 0 1 1 4-4a9 9 0 1 1-13 8a14 14 0 1 1 23 8"
        stroke="#8f4f1e"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M44 106q8-13 24-11M50 129q12 5 22-3"
        stroke="#fdf3dc"
        strokeWidth="3.4"
        fill="none"
        strokeLinecap="round"
        opacity=".9"
      />
      <path d="M18 62Q60 54 102 62V146Q60 151 18 146Z" fill="url(#vt-puff-x)" />
      <path d="M24 72q-3 30 0 62q5-30 0-62z" fill="#fff" opacity=".45" />
    </g>
  ),
  crackers: (
    <g>
      {[18, 50, 82, 114].map((y) => (
        <g key={y}>
          <rect x="30" y={y + 5} width="60" height="27" rx="5" fill="#8f5120" />
          <rect x="30" y={y} width="60" height="27" rx="5" fill="#eda23e" />
          <path
            d={`M42 ${y + 8}h.1M54 ${y + 8}h.1M66 ${y + 8}h.1M78 ${y + 8}h.1M48 ${y + 18}h.1M60 ${y + 18}h.1M72 ${y + 18}h.1`}
            stroke="#b46b1f"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path d={seal(24, 96, 14, 7, 11) + seal(24, 96, 145, 148, 11)} fill="#cfe0f2" opacity=".55" />
      <rect x="24" y="14" width="72" height="132" rx="4" fill="#dcebf7" opacity=".2" />
      <path d="M23 60H97V104H23Z" fill="#2a52b8" />
      <path d="M23 64H97M23 100H97" stroke="#fff" strokeWidth="1.6" />
      <Word x={60} y={89} size={21} w={62} fill="#fff">
        Crackers
      </Word>
      <path d="M23 60H97V104H23Z" fill="url(#vt-puff-x)" />
      <path d="M28 18v122" stroke="#fff" strokeWidth="3.4" opacity=".5" strokeLinecap="round" />
      <path d="M90 22v36" stroke="#fff" strokeWidth="2" opacity=".35" strokeLinecap="round" />
    </g>
  ),
  jerky: (
    <Bag c="#43291d" dark="#2f1b12" l={20} r={100} t={30} b={138}>
      <rect x="52" y="24" width="16" height="4.6" rx="2.3" fill="#0c1a13" />
      <Word x={60} y={66} size={31} w={62} fill="#f3b04a">
        Jerky
      </Word>
      <path d="M28 78Q60 70 92 78V122Q60 131 28 122Z" fill="#d9c3a0" />
      <path
        d="M33 88q14-8 28-2t27-3l1 9q-14 5-28 0t-27 4zM32 103q15-6 29-1t28-3v9q-14 4-28 0t-28 3zM36 117q14-5 26-1t24-3l-2 8q-12 3-23 1t-22 1z"
        fill="#7d2d1c"
      />
      <path
        d="M38 90q12-5 22-1M66 104q10 2 18 0M42 118q10-3 18 0"
        stroke="#b65a3a"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
      />
    </Bag>
  ),
  pbj: (
    <Bag c="#7fbbe4" dark="#5f9fcc" l={14} r={106} t={42} b={138}>
      <Word x={60} y={77} size={33} w={72} fill="#4b1f5e">
        PB&amp;J
      </Word>
      <path d="M32 97q-5-12 8-12h40q13 0 8 12v26q0 7-7 7H39q-7 0-7-7z" fill="#b87a3c" />
      <path d="M36 98q-4-9 6-9h36q10 0 6 9v23q0 5-5 5H41q-5 0-5-5z" fill="#f3d9a6" />
      <path d="M42 104q-3-9 8-9h22q9 0 7 9t2 12q-4 6-20 5t-18-4q-3-6-1-13z" fill="#7a2b72" />
      <path d="M48 101q8-3 14 0" stroke="#c78bc2" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </Bag>
  ),
  tray: (
    <g>
      <rect x="6" y="58" width="108" height="90" rx="9" fill="#c9d3cc" />
      <rect x="6" y="56" width="108" height="89" rx="9" fill="#f2f5f1" />
      <rect x="12" y="84" width="40" height="55" rx="6" fill="#d5ddd6" />
      <rect x="56" y="84" width="24" height="55" rx="6" fill="#d5ddd6" />
      <rect x="84" y="84" width="24" height="55" rx="6" fill="#d5ddd6" />
      {[
        [26, 98],
        [38, 109],
        [26, 122],
      ].map(([x, y]) => (
        <g key={y}>
          <circle cx={x} cy={y} r="12" fill="#8f2f2a" />
          <circle cx={x} cy={y - 0.8} r="11" fill="#c4544a" />
          <path
            d={`M${x - 5} ${y - 4}h.1M${x + 4} ${y - 5}h.1M${x} ${y + 1}h.1M${x - 4} ${y + 5}h.1M${x + 6} ${y + 3}h.1`}
            stroke="#f3cfc4"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      ))}
      {[89, 102, 115, 127].map((y, i) => (
        <g key={y}>
          <rect x={59 + (i % 2) * 3} y={y} width="15" height="10.5" rx="2.4" fill="#d6952a" />
          <rect x={59 + (i % 2) * 3} y={y - 1.4} width="15" height="10.5" rx="2.4" fill="#f7c24b" />
        </g>
      ))}
      {[88, 105, 122].map((y) => (
        <g key={y}>
          <rect x="87" y={y} width="18" height="14.5" rx="3" fill="#e0a65c" />
          <path d={`M92 ${y + 5}h.1M100 ${y + 5}h.1M96 ${y + 10}h.1`} stroke="#a9702d" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      ))}
      <path d="M6 65q0-9 9-9h90q9 0 9 9v13H6z" fill="#2f7d4d" />
      <Word x={60} y={73} size={16} w={88} fill="#fff">
        Meat and cheese
      </Word>
      <path d="M12 86L44 140H28L12 113z" fill="#fff" opacity=".28" />
      <path d="M84 84h12l12 20v14z" fill="#fff" opacity=".22" />
    </g>
  ),
  sub: (
    <g>
      <rect x="4" y="66" width="112" height="82" rx="8" fill="#dfeae6" opacity=".3" />
      <path d="M10 98q0-20 22-20h56q22 0 22 20v3H10z" fill="#b87333" />
      <path d="M12 97q0-17 21-17h54q21 0 21 17z" fill="#dda055" />
      <path d="M32 84l7 8M50 82l7 8M68 82l7 8M86 84l6 7" stroke="#b87333" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M8 101q6 9 12 2t12 2t12-1t12 2t12-2t12 1t12-1t12 0t10-3v7H8z" fill="#7fb84a" />
      <path d="M10 108h100l-8 6H88l-8 5l-9-5H46l-8 5l-9-5H16z" fill="#f7c64c" />
      <path d="M9 112q10 7 20 2t20 2t20-2t20 2t20-2v7H9z" fill="#e58a8f" />
      <path d="M10 119h100v7q0 12-14 12H24q-14 0-14-12z" fill="#d39449" />
      <path d="M44 72h32v76H44z" fill="#fff" />
      <path d="M44 72h32v7H44zM44 141h32v7H44z" fill="#cf3f2e" />
      <Word x={60} y={106} size={22} w={26} fill="#23382d">
        Cold
      </Word>
      <Word x={60} y={127} size={22} w={24} fill="#23382d">
        sub
      </Word>
      <rect x="4" y="66" width="112" height="82" rx="8" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" />
      <path d="M12 72h20L14 118q-3-20-2-46z" fill="#fff" opacity=".34" />
    </g>
  ),
  shake: (
    <g>
      <path d="M46 24h28v7q0 5 5 9q9 7 9 18v80q0 9-9 9H41q-9 0-9-9V58q0-11 9-18q5-4 5-9z" fill="#fbf4e6" />
      <path d="M32 84q14-10 28 0t28-1v55q0 9-9 9H41q-9 0-9-9z" fill="#6b3d28" />
      <path d="M32 84q14-10 28 0t28-1v6q-14 10-28 1t-28 0z" fill="#a5694a" />
      <Word x={60} y={70} size={17} w={44} fill="#4b2817">
        Protein
      </Word>
      <Word x={60} y={121} size={24} w={44} fill="#fbf4e6">
        shake
      </Word>
      <path d="M46 24h28v7q0 5 5 9q9 7 9 18v80q0 9-9 9H41q-9 0-9-9V58q0-11 9-18q5-4 5-9z" fill="url(#vt-round)" />
      <rect x="43" y="7" width="34" height="19" rx="3" fill="#3a2015" />
      <path d="M48 9v15M53 9v15M58 9v15M63 9v15M68 9v15M73 9v15" stroke="#6d4633" strokeWidth="1.6" />
    </g>
  ),
  energy: (
    <Can c="#f07d1a" w={26} t={8}>
      <path d="M34 92L86 58V146H34Z" fill="#20202c" />
      <path d="M66 20L48 52H59L53 78L75 42H63L71 20Z" fill="#fff4dc" />
      <Word x={60} y={118} size={19} w={42} fill="#ffb24d">
        Energy
      </Word>
      <Word x={60} y={135} size={13} w={26} fill="#fff4dc">
        drink
      </Word>
    </Can>
  ),
  soda: (
    <Can c="#c72f5e" w={31} t={40}>
      <circle cx="42" cy="68" r="6" fill="#f7b6c8" />
      <circle cx="58" cy="60" r="3.6" fill="#f7b6c8" />
      <circle cx="78" cy="70" r="8" fill="#f7b6c8" />
      <circle cx="64" cy="74" r="4.4" fill="#fbd7e0" />
      <Word x={60} y={108} size={29} w={48} fill="#fff6ea">
        Soda
      </Word>
      <circle cx="40" cy="126" r="4" fill="#f7b6c8" />
      <circle cx="54" cy="132" r="6.4" fill="#f7b6c8" />
      <circle cx="76" cy="124" r="5" fill="#fbd7e0" />
    </Can>
  ),
};

/** Defines every pack once. Put it on the page before any <Product>. */
export const ProductSprite = () => (
  <svg width="0" height="0" className="vt-sprite" aria-hidden focusable="false">
    <defs>
      <linearGradient id="vt-puff-x" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity=".2" />
        <stop offset=".16" stopColor="#fff" stopOpacity=".16" />
        <stop offset=".42" stopColor="#fff" stopOpacity="0" />
        <stop offset=".72" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".32" />
      </linearGradient>
      <linearGradient id="vt-puff-y" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity=".18" />
        <stop offset=".14" stopColor="#000" stopOpacity="0" />
        <stop offset=".82" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".26" />
      </linearGradient>
      <linearGradient id="vt-round" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity=".34" />
        <stop offset=".16" stopColor="#000" stopOpacity=".02" />
        <stop offset=".27" stopColor="#fff" stopOpacity=".42" />
        <stop offset=".4" stopColor="#fff" stopOpacity="0" />
        <stop offset=".7" stopColor="#000" stopOpacity=".04" />
        <stop offset="1" stopColor="#000" stopOpacity=".42" />
      </linearGradient>
    </defs>
    {(Object.keys(ART) as ItemId[]).map((id) => (
      <symbol key={id} id={`vt-${id}`} viewBox="0 0 120 150">
        {ART[id]}
      </symbol>
    ))}
  </svg>
);

export const Product = ({ id, className = "" }: { id: ItemId; className?: string }) => (
  <svg viewBox="0 0 120 150" className={className} aria-hidden focusable="false">
    <use href={`#vt-${id}`} />
  </svg>
);
