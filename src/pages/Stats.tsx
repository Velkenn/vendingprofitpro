import { useQuery } from "@tanstack/react-query";
import { allRows, getCostItems } from "@/lib/receipt-costs";
import { costSummary } from "@/lib/receipt-math";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BarChart3, Package, DollarSign, TrendingUp, Store, ChevronLeft, ChevronRight, Banknote, ChevronRight as ChevronRightIcon, ListChecks, Merge } from "lucide-react";
import { useSKUDetail } from "@/contexts/SKUDetailContext";
import type { Tables } from "@/integrations/supabase/types";
import { startOfWeek, startOfMonth, startOfYear, endOfWeek, endOfMonth, endOfYear, isAfter, isBefore, subWeeks, subMonths, subYears, format, parseISO } from "date-fns";
import { cn, cleanStoreDisplay } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { getReceiptStatus } from "@/lib/receipt-status";
import { useToast } from "@/hooks/use-toast";
type ReceiptItemWithJoins = Tables<"receipt_items"> & {
  skus: Pick<Tables<"skus">, "sku_name" | "sell_price"> | null;
  receipts: Pick<Tables<"receipts">, "receipt_date" | "vendor" | "store_location">;
};

type SkuStats = {
  sku_id: string;
  sku_name: string;
  total_units: number;
  avg_unit_cost: number;
  last_cost?: number | null;
  unknown_lines?: number;
  profit_per_unit: number;
  total_spend: number;
  sell_price: number | null;
};

type BusinessMetrics = {
  total_spend: number;
  total_revenue: number;
  total_profit: number;
  avg_unit_cost: number;
  total_units: number;
};

type MachineSale = {
  id: string;
  date: string;
  cash_amount: number;
  credit_amount: number;
};

type StoreSpend = {
  store: string;
  total: number;
  percentage: number;
};

type TimeFilter = "week" | "month" | "year" | "lifetime" | "q1" | "q2" | "q3" | "q4";

export default function Stats() {
  const { user } = useAuth();
  const { openSKUDetail } = useSKUDetail();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<ReceiptItemWithJoins[]>([]);
  const [machineSales, setMachineSales] = useState<MachineSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("lifetime");
  const [periodOffset, setPeriodOffset] = useState(0);
  const [selectedStore, setSelectedStore] = useState<string | null>(null);
  const [storeReceipts, setStoreReceipts] = useState<Tables<"receipts">[]>([]);
  const [storeReceiptsLoading, setStoreReceiptsLoading] = useState(false);

  // Store merge state
  const [storeSelectMode, setStoreSelectMode] = useState(false);
  const [selectedStores, setSelectedStores] = useState<Set<string>>(new Set());
  const [storeMergeDialogOpen, setStoreMergeDialogOpen] = useState(false);
  const [survivorStore, setSurvivorStore] = useState<string | null>(null);
  const [storeMerging, setStoreMerging] = useState(false);
  const [weekStartDay, setWeekStartDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(0);

  useEffect(() => { setPeriodOffset(0); }, [timeFilter]);

  useEffect(() => {
    if (!user) return;
    supabase.from("user_settings").select("week_start_day").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (data) setWeekStartDay(data.week_start_day as 0 | 1 | 2 | 3 | 4 | 5 | 6);
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const PAGE = 1000;
    const MAX_ITERATIONS = 50;

    const fetchAllItems = async () => (await getCostItems(user.id)).filter(i => !i.is_personal) as ReceiptItemWithJoins[];

    const fetchAllSales = async () => {
      const all: MachineSale[] = [];
      for (let i = 0; i < MAX_ITERATIONS; i++) {
        const offset = i * PAGE;
        const { data, error } = await supabase
          .from("machine_sales")
          .select("id, date, cash_amount, credit_amount")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true })
          .range(offset, offset + PAGE - 1);
        if (error) throw error;
        const batch = (data as MachineSale[]) || [];
        all.push(...batch);
        if (batch.length < PAGE) break;
      }
      return all;
    };

    setLoadError(null);
    Promise.all([fetchAllItems(), fetchAllSales()])
      .then(([allItems, allSales]) => {
        setItems(allItems);
        setMachineSales(allSales);
      })
      .catch((err) => {
        console.error("Stats data load failed:", err);
        setItems([]);
        setMachineSales([]);
        setLoadError(err?.message ? String(err.message) : String(err));
      })
      .finally(() => setLoading(false));
  }, [user]);


  const getFilterRange = (filter: TimeFilter, offset: number): { start: Date; end: Date } | null => {
    if (filter === "lifetime") return null;
    const now = new Date();
    const currentYear = now.getFullYear();

    if (filter.startsWith("q")) {
      const quarterMap: Record<string, [number, number]> = {
        q1: [0, 2],
        q2: [3, 5],
        q3: [6, 8],
        q4: [9, 11],
      };
      const [startMonth, endMonth] = quarterMap[filter];
      const start = new Date(currentYear, startMonth, 1);
      const end = new Date(currentYear, endMonth + 1, 0, 23, 59, 59);
      return { start, end };
    }

    if (filter === "week") {
      const base = subWeeks(startOfWeek(now, { weekStartsOn: weekStartDay }), -offset);
      return { start: base, end: endOfWeek(base, { weekStartsOn: weekStartDay }) };
    }
    if (filter === "month") {
      const base = subMonths(startOfMonth(now), -offset);
      return { start: base, end: endOfMonth(base) };
    }
    if (filter === "year") {
      const base = subYears(startOfYear(now), -offset);
      return { start: base, end: endOfYear(base) };
    }
    return null;
  };

  const getPeriodLabel = (filter: TimeFilter, offset: number): string => {
    const range = getFilterRange(filter, offset);
    if (!range) return "";
    if (filter === "week") {
      return `${format(range.start, "MMM d")}–${format(range.end, "MMM d, yyyy")}`;
    }
    if (filter === "month") {
      return format(range.start, "MMMM yyyy");
    }
    if (filter === "year") {
      return format(range.start, "yyyy");
    }
    return "";
  };

  const getStoreLabel = (item: ReceiptItemWithJoins): string => {
    const vendor = item.receipts.vendor;
    const displayName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : (item.receipts.store_location || "Unknown Store");
    const sName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : displayName.split(",")[0]?.trim() || "Unknown Store";
    const city = item.receipts.store_location ? extractCity(item.receipts.store_location) : null;
    return cleanStoreDisplay(city ? `${sName} — ${city}` : sName);
  };

  const handleStoreClick = async (storeLabel: string) => {
    setSelectedStore(storeLabel);
    setStoreReceiptsLoading(true);
    const fi = getFilteredItems();
    const matchingReceiptIds = new Set<string>();
    fi.forEach(item => {
      if (getStoreLabel(item) === storeLabel) matchingReceiptIds.add(item.receipt_id);
    });
    if (matchingReceiptIds.size > 0) {
      const { data } = await supabase
        .from("receipts")
        .select("*")
        .in("id", Array.from(matchingReceiptIds))
        .order("receipt_date", { ascending: false });
      setStoreReceipts(data || []);
    } else {
      setStoreReceipts([]);
    }
    setStoreReceiptsLoading(false);
  };

  const getFilteredItems = (): ReceiptItemWithJoins[] => {
    const range = getFilterRange(timeFilter, periodOffset);
    if (!range) return items;
    return items.filter(item => {
      const d = parseISO(item.receipts.receipt_date);
      return !isBefore(d, range.start) && !isAfter(d, range.end);
    });
  };

  const calculateSkuStats = (filteredItems: ReceiptItemWithJoins[]): SkuStats[] => {
    const groups = new Map<string, {
      sku_name: string;
      units: number[];
      costs: number[];
      total_spend: number;
      sell_price: number | null;
    }>();

    filteredItems.forEach(item => {
      if (!item.sku_id || !item.skus) return;
      const units = (item.pack_size && item.qty ? item.qty * item.pack_size : 0);
      
      if (!groups.has(item.sku_id)) {
        groups.set(item.sku_id, {
          sku_name: item.skus.sku_name,
          units: [],
          costs: [],
          total_spend: 0,
          sell_price: item.skus.sell_price,
        });
      }
      
      const group = groups.get(item.sku_id)!;
      group.units.push(units);
      group.costs.push(item.unit_cost || 0);
      if (units > 0) group.total_spend += item.line_total;
    });

    return Array.from(groups.entries())
      .map(([sku_id, group]) => {
        const total_units = group.units.reduce((sum, u) => sum + u, 0);
        const avg_unit_cost = total_units > 0 ? group.total_spend / total_units : 0;
        const profit_per_unit = group.sell_price != null && total_units > 0 ? group.sell_price - avg_unit_cost : null;
        const summary = costSummary(filteredItems.filter(i => i.sku_id === sku_id).map(i => ({cost_total: i.line_total, units: i.pack_size ? i.qty * i.pack_size : null, receipt_date: i.receipts.receipt_date, created_at: i.created_at})));
        return { last_cost: summary.lastCost, unknown_lines: summary.linesWithoutUnits, sku_id, sku_name: group.sku_name, total_units, avg_unit_cost, profit_per_unit, total_spend: group.total_spend, sell_price: group.sell_price };
      })
      .sort((a, b) => b.total_units - a.total_units);
  };

  const calculateBusinessMetrics = (filteredItems: ReceiptItemWithJoins[], filteredSales: MachineSale[]): BusinessMetrics => {
    let total_spend = 0, total_units = 0;
    filteredItems.forEach(item => {
      const units = (item.pack_size && item.qty ? item.qty * item.pack_size : 0);
      total_spend += item.line_total;
      total_units += units;
    });
    const total_revenue = filteredSales.reduce((sum, s) => sum + Number(s.cash_amount) + Number(s.credit_amount), 0);
    const total_profit = total_revenue - total_spend;
    return { total_spend, total_revenue, total_profit, avg_unit_cost: total_units > 0 ? filteredItems.filter(i => i.pack_size).reduce((s, i) => s + i.line_total, 0) / total_units : 0, total_units };
  };

  const extractCity = (location: string): string | null => {
    // Try pattern: "..., City, ST ZIP" or "..., City, ST"
    const parts = location.split(",").map(s => s.trim());
    for (let i = parts.length - 1; i >= 0; i--) {
      // Match "TX 75069" or "TX" — state abbreviation pattern
      if (/^[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/.test(parts[i]) && i > 0) {
        const city = parts[i - 1].replace(/^\d+\s/, ""); // strip leading numbers
        if (city && !/^\d/.test(city) && city.length > 1) {
          return city.charAt(0).toUpperCase() + city.slice(1).toLowerCase();
        }
      }
    }
    // Fallback: look for a segment that looks like a city name (not an address with numbers)
    for (let i = parts.length - 1; i >= 0; i--) {
      const seg = parts[i];
      if (seg && !/\d/.test(seg) && seg.length > 1 && !/^[A-Z]{2}$/.test(seg)) {
        return seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase();
      }
    }
    return null;
  };

  const calculateStoreSpend = (filteredItems: ReceiptItemWithJoins[]): StoreSpend[] => {
    // First pass: collect spend per storeName and track city frequencies
    const storeCitySpend = new Map<string, Map<string, number>>(); // storeName -> city -> spend
    const storeNoCitySpend = new Map<string, number>(); // storeName -> spend with no city
    let grandTotal = 0;

    filteredItems.forEach(item => {
      const vendor = item.receipts.vendor;
      const storeName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : (item.receipts.store_location?.split(",")[0]?.replace(/\d+\s*\w*\s*(DR|ST|AVE|BLVD|RD|LN|CT|WAY|PL|PKWY)\b.*/i, "").trim() || "Unknown Store");
      const cleanStoreName = storeName.replace(/^(Sam's Club|Walmart)\s*/i, "").trim() ? 
        (vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : storeName) : storeName;
      const finalName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : (item.receipts.store_location || "Unknown Store").split(",")[0]?.trim() || "Unknown Store";
      
      const displayName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : (item.receipts.store_location || "Unknown Store");
      const city = item.receipts.store_location ? extractCity(item.receipts.store_location) : null;
      const sName = vendor === "sams" ? "Sam's Club" : vendor === "walmart" ? "Walmart" : displayName.split(",")[0]?.trim() || "Unknown Store";

      grandTotal += item.line_total;

      if (city) {
        if (!storeCitySpend.has(sName)) storeCitySpend.set(sName, new Map());
        const cityMap = storeCitySpend.get(sName)!;
        cityMap.set(city, (cityMap.get(city) || 0) + item.line_total);
      } else {
        storeNoCitySpend.set(sName, (storeNoCitySpend.get(sName) || 0) + item.line_total);
      }
    });

    // Assign no-city spend to the most-visited city for that store
    storeNoCitySpend.forEach((spend, sName) => {
      const cityMap = storeCitySpend.get(sName);
      if (cityMap && cityMap.size > 0) {
        // Find most-visited city
        let topCity = "";
        let topSpend = 0;
        cityMap.forEach((s, c) => { if (s > topSpend) { topCity = c; topSpend = s; } });
        cityMap.set(topCity, (cityMap.get(topCity) || 0) + spend);
      } else {
        // No city data at all — just use store name alone
        if (!storeCitySpend.has(sName)) storeCitySpend.set(sName, new Map());
        const cityMap = storeCitySpend.get(sName)!;
        cityMap.set("", (cityMap.get("") || 0) + spend);
      }
    });

    const results: StoreSpend[] = [];
    storeCitySpend.forEach((cityMap, sName) => {
      cityMap.forEach((total, city) => {
        const label = cleanStoreDisplay(city ? `${sName} — ${city}` : sName);
        results.push({ store: label, total, percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0 });
      });
    });

    return results.sort((a, b) => b.total - a.total);
  };

  const toggleStoreSelect = (store: string) => {
    setSelectedStores(prev => {
      const next = new Set(prev);
      if (next.has(store)) next.delete(store);
      else next.add(store);
      return next;
    });
  };

  const exitStoreSelectMode = () => {
    setStoreSelectMode(false);
    setSelectedStores(new Set());
  };

  const openStoreMergeDialog = () => {
    if (selectedStores.size < 2) {
      toast({ title: "Select at least 2 stores to merge", variant: "destructive" });
      return;
    }
    const sorted = Array.from(selectedStores).sort();
    setSurvivorStore(sorted[0]);
    setStoreMergeDialogOpen(true);
  };

  const confirmStoreMerge = async () => {
    if (!survivorStore || selectedStores.size < 2) return;
    setStoreMerging(true);

    const fi = getFilteredItems();
    // Build a map: storeLabel -> list of receipt_ids
    const labelToReceiptIds = new Map<string, Set<string>>();
    fi.forEach(item => {
      const label = getStoreLabel(item);
      if (!labelToReceiptIds.has(label)) labelToReceiptIds.set(label, new Set());
      labelToReceiptIds.get(label)!.add(item.receipt_id);
    });

    // Find the store_location value of a receipt belonging to the survivor label
    const survivorReceiptIds = labelToReceiptIds.get(survivorStore);
    let survivorLocation = survivorStore; // fallback
    if (survivorReceiptIds && survivorReceiptIds.size > 0) {
      const sampleItem = fi.find(i => survivorReceiptIds.has(i.receipt_id));
      if (sampleItem?.receipts.store_location) survivorLocation = sampleItem.receipts.store_location;
    }

    // Determine vendor from survivor
    const sampleSurvivorItem = fi.find(i => survivorReceiptIds?.has(i.receipt_id));
    const survivorVendor = sampleSurvivorItem?.receipts.vendor || "other";

    // Collect receipt IDs from non-survivor stores
    const doomedReceiptIds: string[] = [];
    selectedStores.forEach(label => {
      if (label === survivorStore) return;
      const ids = labelToReceiptIds.get(label);
      if (ids) doomedReceiptIds.push(...Array.from(ids));
    });

    // Update receipts in batches
    if (doomedReceiptIds.length > 0) {
      const batchSize = 50;
      for (let i = 0; i < doomedReceiptIds.length; i += batchSize) {
        const batch = doomedReceiptIds.slice(i, i + batchSize);
        await supabase
          .from("receipts")
          .update({ store_location: survivorLocation, vendor: survivorVendor })
          .in("id", batch);
      }
    }

    // Refresh using the same complete, adjusted-cost path as initial load.
    const refreshed = await getCostItems(user!.id);
    setItems(refreshed.filter(i => !i.is_personal) as ReceiptItemWithJoins[]);

    setStoreMerging(false);
    setStoreMergeDialogOpen(false);
    exitStoreSelectMode();
    toast({
      title: "Stores merged",
      description: `${selectedStores.size - 1} store(s) merged into "${survivorStore}".`,
    });
  };


  const filteredItems = getFilteredItems();
  const filteredSales = (() => {
    const range = getFilterRange(timeFilter, periodOffset);
    if (!range) return machineSales;
    return machineSales.filter(s => {
      const d = parseISO(s.date);
      return !isBefore(d, range.start) && !isAfter(d, range.end);
    });
  })();
  const summaryRange = getFilterRange(timeFilter, periodOffset);
  const startDate = summaryRange ? format(summaryRange.start, "yyyy-MM-dd") : null;
  const endDate = summaryRange ? format(summaryRange.end, "yyyy-MM-dd") : null;
  const summaryQuery = useQuery({
    queryKey: ["cost-summary", user?.id, startDate, endDate], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("receipt_cost_summary", { p_start: startDate, p_end: endDate });
      if (error) throw error;
      return data as unknown as { metrics: BusinessMetrics & { unknown_lines: number; unverified_lines: number; line_count: number }; skus: SkuStats[] };
    },
  });
  if (loading) {
    return (
      <div className="px-4 pt-6">
        <h1 className="text-2xl font-bold tracking-tight mb-4">Stats</h1>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const skuStats = summaryQuery.data?.skus ?? [];
  const metrics = summaryQuery.data?.metrics ?? {total_spend: 0, total_revenue: 0, total_profit: 0, avg_unit_cost: null, total_units: 0};
  const storeSpend = calculateStoreSpend(filteredItems);
  const showNavigation = !["lifetime", "q1", "q2", "q3", "q4"].includes(timeFilter);

  const timeButtons: { value: TimeFilter; label: string }[] = [
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
    { value: "lifetime", label: "Lifetime" },
  ];

  const quarterButtons: { value: TimeFilter; label: string }[] = [
    { value: "q1", label: "Jan–Mar" },
    { value: "q2", label: "Apr–Jun" },
    { value: "q3", label: "Jul–Sep" },
    { value: "q4", label: "Oct–Dec" },
  ];

  return (
    <div className="px-4 pt-6 pb-24 space-y-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold tracking-tight">Business Stats</h1>
      </div>

      {loadError && (
        <Card className="border-destructive bg-destructive/10">
          <CardHeader className="pb-1">
            <CardTitle className="text-base text-destructive">Failed to load stats data</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <p className="text-sm text-destructive break-words">{loadError}</p>
          </CardContent>
        </Card>
      )}


      {/* Time Filters */}
      <div className="space-y-2">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
          {timeButtons.map(btn => (
            <button
              key={btn.value}
              onClick={() => setTimeFilter(btn.value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                timeFilter === btn.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {btn.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
          {quarterButtons.map(btn => (
            <button
              key={btn.value}
              onClick={() => setTimeFilter(btn.value)}
              className={cn(
                "rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                timeFilter === btn.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {btn.label}
            </button>
          ))}
        </div>
        {/* Period Navigation */}
        {showNavigation && (
          <div className="flex items-center justify-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setPeriodOffset(o => o - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium min-w-[160px] text-center">
              {getPeriodLabel(timeFilter, periodOffset)}
            </span>
            <Button variant="ghost" size="icon" className="h-8 w-8" disabled={periodOffset >= 0} onClick={() => setPeriodOffset(o => o + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {summaryQuery.isLoading ? <p className="text-sm text-muted-foreground">Calculating all purchase costs…</p> : null}
      {summaryQuery.isError ? <p className="text-sm text-destructive">Could not calculate totals. Please reload; no complete totals are available.</p> : null}
      {/* Summary Cards */}
      <div className={`grid grid-cols-2 gap-3 ${summaryQuery.isLoading || summaryQuery.isError ? "hidden" : ""}`}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Total Spend</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">${metrics.total_spend.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Tax included; discounts deducted; deposits excluded</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <Banknote className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">${metrics.total_revenue.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Sales totals entered manually</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Sales − purchases</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className={`text-2xl font-bold ${metrics.total_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {metrics.total_profit >= 0 ? '' : '-'}${Math.abs(metrics.total_profit).toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground">Sales entered manually − purchases; not net profit</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Avg Unit Cost</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{metrics.avg_unit_cost == null ? "—" : `$${metrics.avg_unit_cost.toFixed(2)}`}</div>
            <p className="text-xs text-muted-foreground">Weighted average, known pack sizes only</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Total Units</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{metrics.total_units.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">Units purchased</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
            <CardTitle className="text-sm font-medium">Sales/purchases ratio</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className={`text-2xl font-bold ${metrics.total_revenue > 0 ? (metrics.total_profit >= 0 ? 'text-green-600' : 'text-red-600') : ''}`}>
              {metrics.total_revenue > 0 ? `${((metrics.total_profit / metrics.total_revenue) * 100).toFixed(1)}%` : '—'}
            </div>
            <p className="text-xs text-muted-foreground">(Sales − purchases) ÷ sales; not net margin</p>
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground">
        Based on {summaryQuery.data?.metrics.line_count ?? "—"} product lines. {summaryQuery.data?.metrics.unverified_lines ?? 0} unverified; {summaryQuery.data?.metrics.unknown_lines ?? 0} need pack sizes. Pack sizes may need checking; averages use known pack sizes only.
      </p>


      {/* Store Spend Breakdown */}
      <Card>
        <CardHeader className="pb-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">Spend by Store</CardTitle>
            </div>
            {!storeSelectMode ? (
              <Button size="sm" variant="outline" onClick={() => setStoreSelectMode(true)}>
                <ListChecks className="h-4 w-4 mr-1" />
                Select
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" onClick={openStoreMergeDialog} disabled={selectedStores.size < 2}>
                  <Merge className="h-4 w-4 mr-1" />
                  Merge ({selectedStores.size})
                </Button>
                <Button size="sm" variant="outline" onClick={exitStoreSelectMode}>Cancel</Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {storeSpend.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No data for this period.</p>
          ) : (
            <div className="space-y-3">
              {storeSpend.map(s => (
                <div
                  key={s.store}
                  className={cn(
                    "space-y-1 rounded-lg p-2 -mx-2 transition-colors",
                    storeSelectMode && selectedStores.has(s.store) ? "ring-2 ring-primary bg-primary/5" : "",
                    storeSelectMode ? "cursor-pointer" : "cursor-pointer hover:bg-muted/50"
                  )}
                  onClick={() => storeSelectMode ? toggleStoreSelect(s.store) : handleStoreClick(s.store)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {storeSelectMode && (
                        <Checkbox
                          checked={selectedStores.has(s.store)}
                          onCheckedChange={() => toggleStoreSelect(s.store)}
                          className="shrink-0"
                        />
                      )}
                      <span className="text-sm font-medium">{cleanStoreDisplay(s.store)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">${s.total.toFixed(2)}</span>
                      <Badge variant="secondary" className="text-xs">{s.percentage.toFixed(1)}%</Badge>
                      {!storeSelectMode && <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${s.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* SKU Leaderboard */}
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-lg">SKU Performance</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {skuStats.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No business purchases found for this period.</p>
          ) : (
            <ScrollArea className="h-[500px] pr-4">
              <div className="space-y-1">
                {skuStats.map((sku, index) => (
                  <div key={sku.sku_id} className="flex items-center justify-between py-2 px-3 rounded-lg border">
                    <div className="flex items-center gap-2">
                      <Badge variant={index < 10 ? "default" : "secondary"} className="w-7 h-7 rounded-full flex items-center justify-center text-xs">
                        {index + 1}
                      </Badge>
                      <div>
                        <p className="font-medium text-sm leading-tight cursor-pointer underline decoration-dotted" onClick={() => openSKUDetail(sku.sku_id)}>{sku.sku_name}</p>
                        <p className="text-xs text-muted-foreground">{sku.total_units.toLocaleString()} units</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{sku.total_units ? `$${sku.avg_unit_cost.toFixed(2)}/unit avg` : "Pack size needed"}</p>
                      <p className="text-xs text-muted-foreground">Last: {sku.last_cost == null ? "—" : `$${sku.last_cost.toFixed(2)}/unit`}</p>
                      {sku.unknown_lines ? <p className="text-xs text-muted-foreground">{sku.unknown_lines} lines need pack sizes</p> : null}
                      <p className={`text-xs ${sku.profit_per_unit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {sku.profit_per_unit == null ? (sku.sell_price == null ? 'Sell price needed' : 'Pack size needed') : `${sku.profit_per_unit >= 0 ? '+' : ''}$${sku.profit_per_unit.toFixed(2)} if sold`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Store Receipts Sheet */}
      <Sheet open={!!selectedStore} onOpenChange={(open) => { if (!open) setSelectedStore(null); }}>
        <SheetContent side="bottom" className="h-[85vh] overflow-y-auto scroll-touch">
          <SheetHeader>
            <SheetTitle>{selectedStore}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-3">
            {storeReceiptsLoading ? (
              <p className="text-sm text-muted-foreground text-center py-8">Loading receipts...</p>
            ) : storeReceipts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No receipts found.</p>
            ) : (() => {
              const grouped = new Map<string, Tables<"receipts">[]>();
              for (const r of storeReceipts) {
                const key = format(parseISO(r.receipt_date), "yyyy-MM");
                if (!grouped.has(key)) grouped.set(key, []);
                grouped.get(key)!.push(r);
              }
              const months = Array.from(grouped.entries()).sort((a, b) => b[0].localeCompare(a[0]));
              return months.map(([monthKey, monthReceipts], idx) => {
                const monthLabel = format(parseISO(monthKey + "-01"), "MMMM yyyy");
                const monthTotal = monthReceipts.reduce((s, r) => s + Number(r.total || 0), 0);
                return (
                  <Collapsible key={monthKey} defaultOpen={idx === 0}>
                    <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 rounded-lg hover:bg-muted/50 transition-colors group">
                      <div className="flex items-center gap-2">
                        <ChevronRightIcon className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                        <span className="font-semibold text-sm">{monthLabel}</span>
                        <Badge variant="secondary" className="text-xs">{monthReceipts.length}</Badge>
                      </div>
                      <span className="text-sm font-semibold text-muted-foreground">${monthTotal.toFixed(2)}</span>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="space-y-2 mt-2">
                        {monthReceipts.map((r) => {
                          const status = getReceiptStatus(r.parse_status);
                          const StatusIcon = status.icon;
                          return (
                            <Card key={r.id} className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => { setSelectedStore(null); navigate(`/app/receipts/${r.id}`); }}>
                              <CardContent className="flex items-center gap-3 p-4">
                                <div className="flex-1">
                                  <p className="font-medium capitalize">{cleanStoreDisplay(r.vendor === "sams" ? "Sam's Club" : r.vendor === "walmart" ? "Walmart" : (r.store_location || "Unknown Store"))}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {format(parseISO(r.receipt_date), "MMM d, yyyy")}
                                    {r.item_count ? ` · ${r.item_count} items` : ""}
                                  </p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1">
                                  <p className="font-bold">${Number(r.total || 0).toFixed(2)}</p>
                                  <Badge variant="secondary" className={`text-xs gap-1 ${status.badgeClass}`}>
                                    <StatusIcon className={`h-3 w-3 ${status.animate ? "animate-spin" : ""}`} />
                                    {status.label}
                                  </Badge>
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                );
              });
            })()}
          </div>
        </SheetContent>
      </Sheet>

      {/* Store Merge Dialog */}
      <Dialog open={storeMergeDialogOpen} onOpenChange={(o) => !o && setStoreMergeDialogOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Merge Stores</DialogTitle>
            <DialogDescription>
              Choose which store to keep. All receipts from the other {selectedStores.size - 1} store(s) will be reassigned to it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {Array.from(selectedStores).sort().map(store => (
              <label
                key={store}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  survivorStore === store ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                )}
              >
                <input
                  type="radio"
                  name="survivorStore"
                  checked={survivorStore === store}
                  onChange={() => setSurvivorStore(store)}
                  className="accent-primary"
                />
                <span className="text-sm font-medium">{store}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStoreMergeDialogOpen(false)}>Cancel</Button>
            <Button onClick={confirmStoreMerge} disabled={storeMerging || !survivorStore}>
              <Merge className="h-4 w-4 mr-1" />
              {storeMerging ? "Merging..." : "Merge"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
