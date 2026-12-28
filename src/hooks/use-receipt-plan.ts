import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface ReceiptPlan {
  plan: "free" | "pro" | "own_key";
  used: number;
  limit: number | null;
  pro_until: string | null;
  may_use_own_key: boolean;
  chip_used: number;
  chip_limit: number | null;
}

/** The signed-in person's plan and how many receipts they have left. Undefined while loading or if it can't be read. */
export function useReceiptPlan() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: plan } = useQuery({
    queryKey: ["receipt-plan", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_receipt_plan");
      if (error) throw error;
      return data as unknown as ReceiptPlan;
    },
  });
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ["receipt-plan"] }), [queryClient]);

  const left = plan && plan.limit !== null ? Math.max(0, plan.limit - plan.used) : null;
  const chipLeft = plan && plan.chip_limit !== null ? Math.max(0, plan.chip_limit - plan.chip_used) : null;
  return { plan, left, chipLeft, freeUsedUp: plan?.plan === "free" && left === 0, refresh };
}
