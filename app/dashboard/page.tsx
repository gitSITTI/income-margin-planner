import React, { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Download, Info } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid } from "recharts";

// ---------- helpers ----------
const fmt = (n: number, d: number = 2) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

const toCSV = (rows: Record<string, any>[]) => {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: any) => (String(v).includes(",") || String(v).includes("\n")) ? `"${String(v).replace(/\"/g, '"')}"` : String(v);
  const lines = [headers.join(",")].concat(rows.map((r) => headers.map((h) => escape(r[h])).join(",")));
  return lines.join("\n");
};

// ---------- data providers (quotes/dividends) ----------
export type QuoteRow = { symbol: string; price: number; prevClose?: number; name?: string };
export type DividendRow = { symbol: string; indicatedYield?: number; trailing12mDividend?: number; nextExDate?: string };

async function fetchYahooQuotes(symbols: string[]): Promise<QuoteRow[]> {
  try {
    const res = await fetch(`/api/quotes/yahoo?symbols=${encodeURIComponent(symbols.join(","))}`);
    if (!res.ok) throw new Error(`Quotes error ${res.status}`);
    const data = await res.json();
    return (data.quotes || []).map((q: any) => ({
      symbol: q.symbol,
      price: Number(q.regularMarketPrice ?? q.ask ?? q.bid ?? q.previousClose ?? 0),
      prevClose: Number(q.regularMarketPreviousClose ?? q.previousClose ?? 0),
      name: q.longName || q.shortName || q.symbol,
    }));
  } catch (e) {
    console.warn(e);
    return [];
  }
}

async function fetchMorningstarDividends(symbols: string[]): Promise<DividendRow[]> {
  try {
    const res = await fetch(`/api/morningstar/dividends?symbols=${encodeURIComponent(symbols.join(","))}`);
    if (!res.ok) throw new Error(`Morningstar error ${res.status}`);
    const data = await res.json();
    return (data.rows || []).map((r: any) => ({
      symbol: r.symbol,
      indicatedYield: Number(r.indicatedYield ?? r.forwardYield ?? r.yield ?? 0),
      trailing12mDividend: Number(r.ttmDividend ?? r.dividendTTM ?? 0),
      nextExDate: r.nextExDate || r.exDate || null,
    }));
  } catch (e) {
    console.warn(e);
    return [];
  }
}

// ---------- default data from your snapshot (Aug 28, 2025) ----------
const defaultHoldings: Record<string, { equity: number; annYield: number }> = {
  YSPY: { equity: 320.0, annYield: 0.72 },
  IWMY: { equity: 323.96, annYield: 0.78 },
  ULTY: { equity: 666.97, annYield: 1.26 },
  TQQY: { equity: 318.75, annYield: 0.72 },
  PLTY: { equity: 121.7, annYield: 0.45 },
  BTC: { equity: 161.04, annYield: 0 },
  ETH: { equity: 0.0031, annYield: 0 },
  USDC: { equity: 0.0075, annYield: 0 },
};

// Fallback snapshot prices (used if live quotes are unavailable)
const fallbackPrices: Record<string, number> = {
  YSPY: 20.0,
  IWMY: 23.11,
  ULTY: 5.75,
  TQQY: 18.75,
  PLTY: 60.85,
  BTC: 112045.08,
  ETH: 4469.61,
  USDC: 1.0,
};

// Snapshot positions from your images (Aug 28, 2025)
const initialPositions = {
  stocks: [
    { symbol: 'YSPY', shares: 16, price: 20.00, avgCost: 20.00, equity: 320.00 },
    { symbol: 'IWMY', shares: 14, price: 23.14, avgCost: 23.04, equity: 323.96 },
    { symbol: 'ULTY', shares: 116, price: 5.75, avgCost: 5.76, equity: 666.97 },
    { symbol: 'TQQY', shares: 17, price: 18.75, avgCost: 18.71, equity: 318.75 },
    { symbol: 'PLTY', shares: 2, price: 60.85, avgCost: 60.79, equity: 121.70 },
  ],
  options: [
    { underlying: 'NVDA', type: 'Put', strike: 175, expiry: '2025-08-29', contracts: 0.1, mark: 4.45, equity: 0.45 },
    { underlying: 'QQQ', type: 'Put', strike: 570, expiry: '2025-08-29', contracts: 0.1, mark: 4.15, equity: 0.42 },
    { underlying: 'SPY', type: 'Put', strike: 645, expiry: '2025-08-29', contracts: 0.1, mark: 5.60, equity: 0.56 },
  ],
  crypto: [
    { asset: 'BTC', quantity: 0.00143729, price: 112045.08, equity: 161.04 },
    { asset: 'ETH', quantity: 0.0000006861253434, price: 4469.61, equity: 0.0031 },
    { asset: 'USDC', quantity: 0.007524, price: 1.0, equity: 0.0075 },
  ],
};

export default function IncomeMarginPlanner() {
  // ====== Assumptions (editable) ======
  const [startDate, setStartDate] = useState<string>("2025-08-28");
  const [biweeklyContribution, setBiweeklyContribution] = useState<number>(2400);
  const [annualCapitalGrowth, setAnnualCapitalGrowth] = useState<number>(0.05); // 5%
  const [annualDividendGrowth, setAnnualDividendGrowth] = useState<number>(0.07); // 7%
  const [marginablePct, setMarginablePct] = useState<number>(0.5); // 50% of portfolio eligible for margin
  const [safeMarginPct, setSafeMarginPct] = useState<number>(0.15); // very conservative
  const [years, setYears] = useState<number>(5);

  const [holdings, setHoldings] = useState<Record<string, { equity: number; annYield: number }>>(defaultHoldings);
  const symbols = useMemo(() => Object.keys(holdings), [holdings]);
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>(()=>{
    const total = Object.values(defaultHoldings).reduce((s,h)=>s+h.equity,0);
    const entries = Object.entries(defaultHoldings).map(([k,v])=>[k, v.equity/total] as const);
    return Object.fromEntries(entries);
  });
  const normalizeTargets = () => {
    const sum = Object.values(targetWeights).reduce((s,v)=>s+v,0);
    if(sum<=0) return;
    const norm: Record<string, number> = {};
    Object.keys(targetWeights).forEach(k=>{ norm[k] = targetWeights[k]/sum; });
    setTargetWeights(norm);
  };

  const [quotes, setQuotes] = useState<Record<string, QuoteRow>>({});
  const [dividends, setDividends] = useState<Record<string, DividendRow>>({});
  const [lastFetch, setLastFetch] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const doFetchData = async () => {
    setFetchError(null);
    try {
      const [qRows, dRows] = await Promise.all([
        fetchYahooQuotes(symbols),
        fetchMorningstarDividends(symbols),
      ]);
      const qMap: Record<string, QuoteRow> = {};
      qRows.forEach((r) => (qMap[r.symbol] = r));
      const dMap: Record<string, DividendRow> = {};
      dRows.forEach((r) => (dMap[r.symbol] = r));
      setQuotes(qMap);
      setDividends(dMap);
      setLastFetch(new Date().toLocaleString());
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to fetch');
    }
  };

  const totalEquity = useMemo(() => Object.values(holdings).reduce((s, h) => s + h.equity, 0), [holdings]);
  const weights = useMemo(
    () => Object.fromEntries(Object.entries(holdings).map(([k, v]) => [k, v.equity / totalEquity])),
    [holdings, totalEquity]
  );

  const startMonthlyDiv = useMemo(() => Object.values(holdings).reduce((s, h) => s + (h.equity * h.annYield) / 12, 0), [holdings]);

  type MonthRow = {
    Date: string;
    "Portfolio Value ($)": number;
    "Cumulative Contributions ($)": number;
    "Monthly Dividend Income ($)": number;
    "Safe Margin Withdrawal Capacity ($)": number;
  };

  const projectMonthly = useMemo(() => {
    const rows: MonthRow[] = [];
    const h = JSON.parse(JSON.stringify(holdings)) as typeof holdings;
    const start = new Date(startDate + "T00:00:00");
    const months = Math.max(1, Math.round(years * 12));

    const monthlyContribution = biweeklyContribution * 2;
    const capGrowthMonthly = Math.pow(1 + annualCapitalGrowth, 1 / 12) - 1;
    const divGrowthMonthly = Math.pow(1 + annualDividendGrowth, 1 / 12) - 1;

    const w = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.equity / Object.values(h).reduce((s, z) => s + z.equity, 0)]));

    for (let i = 1; i <= months; i++) {
      for (const key of Object.keys(h)) {
        h[key].equity *= 1 + capGrowthMonthly;
        h[key].equity += monthlyContribution * (w as any)[key];
        h[key].annYield *= 1 + divGrowthMonthly;
      }
      const value = Object.values(h).reduce((s, v) => s + v.equity, 0);
      const monthlyDiv = Object.values(h).reduce((s, v) => s + (v.equity * v.annYield) / 12, 0);
      const marginCapacity = value * marginablePct;
      const safeMargin = marginCapacity * safeMarginPct;

      const dt = new Date(start);
      dt.setMonth(dt.getMonth() + i);
      const when = dt.toISOString().slice(0, 7);

      rows.push({
        Date: when,
        "Portfolio Value ($)": value,
        "Cumulative Contributions ($)": monthlyContribution * i,
        "Monthly Dividend Income ($)": monthlyDiv,
        "Safe Margin Withdrawal Capacity ($)": safeMargin,
      });
    }
    return rows;
  }, [holdings, startDate, years, biweeklyContribution, annualCapitalGrowth, annualDividendGrowth, marginablePct, safeMarginPct]);

  type BiRow = {
    Date: string;
    "Portfolio Value ($)": number;
    "Cumulative Contributions ($)": number;
    "Monthly Dividend Income ($)": number;
  };

  const projectBiweekly = useMemo(() => {
    const rows: BiRow[] = [];
    const h = JSON.parse(JSON.stringify(holdings)) as typeof holdings;
    const start = new Date(startDate + "T00:00:00");
    const periods = Math.max(1, Math.round(years * 26));

    const capGrowthBW = Math.pow(1 + annualCapitalGrowth, 1 / 26) - 1;
    const divGrowthBW = Math.pow(1 + annualDividendGrowth, 1 / 26) - 1;

    const w = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.equity / Object.values(h).reduce((s, z) => s + z.equity, 0)]));

    for (let i = 1; i <= periods; i++) {
      for (const key of Object.keys(h)) {
        h[key].equity *= 1 + capGrowthBW;
        h[key].equity += biweeklyContribution * (w as any)[key];
        h[key].annYield *= 1 + divGrowthBW;
      }
      const value = Object.values(h).reduce((s, v) => s + v.equity, 0);
      const monthlyDiv = Object.values(h).reduce((s, v) => s + (v.equity * v.annYield) / 12, 0);

      const dt = new Date(start);
      dt.setDate(dt.getDate() + i * 14);
      const when = dt.toISOString().slice(0, 10);

      rows.push({
        Date: when,
        "Portfolio Value ($)": value,
        "Cumulative Contributions ($)": biweeklyContribution * i,
        "Monthly Dividend Income ($)": monthlyDiv,
      });
    }
    return rows;
  }, [holdings, startDate, years, biweeklyContribution, annualCapitalGrowth, annualDividendGrowth]);

  const replacePoint = useMemo(() => projectBiweekly.find((r) => r["Monthly Dividend Income ($)"] >= 4800), [projectBiweekly]);

  const [reservePct, setReservePct] = useState<number>(10);
  const [maxPerPosPct, setMaxPerPosPct] = useState<number>(30);
  const [rebalance, setRebalance] = useState<boolean>(true);

  type PayRow = { symbol: string; weight: number; targetWeight?: number; dollars: number; price?: number; estShares?: number; nextExDate?: string; indicatedYield?: number; deficit?: number };
  const paycheckPlan: PayRow[] = useMemo(() => {
    const budget = biweeklyContribution * (1 - reservePct / 100);
    const capPerPos = budget * (maxPerPosPct / 100);
    const V = Object.values(holdings).reduce((s,v)=>s+v.equity,0);
    const desiredAfter = (sym: string) => ((targetWeights[sym] || 0) * (V + budget));
    const deficits: Record<string, number> = {};
    let D = 0;
    Object.keys(holdings).forEach(sym => {
      const cur = holdings[sym].equity;
      const need = Math.max(0, desiredAfter(sym) - cur);
      deficits[sym] = need;
      D += need;
    });
    return Object.keys(holdings).map(sym => {
      const w = holdings[sym].equity / V || 0;
      const tW = targetWeights[sym] || 0;
      const raw = rebalance ? (D > 0 ? (budget * (deficits[sym] / D)) : budget * tW) : budget * w;
      const dollars = Math.min(raw, capPerPos);
      const price = (fallbackPrices as any)[sym];
      const estShares = price ? dollars / price : undefined;
      return { symbol: sym, weight: w, targetWeight: tW, dollars, price, estShares, nextExDate: undefined, indicatedYield: undefined, deficit: deficits[sym] };
    });
  }, [holdings, targetWeights, rebalance, biweeklyContribution, reservePct, maxPerPosPct]);

  const Metric = ({ label, value, tip }: { label: string; value: string; tip?: string }) => (
    <Card className="p-4 rounded-2xl shadow-sm flex items-center justify-between">
      <div className="text-sm text-gray-500 flex items-center gap-2">
        <span>{label}</span>
        {tip && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-sm">{tip}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <div className="text-xl font-semibold">{value}</div>
    </Card>
  );

  const projectMonthlyCSV = toCSV([]); // placeholder for export button in this minimal file

  const downloadMonthly = () => {
    const blob = new Blob([projectMonthlyCSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Monthly_Projection_${startDate}_${years}y.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <h1 className="text-2xl font-semibold">Income & Margin Planner – Dashboard</h1>
      <p className="text-gray-600">Plan dividends, contributions, and (optional) safe margin withdrawals. Numbers are estimates, not advice.</p>

      <Card className="p-4 rounded-2xl">
        <div className="grid md:grid-cols-6 gap-4 items-end">
          <div>
            <Label>Start Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <Label>Bi‑weekly Contribution ($)</Label>
            <Input type="number" value={biweeklyContribution} onChange={(e) => setBiweeklyContribution(Number(e.target.value||0))} />
          </div>
          <div>
            <Label>Annual Capital Growth (%)</Label>
            <Input type="number" value={annualCapitalGrowth*100} onChange={(e) => setAnnualCapitalGrowth(Number(e.target.value||0)/100)} />
          </div>
          <div>
            <Label>Annual Dividend Growth (%)</Label>
            <Input type="number" value={annualDividendGrowth*100} onChange={(e) => setAnnualDividendGrowth(Number(e.target.value||0)/100)} />
          </div>
          <div>
            <Label>Marginable % of Portfolio</Label>
            <Input type="number" value={marginablePct*100} onChange={(e) => setMarginablePct(Number(e.target.value||0)/100)} />
          </div>
          <div>
            <Label>Safe Margin % of Capacity</Label>
            <Input type="number" value={safeMarginPct*100} onChange={(e) => setSafeMarginPct(Number(e.target.value||0)/100)} />
          </div>
        </div>
      </Card>

      <Tabs defaultValue="paycheck" className="w-full">
        <TabsList className="grid grid-cols-3">
          <TabsTrigger value="paycheck">Paycheck Plan</TabsTrigger>
          <TabsTrigger value="holdings">Holdings</TabsTrigger>
          <TabsTrigger value="assumptions">Assumptions</TabsTrigger>
        </TabsList>

        <TabsContent value="paycheck" className="mt-4 space-y-4">
          <Card className="p-4 rounded-2xl space-y-4">
            <h3 className="font-semibold">Next Paycheck Plan</h3>
            <div className="overflow-auto rounded-2xl border">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left">Symbol</th>
                    <th className="px-3 py-2 text-left">Target Wt</th>
                    <th className="px-3 py-2 text-left">Curr Wt</th>
                    <th className="px-3 py-2 text-left">Latest Price</th>
                    <th className="px-3 py-2 text-left">Deficit ($)</th>
                    <th className="px-3 py-2 text-left">Dollars to Allocate</th>
                    <th className="px-3 py-2 text-left">Est. Shares</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(defaultHoldings).map(sym => {
                    const curW = defaultHoldings[sym].equity / Object.values(defaultHoldings).reduce((s,v)=>s+v.equity,0);
                    const tgtW = curW;
                    const budget = 2400 * (1 - 0.10);
                    const price = (fallbackPrices as any)[sym];
                    const dollars = budget * tgtW;
                    const shares = price ? dollars / price : 0;
                    return (
                      <tr key={sym} className="odd:bg-white even:bg-gray-50">
                        <td className="px-3 py-2 font-medium">{sym}</td>
                        <td className="px-3 py-2">{(tgtW*100).toFixed(2)}%</td>
                        <td className="px-3 py-2">{(curW*100).toFixed(2)}%</td>
                        <td className="px-3 py-2">${fmt(price)}</td>
                        <td className="px-3 py-2">$0.00</td>
                        <td className="px-3 py-2">${fmt(dollars)}</td>
                        <td className="px-3 py-2">{shares.toFixed(4)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="holdings" className="mt-4">
          <Card className="p-4 rounded-2xl">
            <p className="text-sm text-gray-600">Inline edit holdings and target weights in the full version. This minimal export uses snapshot data.</p>
          </Card>
        </TabsContent>

        <TabsContent value="assumptions" className="mt-4">
          <Card className="p-4 rounded-2xl">
            <p className="text-sm text-gray-600">Add your API routes for Yahoo quotes and Morningstar dividends to enable live data.</p>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
