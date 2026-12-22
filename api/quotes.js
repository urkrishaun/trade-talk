// Vercel serverless function: free delayed quotes for forex, metals, oil and indices.
module.exports = async (req, res) => {
  const wanted = String(req.query.s || "").split(",").filter(x => /^[A-Za-z0-9=^.\-]{1,15}$/.test(x)).slice(0, 30);
  const out = {};
  await Promise.all(wanted.map(async symbol => {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=1d`,
        { headers: { "User-Agent": "Mozilla/5.0" } });
      const meta = (await r.json()).chart.result[0], last = meta.meta.regularMarketPrice, before = meta.meta.chartPreviousClose;
      const points = (meta.indicators.quote[0].close || []).filter(x => x != null);
      out[symbol] = { last, diff: last - before, change: (last / before - 1) * 100, high: meta.meta.regularMarketDayHigh, low: meta.meta.regularMarketDayLow, points };
    } catch { /* skip symbols that fail */ }
  }));
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");
  res.status(200).json(out);
};
