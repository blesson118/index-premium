(function () {
  const I = IPD, sb = I.sb, $ = (id) => document.getElementById(id);
  const num = (v) => v === "" || v == null || isNaN(Number(v)) ? null : Number(v);
  let monthSel, pfs = [], pid = null, trades = [], lots = [], plans = [], editId = null, lotTouched = false;
  const cur = () => pfs.find((p) => p.id === pid);
  const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

  function toast(t, ok) { const d = document.createElement("div"); d.className = "toast " + (ok ? "ok" : "err"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ok ? 2500 : 6000); }
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); toast(e.message || String(e), false); } };
  const show = (id) => ["authBox", "app"].forEach((x) => $(x).classList.toggle("hidden", x !== id));

  /* ---------- login ---------- */
  if (!sb) { show("authBox"); $("authMsg").className = "msg err"; $("authMsg").textContent = "Site not configured yet (see js/config.js)."; }
  $("authForm").onsubmit = async (e) => { e.preventDefault(); if (!sb) return;
    const { error } = await sb.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
    if (error) { $("authMsg").className = "msg err"; $("authMsg").textContent = error.message; return; } init(); };
  $("out").onclick = async () => { await sb.auth.signOut(); show("authBox"); };

  const init = guard(async () => {
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return show("authBox");
    const { data: p } = await sb.from("profiles").select("role").eq("id", session.user.id).single();
    if (!p || p.role !== "admin") { await sb.auth.signOut(); show("authBox"); $("authMsg").className = "msg err"; $("authMsg").textContent = "This account is not an admin."; return; }
    show("app"); $("f_date").value = today(); await loadAll();
  });

  async function loadAll(keep) {
    pfs = await I.loadPortfolios();
    lots = (await sb.from("lot_sizes").select("*").order("instrument")).data || [];
    plans = (await sb.from("plans").select("*").order("created_at", { ascending: false })).data || [];
    if (!pfs.length) { const r = await sb.from("portfolios").insert({ name: "₹5 Lakh" }).select(); pfs = r.data; }
    if (!pid || !pfs.some((p) => p.id === pid) || keep === false) pid = pfs[0].id;
    renderPills(); renderLots(); renderPlans(); await loadTrades();
  }
  async function loadTrades() { trades = await I.fetchTrades(pid); renderSettings(); renderLog(); renderAlso(); calc(); }

  /* ---------- portfolios ---------- */
  function renderPills() {
    $("pills").innerHTML = pfs.map((p) => `<button data-id="${p.id}" class="${p.id === pid ? "on" : ""}">${I.esc(p.name)}</button>`).join("") + `<button data-add="1" title="New capital section">+</button>`;
    $("editing").innerHTML = `You are editing: <b>${I.esc(cur().name)}</b> (use the buttons above to switch portfolio)`;
  }
  $("pills").onclick = guard(async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.add) {
      const name = prompt("Name for the new capital section (e.g. ₹10 Lakh):"); if (!name) return;
      const cap = Number(prompt("Starting capital in ₹ (e.g. 1000000):", "1000000")); if (!cap) return;
      const r = await sb.from("portfolios").insert({ name: name.trim(), starting_capital: cap, default_lot: 1, sort_order: pfs.length }).select(); if (r.error) throw r.error;
      pid = r.data[0].id; clearForm(); await loadAll(); toast("Section added ✓", true); return;
    }
    pid = +b.dataset.id; clearForm(); renderPills(); await loadTrades();
  });

  /* ---------- helpers: lot / qty / charges ---------- */
  function lotFor(strike, p) {
    const s = String(strike || "").trim().toUpperCase(), tok = s.split(/\s+/)[0];
    let hit = lots.find((l) => l.instrument === tok);
    if (!hit) hit = lots.filter((l) => s.startsWith(l.instrument)).sort((a, b) => b.instrument.length - a.instrument.length)[0];
    return hit ? hit.lot : (p || cur()).default_lot || 1;
  }
  const qtyFor = (p, entry, lot) => Math.max(lot, Math.floor(p.starting_capital * p.capital_pct / 100 / entry / lot) * lot);
  const chargesFor = (p, qty, exit) => I.round2(qty * exit * p.charge_pct / 100 + 2 * p.flat_charge);

  function buildRow(p, f, qty) {
    if (f.notActive) return { portfolio_id: p.id, trade_date: f.date, instrument: f.inst, status: "Not active", qty: null, entry_price: null, exit_price: null, tsl_points: null, charges: null, notes: f.notes };
    const closed = f.entry != null && f.exit != null;
    return { portfolio_id: p.id, trade_date: f.date, instrument: f.inst, status: closed ? (f.exit > f.entry ? "Profit" : f.exit < f.entry ? "Loss" : "Breakeven") : "Open",
      qty, entry_price: f.entry, exit_price: f.exit, tsl_points: f.tsl, charges: closed ? chargesFor(p, qty, f.exit) : null, notes: f.notes };
  }

  /* ---------- trade form ---------- */
  function formVals() {
    return { date: $("f_date").value, inst: $("f_inst").value.trim().toUpperCase().replace(/\s+/g, " "), qty: num($("f_qty").value), entry: num($("f_entry").value), exit: num($("f_exit").value),
      lot: num($("f_lot").value) || 1, tsl: num($("f_tsl").value), notes: $("f_notes").value.trim() || null, notActive: $("f_na").checked };
  }
  function calc() {
    const p = cur(); if (!p) return; const f = formVals();
    let t = `${p.capital_pct}% of ${I.inr(p.starting_capital)} = ${I.inr(p.starting_capital * p.capital_pct / 100)}`;
    if (f.entry) { const q = f.qty || qtyFor(p, f.entry, f.lot); t += ` → qty ${q} at ${f.entry}`;
      if (f.exit != null) { const pts = f.exit - f.entry, ch = chargesFor(p, q, f.exit); t += ` · points ${I.pts(pts)} · net ≈ ${I.pnl(pts * q - ch)} (charges ${I.inr(ch, 2)})`; } }
    $("calc").textContent = t;
  }
  $("f_inst").oninput = () => { if (!lotTouched) $("f_lot").value = lotFor($("f_inst").value); calc(); };
  $("f_lot").oninput = () => { lotTouched = true; calc(); };
  ["f_qty", "f_entry", "f_exit"].forEach((i) => ($(i).oninput = calc));

  function renderAlso() {
    const others = pfs.filter((p) => p.id !== pid);
    $("alsoBox").classList.toggle("hidden", !others.length || !!editId);
    $("also").innerHTML = others.map((p) => `<label><input type="checkbox" value="${p.id}" checked> ${I.esc(p.name)}</label>`).join("");
  }
  function clearForm() { editId = null; lotTouched = false; $("tf").reset(); $("f_date").value = today(); $("f_lot").value = 1; $("formTitle").textContent = "Add or edit a trade"; $("saveBtn").textContent = "Save trade"; renderAlso(); calc(); }
  $("cancelBtn").onclick = clearForm;

  $("tf").onsubmit = guard(async (e) => {
    e.preventDefault(); const f = formVals(), p = cur();
    if (!f.notActive && (f.entry == null)) throw new Error("Enter the entry price (or tick Not active).");
    const q0 = f.notActive ? null : (f.qty || qtyFor(p, f.entry, f.lot));
    if (editId) {
      const r = await sb.from("trades").update(buildRow(p, f, q0)).eq("id", editId); if (r.error) throw r.error;
      toast("Trade updated ✓", true);
    } else {
      const rows = [buildRow(p, f, q0)];
      document.querySelectorAll("#also input:checked").forEach((c) => { const o = pfs.find((x) => x.id === +c.value);
        rows.push(buildRow(o, f, f.notActive ? null : qtyFor(o, f.entry, f.lot))); });
      const r = await sb.from("trades").insert(rows); if (r.error) throw r.error;
      toast(`Saved to ${rows.length} portfolio${rows.length > 1 ? "s" : ""} ✓`, true);
    }
    clearForm(); await loadTrades();
  });

  /* ---------- trade log ---------- */
  function renderLog() {
    const months = [...new Set(trades.map((t) => t.trade_date.slice(0, 7)))].reverse();
    $("fMonth").innerHTML = '<option value="">All months</option>' + months.map((m) => `<option value="${m}">${I.monthLabel(m)}</option>`).join("");
    $("fMonth").value = monthSel === undefined || !(monthSel === "" || months.includes(monthSel)) ? (months[0] || "") : monthSel;
    const m = $("fMonth").value, list = trades.filter((t) => !m || t.trade_date.startsWith(m)).slice().reverse(), a = I.analyze(cur(), list);
    $("tot").textContent = `${list.length} rows · net ${I.pnl(a.net)} · ${I.pts(a.points)} pts`;
    $("rows").innerHTML = list.map((t) => `<tr><td>${I.fmtDate(t.trade_date)}</td><td>${I.esc(t.instrument)}</td><td class="r">${I.num(t.qty)}</td><td class="r">${I.num(t.entry_price)}</td><td class="r">${I.num(t.exit_price)}</td><td class="r">${I.num(t.tsl_points)}</td>
      <td class="r ${I.cls(t.points)}">${I.pts(t.points)}</td><td class="r">${I.num(t.charges)}</td><td class="r ${I.cls(t.net_pnl)}">${I.pnl(t.net_pnl)}</td><td>${I.statusTag(t.status)}</td><td style="white-space:normal;min-width:140px">${I.esc(t.notes)}</td>
      <td><button class="btn alt sm" data-e="${t.id}">Edit</button> <button class="btn red sm" data-d="${t.id}">×</button></td></tr>`).join("") || '<tr><td colspan="12" class="hint">No trades.</td></tr>';
  }
  $("fMonth").onchange = () => { monthSel = $("fMonth").value; renderLog(); };
  $("rows").onclick = guard(async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.e) { const t = trades.find((x) => x.id === +b.dataset.e); editId = t.id; lotTouched = true; window.scrollTo({ top: 0, behavior: "smooth" });
      $("formTitle").textContent = "Edit trade"; $("saveBtn").textContent = "Update trade";
      $("f_date").value = t.trade_date; $("f_inst").value = t.instrument; $("f_qty").value = t.qty ?? ""; $("f_entry").value = t.entry_price ?? ""; $("f_exit").value = t.exit_price ?? "";
      $("f_lot").value = lotFor(t.instrument); $("f_tsl").value = t.tsl_points ?? ""; $("f_notes").value = t.notes ?? ""; $("f_na").checked = t.status === "Not active"; renderAlso(); calc();
    } else if (b.dataset.d) { if (!confirm("Delete this trade permanently?")) return;
      const r = await sb.from("trades").delete().eq("id", +b.dataset.d); if (r.error) throw r.error; await loadTrades(); toast("Deleted", true); }
  });

  /* ---------- Excel / CSV upload ---------- */
  const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  function toYmd(v) {
    if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
    if (typeof v === "number") { const d = XLSX.SSF.parse_date_code(v); return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`; }
    const s = String(v ?? "").trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return null;
  }
  $("u_go").onclick = guard(async () => {
    const file = $("u_file").files[0]; if (!file) throw new Error("Choose a file first.");
    const p = cur(), wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true });
    const defLot = num($("u_lot").value) || 1, fileLots = {};
    const recs = raw.map((r) => { const o = {}; for (const k in r) o[norm(k)] = r[k]; return o; }).map((o) => {
      const date = toYmd(o.date), inst = String(o.strike ?? o.instrument ?? "").trim().toUpperCase().replace(/\s+/g, " ");
      const tslRaw = o.tslhitpoints ?? o.tslpts ?? o.tsl, na = /not\s*active/i.test(String(tslRaw ?? "")) || /not\s*active/i.test(String(o.status ?? ""));
      const lot = num(o.lotsize); if (lot && inst) fileLots[inst.split(" ")[0]] = lot;
      return { date, inst, qty: num(o.qty), entry: num(o.entryprice ?? o.buyprice), exit: num(o.exitprice), tsl: na ? null : num(tslRaw), lot, na, notes: (o.notes ?? o.tradenote ?? o.note ?? null) ? String(o.notes ?? o.tradenote ?? o.note).trim() : null };
    }).filter((o) => o.date && o.inst);
    if (!recs.length) throw new Error("No trade rows found. Check the column names (Date, Strike, Qty, Entry Price, Exit Price, TSL Hit Points).");
    const calcQty = $("u_qty").value === "calc";
    let rows = recs.map((o) => {
      const na = o.na || (o.entry == null && o.exit == null);
      const lot = o.lot || fileLots[o.inst.split(" ")[0]] || (lots.some((l) => l.instrument === o.inst.split(" ")[0]) ? lotFor(o.inst, p) : defLot);
      const qty = na ? null : (calcQty || !o.qty ? qtyFor(p, o.entry, lot) : o.qty);
      return buildRow(p, { date: o.date, inst: o.inst, entry: o.entry, exit: o.exit, tsl: o.tsl, notes: o.notes, notActive: na }, qty);
    });
    const replace = $("u_mode").value === "replace";
    if (!replace) { const key = (t) => [t.trade_date, t.instrument, t.entry_price, t.exit_price].join("|"), have = new Set(trades.map(key)); rows = rows.filter((r) => !have.has(key(r))); }
    if (!rows.length) { toast("Nothing new to add — all rows already exist.", true); return; }
    if (!confirm(replace ? `Replace ALL ${trades.length} trades in ${p.name} with ${rows.length} rows from the file?` : `Add ${rows.length} new trades to ${p.name}?`)) return;
    if (replace) { const d = await sb.from("trades").delete().eq("portfolio_id", pid); if (d.error) throw d.error; }
    for (let i = 0; i < rows.length; i += 200) { const r = await sb.from("trades").insert(rows.slice(i, i + 200)); if (r.error) throw r.error; }
    $("u_file").value = ""; await loadTrades(); toast(`Imported ${rows.length} trades ✓`, true);
  });

  /* ---------- lot sizes ---------- */
  function renderLots() {
    $("lots").innerHTML = lots.map((l) => `<div class="lotrow"><b>${I.esc(l.instrument)}</b><input type="number" min="1" value="${l.lot}" data-i="${I.esc(l.instrument)}"><button class="btn red sm" data-x="${I.esc(l.instrument)}">×</button></div>`).join("");
  }
  $("lots").onchange = guard(async (e) => { const i = e.target.dataset.i; if (!i) return; const v = num(e.target.value); if (!v || v < 1) return;
    const r = await sb.from("lot_sizes").upsert({ instrument: i, lot: v }); if (r.error) throw r.error; lots.find((l) => l.instrument === i).lot = v; toast("Lot size saved ✓", true); });
  $("lots").onclick = guard(async (e) => { const x = e.target.dataset.x; if (!x) return; if (!confirm("Remove " + x + "?")) return;
    const r = await sb.from("lot_sizes").delete().eq("instrument", x); if (r.error) throw r.error; lots = lots.filter((l) => l.instrument !== x); renderLots(); });
  $("l_add").onclick = guard(async () => { const n = $("l_name").value.trim().toUpperCase(), v = num($("l_val").value); if (!n || !v) throw new Error("Enter instrument and lot size.");
    const r = await sb.from("lot_sizes").upsert({ instrument: n, lot: v }); if (r.error) throw r.error;
    lots = lots.filter((l) => l.instrument !== n).concat({ instrument: n, lot: v }).sort((a, b) => a.instrument < b.instrument ? -1 : 1); $("l_name").value = $("l_val").value = ""; renderLots(); toast("Saved ✓", true); });

  /* ---------- Excel download ---------- */
  function sheetFor(p, tr) {
    let cum = 0; const head = ["Date", "Strike", "Qty", "Entry Price", "Exit Price", "TSL Hit Points", "Buy Value", "Sell Value", "Points", "Gross P&L", "Charges", "Net P&L", "Status", "Cumulative Net P&L", "Equity", "Notes"];
    const rows = tr.map((t) => { const c = I.isClosed(t); if (c) cum += Number(t.net_pnl);
      return [t.trade_date, t.instrument, t.qty, t.entry_price, t.exit_price, c ? t.tsl_points : "NOT ACTIVE", c ? t.entry_price * t.qty : null, c ? t.exit_price * t.qty : null, t.points, t.gross_pnl, t.charges, t.net_pnl, t.status, c ? I.round2(cum) : null, c ? I.round2(p.starting_capital + cum) : null, t.notes]; });
    return XLSX.utils.aoa_to_sheet([head, ...rows]);
  }
  $("d_one").onclick = guard(async () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, sheetFor(cur(), trades), cur().name.replace(/[\\\/?*\[\]:]/g, "").slice(0, 30) || "Trades"); XLSX.writeFile(wb, `Index-Premium-${cur().name.replace(/[^\w]+/g, "") || "portfolio"}-${today()}.xlsx`); });
  $("d_all").onclick = guard(async () => { const wb = XLSX.utils.book_new(); const used = new Set();
    for (const p of pfs) { const tr = p.id === pid ? trades : await I.fetchTrades(p.id); let n = p.name.replace(/[\\\/?*\[\]:]/g, "").slice(0, 28) || "Sheet"; while (used.has(n)) n += "_"; used.add(n); XLSX.utils.book_append_sheet(wb, sheetFor(p, tr), n); }
    XLSX.writeFile(wb, `Index-Premium-full-backup-${today()}.xlsx`); });

  /* ---------- portfolio settings ---------- */
  function renderSettings() { const p = cur(); $("s_name").value = p.name; $("s_cap").value = p.starting_capital; $("s_pct").value = p.capital_pct; $("s_lot").value = p.default_lot; $("s_flat").value = p.flat_charge; $("s_chg").value = p.charge_pct; $("u_lot").value = p.default_lot; }
  $("s_save").onclick = guard(async () => {
    const v = { name: $("s_name").value.trim(), starting_capital: num($("s_cap").value), capital_pct: num($("s_pct").value), default_lot: num($("s_lot").value) || 1, flat_charge: num($("s_flat").value) ?? 20, charge_pct: num($("s_chg").value) ?? 0.1 };
    if (!v.name || !v.starting_capital || !v.capital_pct) throw new Error("Name, capital and % are required.");
    const r = await sb.from("portfolios").update(v).eq("id", pid); if (r.error) throw r.error; Object.assign(cur(), v); renderPills(); calc(); toast("Settings saved ✓", true); });
  $("s_del").onclick = guard(async () => {
    if (pfs.length < 2) throw new Error("You must keep at least one capital section.");
    if (!confirm(`Delete "${cur().name}" and ALL its ${trades.length} trades? This cannot be undone. (Tip: download a backup first.)`)) return;
    if (prompt("Type DELETE to confirm:") !== "DELETE") return;
    const r = await sb.from("portfolios").delete().eq("id", pid); if (r.error) throw r.error; clearForm(); await loadAll(false); toast("Section deleted", true); });

  /* ---------- plans & ideas ---------- */
  function renderPlans() {
    $("plans").innerHTML = plans.map((p) => `<div class="card plan"><div class="meta"><span class="tag Open">${I.esc(p.kind)}</span> ${I.fmtDate(p.created_at)} <button class="btn red sm" style="float:right" data-p="${p.id}">×</button></div><b>${I.esc(p.title)}</b><p>${I.esc(p.details)}</p></div>`).join("");
  }
  $("p_add").onclick = guard(async () => { const title = $("p_title").value.trim(); if (!title) throw new Error("Enter a title.");
    const r = await sb.from("plans").insert({ title, kind: $("p_kind").value, details: $("p_det").value.trim() || null }).select(); if (r.error) throw r.error;
    plans.unshift(r.data[0]); $("p_title").value = $("p_det").value = ""; renderPlans(); toast("Note added ✓", true); });
  $("plans").onclick = guard(async (e) => { const id = e.target.dataset.p; if (!id || !confirm("Delete this note?")) return;
    const r = await sb.from("plans").delete().eq("id", +id); if (r.error) throw r.error; plans = plans.filter((p) => p.id !== +id); renderPlans(); });

  if (sb) init();
})();
