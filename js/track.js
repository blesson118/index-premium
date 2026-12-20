(function () {
  const $ = (id) => document.getElementById(id), I = IPD;
  const TABS = [["overview", "Overview"], ["log", "Trade log"], ["daily", "Daily P&L"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["plans", "Plans & ideas"]];
  let pfs = [], cur = null, tab = "overview", cache = {}, plans = null, A = null, month = "";
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  async function boot() {
    if (!I.sb) { $("kpis").innerHTML = "<div class='hint'>Site not configured yet (see js/config.js).</div>"; return; }
    try { pfs = await I.loadPortfolios(); } catch (e) { $("kpis").textContent = "Could not load data."; console.error(e); return; }
    if (!pfs.length) { $("kpis").textContent = "No portfolios yet."; return; }
    const saved = +store.get("ipd_pf"); cur = pfs.find((p) => p.id === saved) || pfs[0];
    $("pills").innerHTML = pfs.map((p) => `<button data-id="${p.id}">${I.esc(p.name)}</button>`).join("");
    $("pills").onclick = (e) => { const b = e.target.closest("button"); if (b) select(+b.dataset.id); };
    $("tabs").innerHTML = TABS.map(([k, t]) => `<button data-t="${k}">${t}</button>`).join("");
    $("tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { tab = b.dataset.t; render(); } };
    document.body.addEventListener("click", (e) => { const m = e.target.closest(".more"); if (m) { m.parentNode.textContent = m.dataset.full; } });
    await select(cur.id);
  }

  async function select(id) {
    cur = pfs.find((p) => p.id === id); store.set("ipd_pf", id); month = "";
    document.querySelectorAll("#pills button").forEach((b) => b.classList.toggle("on", +b.dataset.id === id));
    $("view").innerHTML = "<p class='hint'>Loading…</p>";
    try { if (!cache[id]) cache[id] = await I.fetchTrades(id); } catch (e) { $("view").textContent = "Could not load trades."; return; }
    A = I.analyze(cur, cache[id]); A.trades = cache[id]; render();
  }

  const tile = (l, v, c = "") => `<div class="card stat"><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`;
  function kpis() {
    const a = A;
    $("usingLine").textContent = `Using ${cur.capital_pct}% of capital per trade (${I.inr(a.cap * cur.capital_pct / 100)})`;
    $("metaLine").textContent = `Index options trading performance · Results, plans and ideas${a.lastUpdated ? " · Last updated " + I.fmtDate(a.lastUpdated) : ""}`;
    $("kpis").innerHTML = [
      tile("Starting capital", I.inr(a.cap)), tile("Gross P&L", I.pnl(a.gross), I.cls(a.gross)), tile("Total charges", I.inr(a.charges), "neg"),
      tile("Net P&L", I.pnl(a.net), I.cls(a.net)), tile("Return on capital", (a.ret > 0 ? "+" : "") + a.ret.toFixed(1) + "%", I.cls(a.ret)), tile("Ending equity", I.inr(a.equity)),
      tile("Points moved", I.pts(a.points), I.cls(a.points)), tile("Booked TSL points", I.pts(a.tsl), I.cls(a.tsl)), tile("Total trades", a.n),
      tile("Wins", a.wins, "pos"), tile("Losses", a.losses, "neg"), tile("Win rate", a.winRate.toFixed(1) + "%"),
      tile("Avg points / trade", I.num(a.avgPts, 1)), tile("TSL points / trade", I.num(a.avgTsl, 1)), tile("Profit factor", a.pf === Infinity ? "∞" : a.pf.toFixed(2)),
      tile("Avg winning trade", I.pnl(a.avgWin), "pos"), tile("Avg losing trade", I.pnl(a.avgLoss), "neg"), tile("Best trade", I.pnl(a.best), "pos"),
      tile("Worst trade", I.pnl(a.worst), "neg"), tile("Max drawdown", I.inr(a.mdd), "neg")].join("");
  }

  function note(t) { const s = t.notes || ""; return s.length > 70 ? `<span>${I.esc(s.slice(0, 70))}… <a class="more" data-full="${I.esc(s)}">Read more</a></span>` : (I.esc(s) || "–"); }

  function periodTable(rows, first) {
    const r = rows.slice().reverse();
    return `<div class="card"><div id="bars"></div></div><div class="scroll" style="margin-top:14px"><table><thead><tr><th>${first}</th><th class="r">Trades</th><th class="r">Wins</th><th class="r">Losses</th><th class="r">Points</th><th class="r">Gross P&amp;L</th><th class="r">Charges</th><th class="r">Net P&amp;L</th><th class="r">Return</th></tr></thead><tbody>` +
      r.map((x) => `<tr><td>${I.esc(x.label)}</td><td class="r">${x.trades}</td><td class="r">${x.wins}</td><td class="r">${x.losses}</td><td class="r ${I.cls(x.points)}">${I.pts(x.points)}</td><td class="r ${I.cls(x.gross)}">${I.pnl(x.gross)}</td><td class="r">${I.inr(x.charges)}</td><td class="r ${I.cls(x.net)}">${I.pnl(x.net)}</td><td class="r ${I.cls(x.net)}">${(x.net / A.cap * 100).toFixed(1)}%</td></tr>`).join("") + "</tbody></table></div>";
  }

  async function render() {
    kpis();
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    const v = $("view");
    if (tab === "overview") {
      const bs = A.byStatus, row = (n) => `<tr><td>${n}</td><td class="r">${bs[n].trades}</td><td class="r ${I.cls(bs[n].points)}">${I.pts(bs[n].points)}</td><td class="r ${I.cls(bs[n].gross)}">${I.pnl(bs[n].gross)}</td><td class="r ${I.cls(bs[n].net)}">${I.pnl(bs[n].net)}</td></tr>`;
      v.innerHTML = `<div class="card"><div class="stat"><div class="l">Equity curve (₹)</div></div><div id="eq" style="margin-top:8px"></div></div>
        <div class="card" style="margin-top:14px"><div class="stat"><div class="l">Breakdown by status</div></div><div class="scroll free" style="border:0"><table><thead><tr><th>Status</th><th class="r">Trades</th><th class="r">Net points</th><th class="r">Gross P&amp;L</th><th class="r">Net P&amp;L</th></tr></thead><tbody>${["Profit", "Loss", "Breakeven"].map(row).join("")}</tbody></table></div></div>`;
      I.equityChart($("eq"), A.curve, A.cap);
    } else if (tab === "log") {
      const months = [...new Set(A.trades.map((t) => t.trade_date.slice(0, 7)))].reverse();
      const list = A.trades.filter((t) => !month || t.trade_date.startsWith(month)).slice().reverse();
      v.innerHTML = `<div class="card"><select id="mSel" style="width:auto;margin-bottom:12px"><option value="">All months</option>${months.map((m) => `<option value="${m}" ${m === month ? "selected" : ""}>${I.monthLabel(m)}</option>`).join("")}</select>
        <div class="scroll"><table><thead><tr><th>Date</th><th>Strike</th><th class="r">Qty</th><th class="r">Buy price</th><th class="r">Exit price</th><th class="r">Buy value</th><th class="r">Sell value</th><th class="r">TSL pts</th><th class="r">Points</th><th class="r">Gross P&amp;L</th><th class="r">Charges</th><th class="r">Net P&amp;L</th><th>Status</th><th>Trade note</th></tr></thead><tbody>` +
        list.map((t) => I.isClosed(t) ? `<tr><td>${I.fmtDate(t.trade_date)}</td><td>${I.esc(t.instrument)}</td><td class="r">${t.qty}</td><td class="r">${I.num(t.entry_price)}</td><td class="r">${I.num(t.exit_price)}</td><td class="r">${I.inr(t.entry_price * t.qty)}</td><td class="r">${I.inr(t.exit_price * t.qty)}</td><td class="r ${I.cls(t.tsl_points)}">${I.pts(t.tsl_points)}</td><td class="r ${I.cls(t.points)}">${I.pts(t.points)}</td><td class="r ${I.cls(t.gross_pnl)}">${I.pnl(t.gross_pnl)}</td><td class="r">${I.inr(t.charges)}</td><td class="r ${I.cls(t.net_pnl)}">${I.pnl(t.net_pnl)}</td><td>${t.status}</td><td style="white-space:normal;min-width:180px">${note(t)}</td></tr>`
          : `<tr style="color:var(--mut)"><td>${I.fmtDate(t.trade_date)}</td><td>${I.esc(t.instrument)}</td><td colspan="11">${t.status === "Open" ? "Open trade" : "Not active"}</td><td style="white-space:normal">${note(t)}</td></tr>`).join("") +
        "</tbody></table></div></div>";
      $("mSel").onchange = (e) => { month = e.target.value; render(); };
    } else if (tab === "daily" || tab === "weekly" || tab === "monthly") {
      const rows = A[tab], first = { daily: "Date", weekly: "Week", monthly: "Month" }[tab];
      v.innerHTML = periodTable(rows, first); I.barChart($("bars"), rows);
    } else {
      v.innerHTML = "<p class='hint'>Loading…</p>";
      if (!plans) { const { data } = await I.sb.from("plans").select("*").order("created_at", { ascending: false }); plans = data || []; }
      v.innerHTML = plans.length ? plans.map((p) => `<div class="card plan"><div class="meta"><span class="tag Open">${I.esc(p.kind)}</span> &nbsp;${I.fmtDate(p.created_at)}</div><h3 style="margin:6px 0 0">${I.esc(p.title)}</h3><p>${I.esc(p.details)}</p></div>`).join("") : "<p class='hint'>No plans or ideas posted yet.</p>";
    }
  }
  boot();
})();
