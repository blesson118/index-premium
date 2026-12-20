(function () {
  const cfg = window.IPD_CONFIG || {};
  const configured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-PROJECT");
  const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  const inr = (n, dp = 0) => n == null || isNaN(n) ? "—" :
    (n < 0 ? "-" : "") + "₹" + Math.abs(Number(n)).toLocaleString("en-IN", { maximumFractionDigits: dp, minimumFractionDigits: dp });
  const num = (n) => n == null ? "—" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const cls = (n) => n > 0 ? "pos" : n < 0 ? "neg" : "";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthLabel = (ym) => MON[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
  const fmtDate = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${+dd} ${MON[+m - 1]} ${y}`; };
  const tag = (s) => `<span class="tag ${s === "Not active" ? "Not" : s}">${esc(s)}</span>`;

  const NAV = [["index.html", "Home"], ["services.html", "Our Services"], ["track-record.html", "Track Record"],
    ["terms.html", "Terms & Conditions"], ["about.html", "About Us"]];

  function shell(active) {
    const wa = cfg.WHATSAPP_NUMBER ? `<a class="cta" href="https://wa.me/${esc(cfg.WHATSAPP_NUMBER)}" target="_blank" rel="noopener">WhatsApp</a>` : "";
    document.getElementById("site-header").outerHTML = `<header class="site"><div class="wrap">
      <a class="brand" href="index.html">Index Premium Desk<small>DISCIPLINE · PATIENCE · RISK MANAGEMENT</small></a>
      <nav>${NAV.map(([h, t]) => `<a href="${h}" class="${h === active ? "on" : ""}">${t}</a>`).join("")}
      <a href="client.html" class="${active === "client.html" ? "on" : ""}">Client Login</a>${wa}</nav></div></header>`;
    document.getElementById("site-footer").outerHTML = `<footer class="site"><div class="wrap">
      <div class="notice"><b>Risk disclaimer:</b> Trading in index options involves substantial market risk. Losses, including consecutive losses, are possible and profits are not guaranteed. Past performance does not indicate future results. Trade only with capital you can afford to risk.</div>
      <p>© ${new Date().getFullYear()} Index Premium Desk. <a href="terms.html">Terms &amp; Conditions</a></p></div></footer>`;
  }

  async function publicSummary() {
    if (!sb) return null;
    const { data, error } = await sb.rpc("public_summary");
    if (error) { console.error(error); return null; }
    return data;
  }

  async function fetchAllTrades() {
    let all = [], from = 0;
    for (;;) {
      const { data, error } = await sb.from("trades").select("*").order("trade_date").order("id").range(from, from + 999);
      if (error) throw error;
      all = all.concat(data);
      if (data.length < 1000) return all;
      from += 1000;
    }
  }

  function stats(trades) {
    const c = trades.filter((t) => t.exit_price != null && t.entry_price != null && t.qty != null);
    return {
      trades: c.length, wins: c.filter((t) => t.points > 0).length, losses: c.filter((t) => t.points < 0).length,
      breakeven: c.filter((t) => t.points == 0).length,
      points: c.reduce((a, t) => a + Number(t.points), 0), net: c.reduce((a, t) => a + Number(t.net_pnl), 0),
      days: new Set(c.map((t) => t.trade_date)).size
    };
  }

  // Equity curve (inline SVG, no library)
  function curve(pts, start) {
    if (!pts || pts.length < 2) return "<p class='hint'>Not enough data yet.</p>";
    const W = 900, H = 280, P = 44;
    const ys = pts.map((p) => Number(p.cum)), min = Math.min(0, ...ys), max = Math.max(...ys);
    const x = (i) => P + (i / (pts.length - 1)) * (W - P - 10);
    const y = (v) => H - 26 - ((v - min) / (max - min || 1)) * (H - 46);
    const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.cum).toFixed(1)}`).join(" ");
    const area = `${path} L${x(pts.length - 1)},${y(min)} L${x(0)},${y(min)} Z`;
    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const v = min + ((max - min) * i) / 4;
      grid += `<line x1="${P}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#1b3a73" stroke-dasharray="3 4"/><text x="${P - 6}" y="${y(v) + 4}" text-anchor="end" fill="#93a6cc" font-size="11">${(v / 100000).toFixed(1)}L</text>`;
    }
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative net P&L"><defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ddc4f" stop-opacity=".35"/><stop offset="1" stop-color="#3ddc4f" stop-opacity="0"/></linearGradient></defs>${grid}
      <path d="${area}" fill="url(#gg)"/><path d="${path}" fill="none" stroke="#3ddc4f" stroke-width="2.5"/>
      <text x="${P}" y="${H - 6}" fill="#93a6cc" font-size="11">${fmtDate(pts[0].d)}</text><text x="${W - 10}" y="${H - 6}" text-anchor="end" fill="#93a6cc" font-size="11">${fmtDate(pts[pts.length - 1].d)}</text></svg>`;
  }

  // Trailing SL protocol (from the Index Premium Desk TSL chart)
  function tslHTML() {
    return `<div class="card">
      <h3 style="margin-top:0">Trailing SL Protocol — Capital Protection Rules</h3>
      <p class="hint" style="margin-top:0">Ride the trend. Protect capital. No panic exits at Target 1.</p>
      <div class="scroll free"><table class="tsl"><thead><tr><th>Stage</th><th>Trigger</th><th>Action</th><th>New SL level</th><th>Objective</th></tr></thead><tbody>
        <tr><td><b>Stage 1</b></td><td>Target 1 hit<br><span class="hint">(e.g. 530)</span></td><td>Book 20% quantity profit.<br>Move SL to cost.</td><td><span class="pill">Entry price (CTC)</span></td><td>Protect the trade at cost</td></tr>
        <tr><td><b>Stage 2</b></td><td>Target 2 hit<br><span class="hint">(e.g. 560)</span></td><td>Trail SL up to the Target 1 level.</td><td><span class="pill">Target 1 (TSL)</span></td><td>Lock in profit</td></tr>
        <tr><td><b>Stage 3</b></td><td>Target 3 hit<br><span class="hint">(e.g. 600++)</span></td><td>Partial booking (50% qty) <b>or</b> let the trailing SL run.</td><td><span class="pill">Target 2 (TSL)</span></td><td>Ride the bigger 200+ point move</td></tr>
      </tbody></table></div>
      <div class="grid g2" style="margin-top:14px">
        <div><h3 style="margin-top:0">Example: 500 buy range</h3>
          <p>Target 1: <b>530</b> &nbsp;|&nbsp; Target 2: <b>560</b> &nbsp;|&nbsp; Target 3: <b>600++</b></p>
          <p class="hint">After T1: book 20% quantity and move SL to cost.</p></div>
        <div><h3 style="margin-top:0">Key guidelines</h3><ul class="tick">
          <li>Trailing SL is the priority — let the trade run for bigger moves (200–300+ points).</li>
          <li>Avoid booking a large quantity at market price.</li>
          <li>If 20% profit is available at Target 1, you may book, but keep the CTC SL.</li>
          <li>Prefer trailing SL over a full exit.</li>
          <li>Follow the trailing SL with discipline.</li></ul></div>
      </div>
      <p class="hint" style="margin-bottom:0">Cost-based stop-loss levels reduce risk but do not remove it — slippage, gaps and charges can still lead to a loss.</p></div>`;
  }

  window.IPD = { sb, cfg, configured, inr, num, cls, esc, monthLabel, fmtDate, tag, shell, publicSummary, fetchAllTrades, stats, curve, tslHTML };
})();
