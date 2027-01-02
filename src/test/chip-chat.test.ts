import { describe, it, expect, vi } from "vitest";
import { relayAnswer } from "../../supabase/functions/_shared/chat-stream";
import { checkReceipt } from "@/lib/receipt-math";

const bytes = (s: string) => new TextEncoder().encode(s);
const from = (chunks: Uint8Array[]) => new ReadableStream<Uint8Array>({
  start(c) { chunks.forEach((x) => c.enqueue(x)); c.close(); },
});
const event = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
const pick = (e: any) => e.choices?.[0]?.delta?.content;
const shown = (sse: string) => sse.split("\n").filter((l) => l.startsWith("data: {")).map((l) => pick(JSON.parse(l.slice(6)))).join("");

describe("Chip's answer", () => {
  it("keeps every word wherever the chunks happen to break, including inside a character", async () => {
    const all = bytes(event("You keep ") + event("38¢ ") + event("each.") + "data: [DONE]\n\n");
    for (let size = 1; size <= all.length; size++) {
      const chunks = []; for (let i = 0; i < all.length; i += size) chunks.push(all.slice(i, i + size));
      const end = vi.fn().mockResolvedValue(undefined);
      const out = await new Response(relayAnswer(from(chunks), pick, end)).text();
      expect(shown(out)).toBe("You keep 38¢ each.");
      expect(out.endsWith("data: [DONE]\n\n")).toBe(true);
      expect(end).toHaveBeenCalledExactlyOnceWith("You keep 38¢ each.", true);
    }
  });
  it("still delivers the answer when saving fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await new Response(relayAnswer(from([bytes(event("Hi"))]), pick, () => Promise.reject(new Error("db down")))).text();
    expect(shown(out)).toBe("Hi");
    log.mockRestore();
  });
  it("saves what was said so far when someone leaves", async () => {
    const end = vi.fn().mockResolvedValue(undefined);
    const open = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes(event("Half"))); } });
    const reader = relayAnswer(open, pick, end).getReader();
    await reader.read(); await reader.cancel();
    expect(end).toHaveBeenCalledExactlyOnceWith("Half", false);
  });
});

describe("spreadsheet receipts", () => {
  const base = { lines: [{ kind: "product" as const, line_total: 20, qty: 24 }], subtotal: null, tax: null, total: 20,
    headerCount: 1, cutOff: false, dateFound: true, duplicate: false, linesToCheck: 0 };
  it("aren't flagged for having no subtotal, but photos and PDFs are", () => {
    expect(checkReceipt({ ...base, readMethod: "csv" }).ok).toBe(true);
    expect(checkReceipt({ ...base, readMethod: "ai" }).reasons).toContain("no_subtotal");
  });
});
