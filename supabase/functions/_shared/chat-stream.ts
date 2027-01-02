// Relays an AI answer to the app as it arrives, and hands over the whole text at the end.
// No imports, so Deno and Vitest can both load this file.

/**
 * `pick` takes the new text out of one provider event. `onEnd` gets everything said so far:
 * finished is false when the person left before the answer was complete.
 */
export function relayAnswer(
  source: ReadableStream<Uint8Array>,
  pick: (event: any) => string | null | undefined,
  onEnd: (answer: string, finished: boolean) => Promise<void>,
): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let answer = "";
  let ended = false;

  const end = async (finished: boolean) => {
    if (ended) return;
    ended = true;
    // Bookkeeping must never cost someone their answer.
    try { await onEnd(answer, finished); } catch (e) { console.error("chip-chat after-answer step failed:", e); }
  };

  const textOf = (line: string): string => {
    if (!line.startsWith("data: ")) return "";
    const json = line.slice(6).trim();
    if (!json || json === "[DONE]") return "";
    try { return pick(JSON.parse(json)) || ""; } catch { return ""; }
  };

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      // Keep reading until there is something to send: a pull that sends nothing isn't called again.
      for (;;) {
        const { done, value } = await reader.read();
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        // A chunk can stop in the middle of a line. The rest of it is in the next chunk.
        buffer = done ? "" : lines.pop() ?? "";
        const text = lines.map(textOf).join("");
        if (text) {
          answer += text;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
        }
        if (done) {
          await end(true);
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
          return;
        }
        if (text) return;
      }
    },
    async cancel(reason) {
      await end(false);
      await reader.cancel(reason).catch(() => {});
    },
  });
}
