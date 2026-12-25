const H = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
let CK = null;
async function one(s) {
  let last = "sin respuesta";
  for (const h of H) {
    try {
      const r = await fetch("https://" + h + "/v8/finance/chart/" + encodeURIComponent(s) + "?interval=1d&range=5d", { headers: { "User-Agent": UA, "Accept": "application/json" } });
      if (!r.ok) { last = "HTTP " + r.status; continue; }
      const j = await r.json();
      const m = j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
      if (m && m.regularMarketPrice > 0) return { price: m.regularMarketPrice, currency: m.currency, time: m.regularMarketTime };
      last = "sin datos";
    } catch (e) { last = String(e); }
  }
  return { error: last };
}
async function crumb() {
  if (CK) return CK;
  const r = await fetch("https://fc.yahoo.com/", { headers: { "User-Agent": UA } });
  const ck = (r.headers.get("set-cookie") || "").split(";")[0];
  const c = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, "Cookie": ck } });
  const t = await c.text();
  if (!c.ok || !t || t.length > 40) throw new Error("crumb");
  CK = { ck, t };
  return CK;
}
async function earn(s) {
  try {
    const k = await crumb();
    const r = await fetch("https://query1.finance.yahoo.com/v10/finance/quoteSummary/" + encodeURIComponent(s) + "?modules=calendarEvents&crumb=" + encodeURIComponent(k.t), { headers: { "User-Agent": UA, "Cookie": k.ck } });
    if (!r.ok) { CK = null; return null; }
    const j = await r.json();
    const e = j.quoteSummary.result[0].calendarEvents.earnings.earningsDate || [];
    const now = Date.now() / 1000;
    return e.map(x => x.raw).filter(t => t >= now - 86400).sort((a, b) => a - b)[0] || null;
  } catch (e) { return null; }
}
export default {
  async fetch(req) {
    const u = new URL(req.url);
    const syms = (u.searchParams.get("symbols") || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 40);
    const wantE = u.searchParams.get("earn") === "1";
    const out = {};
    await Promise.all(syms.map(async s => {
      out[s] = await one(s);
      if (wantE && out[s].price && s.indexOf("=") < 0) { const e = await earn(s); if (e) out[s].earn = e; }
    }));
    return new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" } });
  }
};
