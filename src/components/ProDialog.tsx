import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CHECKOUT_READY, PRO, openCheckout } from "@/lib/pro";
import { useReceiptPlan } from "@/hooks/use-receipt-plan";

interface ProDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set when it opened because Chip ran out of free questions. */
  forChip?: boolean;
}

export default function ProDialog({ open, onOpenChange, forChip }: ProDialogProps) {
  const { freeUsedUp, plan } = useReceiptPlan();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  // Once a payment has gone through and the plan turns into Pro, this has nothing left to offer.
  const lastPlan = useRef(plan?.plan);
  useEffect(() => {
    const becamePro = plan?.plan === "pro" && lastPlan.current !== undefined && lastPlan.current !== "pro";
    lastPlan.current = plan?.plan;
    if (becamePro && open) onOpenChange(false);
  }, [plan?.plan, open, onOpenChange]);

  const getPro = async () => {
    setOpening(true);
    setError("");
    try {
      await openCheckout();
      // This has to go once the payment page is up. An open dialog blocks taps on everything outside it.
      onOpenChange(false);
    } catch {
      setError("The payment page didn’t open. Try again in a minute.");
    }
    setOpening(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl leading-snug">
            {forChip
              ? `You’ve used this month’s ${PRO.freeChipPerMonth} free Chip questions`
              : freeUsedUp ? `You’ve used your ${PRO.freeReceipts} free receipts` : "Get Pro"}
          </DialogTitle>
          <DialogDescription>
            Pro reads up to {PRO.receiptsPerMonth} receipts a month, from photos or PDFs, and lets you ask Chip up to{" "}
            {PRO.chipPerMonth} questions a month.
          </DialogDescription>
        </DialogHeader>

        <p className="text-3xl font-bold tracking-tight">
          ${PRO.price}
          <span className="text-base font-normal text-muted-foreground"> a month</span>
        </p>

        {CHECKOUT_READY ? (
          <>
            <Button className="h-12 w-full text-base" onClick={getPro} disabled={opening}>
              {opening && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Get Pro
            </Button>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <p className="text-sm text-muted-foreground">
              Renews monthly. Cancel any time in Settings. Paddle handles the payment. By getting Pro you agree to
              the <a href="/terms" target="_blank" className="underline underline-offset-2">terms</a> and{" "}
              <a href="/refunds" target="_blank" className="underline underline-offset-2">refund policy</a>.
            </p>
          </>
        ) : (
          <p className="rounded-lg bg-muted p-3 text-sm">Pro isn’t open yet. It will show up here when it is.</p>
        )}

        <p className="text-sm text-muted-foreground">
          Without Pro, everything in your account stays put, and you can still log sales and import a CSV.
        </p>
      </DialogContent>
    </Dialog>
  );
}
