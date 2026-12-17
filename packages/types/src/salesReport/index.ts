export interface SalesReportDesignRow {
    designId: string;
    name: string;
    unitsSold: number;
    revenue: number;
    materialCost: number;
    // null when the design has no making time: its labour is unknown, not free
    labourCost: number | null;
    // revenue minus material and labour cost; null when the labour cost is unknown
    profit: number | null;
    // profit as a percentage of revenue; null when revenue is 0 or the profit is unknown
    marginPercent: number | null;
}

export interface SalesReportTotals {
    unitsSold: number;
    revenue: number;
    materialCost: number;
    // labour and profit add up the designs whose time is known; the margin is over their revenue only
    labourCost: number;
    profit: number;
    marginPercent: number | null;
    // designs with sales but no making time, left out of labour and profit
    designsMissingTime: number;
}

export interface SalesReport {
    // false until the first Etsy sale is recorded, so the UI can hide the dashboard entirely
    hasAnySales: boolean;
    from: number | null; // epoch ms, inclusive
    to: number | null; // epoch ms, exclusive
    totals: SalesReportTotals;
    // Sales with no linked design: their revenue is known but their cost is not, so they are kept out of totals.
    unmatched: { unitsSold: number; revenue: number };
    // sorted by revenue, highest first
    designs: SalesReportDesignRow[];
}
