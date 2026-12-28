import { useReceiptPlan } from "@/hooks/use-receipt-plan";

/** "2 of 3 free receipts left". Only free accounts see it. */
export default function ReceiptsLeft({ onGetPro }: { onGetPro: () => void }) {
  const { plan, left } = useReceiptPlan();
  if (plan?.plan !== "free" || left === null) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {left} of {plan.limit} free receipts left.{" "}
      <button type="button" onClick={onGetPro} className="font-medium text-primary underline underline-offset-2">
        See Pro
      </button>
    </p>
  );
}
