(function () {
  const cfg = window.IPD_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-PROJECT"));
  const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  /* ---------- formatting ---------- */
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const inr = (n, dp = 0) => n == null || isNaN(n) ? "—" :
    (n < 0 ? "-" : "") + "₹" + Math.abs(Number(n)).toLocaleString("en-IN", { maximumFractionDigits: dp, minimumFractionDigits: dp });
  const num = (n, dp = 2) => n == null ? "—" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: dp });
  const sign = (n) => (n > 0 ? "+" : n < 0 ? "−" : "");
  const pnl = (n) => n == null ? "—" : sign(n) + "₹" + Math.abs(Math.round(n)).toLocaleString("en-IN");
  const pts = (n) => n == null ? "—" : sign(n) + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const cls = (n) => n > 0 ? "pos" : n < 0 ? "neg" : "";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const monthLabel = (ym) => MON[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
  const fmtDate = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${dd} ${MON[+m - 1]} ${y}`; };
  const statusTag = (s) => `<span class="tag ${s === "Not active" ? "Not" : s}">${esc(s)}</span>`;
  const round2 = (n) => Math.round(n * 100) / 100;

  /* ---------- page shell (header / footer) ---------- */
  const NAV = [["index.html", "Home"], ["services.html", "Our Services"], ["track-record.html", "Track Record"],
    ["terms.html", "Terms & Conditions"], ["about.html", "About Us"]];

  function shell(active) {
    const wa = cfg.WHATSAPP_NUMBER ? `<a class="cta" href="https://wa.me/${esc(cfg.WHATSAPP_NUMBER)}" target="_blank" rel="noopener">WhatsApp</a>` : "";
    document.getElementById("site-header").outerHTML = `<header class="site"><div class="wrap">
      <a class="brand" href="index.html"><img src="assets/logo.svg" alt="Index Premium Desk logo"><span>Index Premium Desk<small>DISCIPLINE · PATIENCE · RISK MANAGEMENT</small></span></a>
      <nav>${NAV.map(([h, t]) => `<a href="${h}" class="${h === active ? "on" : ""}">${t}</a>`).join("")}${wa}</nav></div></header>`;
    document.getElementById("site-footer").outerHTML = `<footer class="site"><div class="wrap">
      <div class="notice"><b>Risk disclaimer:</b> Trading in index options involves substantial market risk. Losses, including consecutive losses, are possible and profits are not guaranteed. Past performance does not indicate future results. Information shown is for information only, not investment advice.</div>
      <p>© ${new Date().getFullYear()} Index Premium Desk. <a href="terms.html">Terms &amp; Conditions</a></p></div></footer>`;
    const l = document.createElement("link"); l.rel = "icon"; l.href = "assets/logo.svg"; document.head.appendChild(l);
  }

  /* ---------- data ---------- */
  async function loadPortfolios() {
    const { data, error } = await sb.from("portfolios").select("*").order("sort_order").order("id");
    if (error) throw error; return data;
  }
  async function fetchTrades(pid) {
    let all = [], from = 0;
    for (;;) {
      const { data, error } = await sb.from("trades").select("*").eq("portfolio_id", pid).order("trade_date").order("id").range(from, from + 999);
      if (error) throw error;
      all = all.concat(data);
      if (data.length < 1000) return all;
      from += 1000;
    }
  }

  /* ---------- analytics ---------- */
  const isClosed = (t) => t.exit_price != null && t.entry_price != null && t.qty != null;
  const N = (v) => Number(v ?? 0);

  function weekStart(d) {
    const dt = new Date(d + "T00:00:00Z"); const wd = (dt.getUTCDay() + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - wd); return dt.toISOString().slice(0, 10);
  }
  function group(closed, keyFn, labelFn) {
    const m = new Map();
    for (const t of closed) {
      const k = keyFn(t.trade_date);
      if (!m.has(k)) m.set(k, { key: k, label: labelFn(k), trades: 0, wins: 0, losses: 0, points: 0, gross: 0, charges: 0, net: 0 });
      const r = m.get(k); r.trades++; if (t.points > 0) r.wins++; if (t.points < 0) r.losses++;
      r.points += N(t.points); r.gross += N(t.gross_pnl); r.charges += N(t.charges); r.net += N(t.net_pnl);
    }
    return [...m.values()].sort((a, b) => a.key < b.key ? -1 : 1);
  }

  function analyze(p, trades) {
    const cap = N(p.starting_capital);
    const closed = trades.filter(isClosed);
    const wins = closed.filter((t) => t.points > 0), losses = closed.filter((t) => t.points < 0), be = closed.filter((t) => t.points == 0);
    const sum = (a, f) => a.reduce((s, t) => s + N(f(t)), 0);
    const gross = sum(closed, (t) => t.gross_pnl), charges = sum(closed, (t) => t.charges), net = sum(closed, (t) => t.net_pnl);
    const gw = sum(wins, (t) => t.gross_pnl), gl = Math.abs(sum(losses, (t) => t.gross_pnl));
    let eq = cap, peak = cap, mdd = 0; const curve = [];
    for (const t of closed) { eq += N(t.net_pnl); peak = Math.max(peak, eq); mdd = Math.max(mdd, peak - eq); curve.push({ d: t.trade_date, eq }); }
    const tsl = sum(closed, (t) => t.tsl_points), points = sum(closed, (t) => t.points);
    const status = (arr) => ({ trades: arr.length, points: sum(arr, (t) => t.points), gross: sum(arr, (t) => t.gross_pnl), net: sum(arr, (t) => t.net_pnl) });
    const lastUpdated = trades.reduce((m, t) => (t.updated_at && t.updated_at > m ? t.updated_at : m), "");
    return {
      cap, closed, curve, gross, charges, net, ret: cap ? net / cap * 100 : 0, equity: cap + net,
      points, tsl, n: closed.length, wins: wins.length, losses: losses.length, be: be.length,
      winRate: closed.length ? wins.length / closed.length * 100 : 0,
      avgPts: closed.length ? points / closed.length : 0, avgTsl: closed.length ? tsl / closed.length : 0,
      pf: gl ? gw / gl : (gw ? Infinity : 0), avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? -gl / losses.length : 0,
      best: closed.length ? Math.max(...closed.map((t) => N(t.gross_pnl))) : 0, worst: closed.length ? Math.min(...closed.map((t) => N(t.gross_pnl))) : 0,
      mdd, byStatus: { Profit: status(wins), Loss: status(losses), Breakeven: status(be) },
      daily: group(closed, (d) => d, fmtDate), weekly: group(closed, weekStart, (k) => "Week of " + fmtDate(k)),
      monthly: group(closed, (d) => d.slice(0, 7), monthLabel),
      lastTrade: closed.length ? closed[closed.length - 1].trade_date : null,
      lastUpdated: lastUpdated ? lastUpdated.slice(0, 10) : null
    };
  }

  /* ---------- charts (inline SVG) ---------- */
  function tipper(box, svg, items) {          // items: [{x (svg units), html}]
    const tip = document.createElement("div"); tip.className = "tip"; tip.style.display = "none"; box.appendChild(tip);
    svg.addEventListener("mousemove", (e) => {
      const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = vb.width / r.width, x = (e.clientX - r.left) * k;
      let b = items[0]; for (const it of items) if (Math.abs(it.x - x) < Math.abs(b.x - x)) b = it;
      tip.innerHTML = b.html; tip.style.display = "block"; tip.style.left = (b.x / k) + "px"; tip.style.top = (b.y / k) + "px";
    });
    svg.addEventListener("mouseleave", () => (tip.style.display = "none"));
  }

  function equityChart(el, curve, base) {
    if (!curve.length) { el.innerHTML = "<p class='hint'>No trades yet.</p>"; return; }
    const W = 900, H = 300, L = 12, R = 12, T = 28, B = 28;
    const ys = curve.map((p) => p.eq).concat(base), lo = Math.min(...ys), hi = Math.max(...ys);
    const x = (i) => L + (curve.length === 1 ? 0.5 : i / (curve.length - 1)) * (W - L - R);
    const y = (v) => H - B - ((v - lo) / (hi - lo || 1)) * (H - B - T);
    const path = curve.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.eq).toFixed(1)}`).join(" ");
    const area = `${path} L${x(curve.length - 1).toFixed(1)},${y(lo)} L${x(0).toFixed(1)},${y(lo)} Z`;
    el.classList.add("chartbox");
    el.innerHTML = `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Equity curve"><defs><linearGradient id="eqg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7bff" stop-opacity=".35"/><stop offset="1" stop-color="#2f7bff" stop-opacity="0"/></linearGradient></defs>
      <line x1="${L}" x2="${W - R}" y1="${y(base)}" y2="${y(base)}" stroke="#3a4f7d" stroke-dasharray="4 5"/>
      <path d="${area}" fill="url(#eqg)"/><path d="${path}" fill="none" stroke="#5b9dff" stroke-width="2.6" stroke-linejoin="round"/>
      <text x="${L}" y="14" fill="#93a6cc" font-size="12">${inr(hi)}</text><text x="${W - R}" y="${y(base) - 6}" text-anchor="end" fill="#93a6cc" font-size="12">${inr(base)}</text>
      <text x="${L}" y="${H - 8}" fill="#93a6cc" font-size="12">${fmtDate(curve[0].d)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end" fill="#93a6cc" font-size="12">${fmtDate(curve[curve.length - 1].d)}</text></svg>`;
    tipper(el, el.querySelector("svg"), curve.map((p, i) => ({ x: x(i), y: y(p.eq), html: `${fmtDate(p.d)}<br><b>${inr(p.eq)}</b>` })));
  }

  function barChart(el, rows, valueKey = "net") {
    if (!rows.length) { el.innerHTML = ""; return; }
    rows = rows.slice(-60);
    const W = 900, H = 220, T = 14, B = 14, vals = rows.map((r) => r[valueKey]);
    const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
    const y = (v) => T + (hi - v) / (hi - lo || 1) * (H - T - B), bw = (W - 20) / rows.length;
    el.classList.add("chartbox");
    el.innerHTML = `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net P&L by period"><line x1="10" x2="${W - 10}" y1="${y(0)}" y2="${y(0)}" stroke="#3a4f7d"/>` +
      rows.map((r, i) => { const v = r[valueKey], x = 10 + i * bw, y0 = y(0), y1 = y(v);
        return `<rect x="${(x + bw * .15).toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${Math.max(1.5, Math.abs(y1 - y0)).toFixed(1)}" rx="2" fill="${v >= 0 ? "#3ddc4f" : "#ff5d6c"}"/>`; }).join("") + "</svg>";
    tipper(el, el.querySelector("svg"), rows.map((r, i) => ({ x: 10 + i * bw + bw / 2, y: y(r[valueKey]), html: `${esc(r.label)}<br><b>${pnl(r[valueKey])}</b>` })));
  }

  function donut(el, a) {
    const parts = [["Profit", a.wins, "#3ddc4f"], ["Loss", a.losses, "#ff5d6c"], ["Breakeven", a.be, "#f5c542"]], tot = a.n || 1, R = 70, C = 2 * Math.PI * R;
    let off = 0;
    const arcs = parts.map(([n, v, c]) => { const len = v / tot * C, s = `<circle r="${R}" cx="100" cy="100" fill="none" stroke="${c}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${n}: ${v}</title></circle>`; off += len; return s; }).join("");
    el.innerHTML = `<svg viewBox="0 0 200 200" style="width:100%;max-width:230px;display:block;margin:0 auto" role="img" aria-label="Trade outcomes">${arcs}
      <text x="100" y="98" text-anchor="middle" fill="#e8eefc" font-size="30" font-weight="800">${a.winRate.toFixed(1)}%</text><text x="100" y="120" text-anchor="middle" fill="#93a6cc" font-size="12">win rate</text></svg>
      <div class="legend" style="margin-top:10px">${parts.map(([n, v, c]) => `<span><i class="sw" style="background:${c}"></i>${n} <b>${v}</b></span>`).join("")}</div>`;
  }

  /* ---------- Trailing SL protocol (from the TSL chart) ---------- */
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

  window.IPD = { sb, cfg, configured, inr, num, pnl, pts, cls, esc, MON, monthLabel, fmtDate, statusTag, round2, shell,
    loadPortfolios, fetchTrades, analyze, isClosed, equityChart, barChart, donut, tslHTML };
})();
