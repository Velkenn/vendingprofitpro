import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const STORE_URL = "https://payhip.com/VendingWithReceipts";
const COUNT_HOSTNAMES = new Set([
  "vendingtrackr.com",
  "www.vendingtrackr.com",
  "app.vendingtrackr.com",
]);

export default function KitRedirect() {
  const hasStarted = useRef(false);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;

    let hasForwarded = false;
    const forward = () => {
      if (hasForwarded) return;
      hasForwarded = true;
      window.location.replace(STORE_URL);
    };

    window.setTimeout(forward, 800);

    const recordAndForward = async () => {
      try {
        if (COUNT_HOSTNAMES.has(window.location.hostname)) {
          await supabase.rpc("record_link_visit", { p_slug: "kit" });
        }
      } catch {
        // Tracking must never block the redirect.
      } finally {
        forward();
      }
    };

    void recordAndForward();
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-center text-foreground">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Taking you to the store...</p>
        <a href={STORE_URL} className="text-sm text-primary underline">
          {STORE_URL}
        </a>
      </div>
    </main>
  );
}
