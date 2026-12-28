// The items stocked in the landing page machine.
// Box prices, counts and sell prices are real, from Stephen's own machines (2026).
// Names are generic on purpose, and the packaging is invented.

export type ItemId =
  "chips" | "rings" | "candy" | "bun" | "crackers" | "jerky" | "pbj" | "tray" | "sub" | "shake" | "energy" | "soda";

export interface Item {
  code: string;
  id: ItemId;
  name: string;
  /** What the box cost at the store */
  box: number;
  /** How many singles are in it */
  count: number;
  /** The price on the machine */
  price: number;
}

export const ITEMS: Item[] = [
  { code: "A1", id: "chips", name: "Chips", box: 18.48, count: 50, price: 1.5 },
  { code: "A2", id: "rings", name: "Onion rings", box: 18.98, count: 50, price: 2 },
  { code: "A3", id: "candy", name: "Candy bar", box: 52.48, count: 48, price: 2 },
  { code: "A4", id: "bun", name: "Honey bun", box: 7.18, count: 12, price: 2 },
  { code: "A5", id: "crackers", name: "Crackers", box: 11.98, count: 40, price: 1 },
  { code: "A6", id: "jerky", name: "Jerky", box: 17.98, count: 9, price: 5 },
  { code: "B1", id: "pbj", name: "PB&J", box: 14.87, count: 24, price: 2 },
  { code: "B2", id: "tray", name: "Meat and cheese", box: 2.78, count: 1, price: 5 },
  { code: "B3", id: "sub", name: "Cold sub", box: 5.24, count: 1, price: 8 },
  { code: "B4", id: "shake", name: "Protein shake", box: 26.64, count: 15, price: 5 },
  { code: "B5", id: "energy", name: "Energy drink", box: 42.48, count: 24, price: 4 },
  { code: "B6", id: "soda", name: "Soda", box: 10.97, count: 24, price: 1 },
];

export const itemById = (id: ItemId) => ITEMS.find((i) => i.id === id)!;

/** What one costs, and what is left of the price after that. */
export const each = (i: Pick<Item, "box" | "count">) => i.box / i.count;
export const keeps = (i: Item) => i.price - each(i);

export const dollars = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;

/** 38¢ under a dollar, $1.09 above it. */
export const coins = (n: number) => {
  const c = Math.round(Math.abs(n) * 100);
  return c < 100 ? `${n < 0 ? "-" : ""}${c}¢` : dollars(n);
};

/** How the item reads in the middle of a sentence. */
export const inSentence = (i: Item) => (i.id === "pbj" ? i.name : i.name.toLowerCase());
