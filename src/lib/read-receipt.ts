import { supabase } from "@/integrations/supabase/client";

export interface ReadFailure {
  message: string;
  /** Why it stopped, e.g. "free_used". Only set when the server gave a reason. */
  code?: string;
  /** The upload was taken back out, so there is no receipt left to look at. */
  removed: boolean;
}

const REMOVED_CODES = ["free_used", "too_fast", "day_limit", "month_limit", "busy"];

/** Asks the server to read an uploaded receipt. Returns null when it worked. */
export async function readReceipt(receiptId: string, filePath: string): Promise<ReadFailure | null> {
  const { error } = await supabase.functions.invoke("parse-receipt", {
    body: { receipt_id: receiptId, file_path: filePath },
  });
  if (!error) return null;

  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    const body = await response.json().catch(() => null);
    if (body?.error) {
      return { message: body.error, code: body.code, removed: REMOVED_CODES.includes(body.code) };
    }
  }
  return { message: "Lost the connection while reading that receipt. Check your receipts list before you try again.", removed: false };
}
