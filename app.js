(()=>{
const $=id=>document.getElementById(id),APP=$("app"),ADMIN=!!window.IS_ADMIN;
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
let S={name:"",capital:500000,brokerage:20,other_pct:0.001,updated_at:null},T=[],N=[],PF=[],LOT=[],LOTERR=false,CUR=null,EDIT=null,TAB="ov",AUTH=false;
const R=l=>"₹"+Math.round(l).toLocaleString("en-IN"),SG=x=>(x>=0?"+":"−")+R(Math.abs(x)),C=x=>x>=0?"up":"dn";
const P=x=>(x>0?"+":x<0?"−":"")+Math.abs(x).toLocaleString("en-IN",{maximumFractionDigits:1});
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fd=d=>new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
const msg=t=>{const e=$("st");if(e)e.textContent=t};
const tbl=(el,h,d,fn)=>{$(el).innerHTML="<tr>"+h.map(x=>`<th>${x}</th>`).join("")+"</tr>"+d.map(fn).join("")};

const normU=s=>String(s==null?"":s).toUpperCase().replace(/[^A-Z0-9&]/g,"");
const lotFor=st=>{const s=normU(st);let best=null;LOT.forEach(l=>{const n=normU(l.name);if(n&&s.startsWith(n)&&(!best||n.length>normU(best.name).length))best=l});return best?{lot:+best.lot,name:best.name}:null};
const instKey=st=>{const m=lotFor(st);return m?normU(m.name):((normU(st).match(/^[A-Z&]+/)||[st])[0])};
const okDate=d=>{const t=new Date(d+"T00:00:00Z");return !isNaN(t)&&t.toISOString().slice(0,10)===d};
const noteCell=n=>{n=(n||"").trim();if(!n)return'<td class="nt mu">–</td>';if(n.length<=70)return`<td class="nt">${esc(n)}</td>`;return`<td class="nt"><span class="s">${esc(n.slice(0,70))}… </span><span class="f" hidden>${esc(n)} </span><button class="rm" data-rm="1">Read more</button></td>`};
function calc(t){
 if(!t.active||t.qty==null||t.entry_price==null||t.exit_price==null)return{...t,off:true};
 const q=+t.qty,en=+t.entry_price,ex=+t.exit_price,buy=q*en,sell=q*ex,gross=sell-buy,ch=2*S.brokerage+sell*S.other_pct;
 return{...t,q,en,ex,buy,sell,pts:ex-en,gross,ch,net:gross-ch,tsl:+t.tsl_points||0,st:gross>0?"Profit":gross<0?"Loss":"Breakeven"};
}
async function load(){
 const pr=await sb.from("portfolios").select("*").order("sort").order("id");
 if(pr.error||!pr.data.length){APP.innerHTML=`<p class="sub">Could not load data. Check config.js and your Supabase setup.</p>`;return}
 PF=pr.data;const h=+location.hash.slice(1);if(!PF.find(p=>p.id===CUR))CUR=(PF.find(p=>p.id===h)||PF[0]).id;
 const[a,b]=await Promise.all([sb.from("trades").select("*").eq("portfolio_id",CUR).order("trade_date").order("id").range(0,4999),sb.from("notes").select("*").order("id",{ascending:false})]);
 if(a.error||b.error){APP.innerHTML=`<p class="sub">Could not load data. Check config.js and your Supabase setup.</p>`;return}
 T=a.data;N=b.data;S=PF.find(p=>p.id===CUR);
 if(ADMIN){const ls=await sb.from("lot_sizes").select("*").order("name");LOTERR=!!ls.error;LOT=ls.error?[]:ls.data}
 shell();render();
}
function shell(){
 APP.innerHTML=`<div class="top"><div><h1>Index Premium</h1><p class="tp" id="tp"></p><p class="sub">Index options trading performance · Results, plans and ideas · Last updated <span id="upd"></span></p></div>${ADMIN?'<button class="btn" id="so">Sign out</button>':""}</div>
<div class="pf" id="pf">${PF.map(p=>`<button data-pf="${p.id}"${p.id===CUR?' class="on"':""}>${esc(p.name)}</button>`).join("")}${ADMIN?'<button data-add="1" title="Add a new capital section">+</button>':""}</div>${ADMIN?adminPanel():""}<div class="grid" id="kpi"></div>
<nav id="nav">${[["ov","Overview"],["lg","Trade log"],["dy","Daily P&amp;L"],["wk","Weekly"],["mo","Monthly"],["pl","Plans &amp; ideas"]].map(([t,l])=>`<button data-t="${t}"${t===TAB?' class="on"':""}>${l}</button>`).join("")}</nav>
<div class="sec" id="ov"><div class="c"><div class="k">Equity curve (₹)</div><div id="eq"></div></div><div class="c sc"><div class="k">Breakdown by status</div><table id="tb"></table></div></div>
<div class="sec" id="lg"><div class="c"><select id="mf" style="margin-bottom:10px"></select><div class="sc"><table id="tl"></table></div></div></div>
<div class="sec" id="dy"><div class="c sc"><table id="td"></table></div></div><div class="sec" id="wk"><div class="c sc"><table id="tw"></table></div></div>
<div class="sec" id="mo"><div class="c sc"><table id="tm"></table></div></div><div class="sec" id="pl"><div class="c" id="notes"></div></div>
<footer>Trading in derivatives involves substantial risk; past performance does not guarantee future results. For information only, not investment advice.</footer>`;
 $(TAB).classList.add("on");$("nav").onclick=e=>{const t=e.target.dataset.t;if(!t)return;TAB=t;document.querySelectorAll("nav button,.sec").forEach(x=>x.classList.remove("on"));e.target.classList.add("on");$(t).classList.add("on")};
 $("pf").onclick=e=>{if(e.target.dataset.add){addPortfolio();return}const id=+e.target.dataset.pf;if(!id)return;CUR=id;EDIT=null;location.hash=id;load()};
 $("mf").onchange=render;if(ADMIN)wireAdmin();
}
function render(){
 const rows=T.map(calc),tr=rows.filter(r=>!r.off),CAP=+S.capital||1;
 $("tp").textContent="Using "+(+(S.trade_pct??30))+"% of capital per trade ("+R(S.capital*(+(S.trade_pct??30))/100)+")";$("upd").textContent=S.updated_at?new Date(S.updated_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"–";
 const sum=(a,k)=>a.reduce((x,y)=>x+y[k],0),gross=sum(tr,"gross"),ch=sum(tr,"ch"),net=sum(tr,"net"),pts=sum(tr,"pts"),tsl=sum(tr,"tsl");
 const wins=tr.filter(r=>r.st==="Profit"),loss=tr.filter(r=>r.st==="Loss"),be=tr.filter(r=>r.st==="Breakeven");
 const gw=sum(wins,"gross"),gl=Math.abs(sum(loss,"gross")),n=tr.length||1;
 let cum=0,pk=0,dd=0;const eq=tr.map(r=>{cum+=r.net;pk=Math.max(pk,cum);dd=Math.min(dd,cum-pk);return{d:r.trade_date,v:CAP+cum}});
 const best=tr.length?Math.max(...tr.map(r=>r.gross)):0,worst=tr.length?Math.min(...tr.map(r=>r.gross)):0;
 const kp=[["Starting capital",R(CAP),""],["Gross P&L",SG(gross),C(gross)],["Total charges",R(ch),"dn"],["Net P&L",SG(net),C(net)],["Return on capital",(net>=0?"+":"−")+(Math.abs(net)/CAP*100).toFixed(1)+"%",C(net)],["Ending equity",R(CAP+net),""],["Points moved",P(pts),C(pts)],["Booked TSL points",P(tsl),C(tsl)],["Total trades",tr.length,""],["Wins",wins.length,"up"],["Losses",loss.length,"dn"],["Win rate",tr.length?(wins.length/tr.length*100).toFixed(1)+"%":"–",""],["Avg points / trade",(pts/n).toFixed(1),""],["TSL points / trade",(tsl/n).toFixed(1),""],["Profit factor",gl?(gw/gl).toFixed(2):"–",""],["Avg winning trade",R(gw/(wins.length||1)),"up"],["Avg losing trade",loss.length?SG(-gl/loss.length):"–",loss.length?"dn":""],["Best trade",SG(best),C(best)],["Worst trade",SG(worst),C(worst)],["Max drawdown",R(Math.abs(dd)),"dn"]];
 $("kpi").innerHTML=kp.map(([k,v,c])=>`<div class="c" style="margin:0"><div class="k">${k}</div><div class="v ${c}">${v}</div></div>`).join("");
 if(eq.length){const W=900,H=280,Pd=50,vs=eq.map(e=>e.v).concat(CAP),mn=Math.min(...vs),mx=Math.max(...vs),x=i=>Pd+i*(W-Pd-10)/Math.max(eq.length-1,1),y=v=>H-24-(v-mn)/((mx-mn)||1)*(H-44);
  $("eq").innerHTML=`<svg viewBox="0 0 ${W} ${H}"><line x1="${Pd}" x2="${W-10}" y1="${y(CAP)}" y2="${y(CAP)}" stroke="var(--bd)" stroke-dasharray="4"/><polyline fill="none" stroke="var(--ac)" stroke-width="2.5" points="${eq.map((e,i)=>x(i)+","+y(e.v)).join(" ")}"/><text x="4" y="${y(mx)+4}" font-size="11" fill="var(--mu)">${R(mx)}</text><text x="4" y="${y(mn)+4}" font-size="11" fill="var(--mu)">${R(mn)}</text><text x="${Pd}" y="${H-4}" font-size="11" fill="var(--mu)">${fd(eq[0].d)}</text><text x="${W-10}" y="${H-4}" font-size="11" text-anchor="end" fill="var(--mu)">${fd(eq[eq.length-1].d)}</text></svg>`}else $("eq").textContent="No trades yet.";
 const bd=[["Profit",wins],["Loss",loss],["Breakeven",be]];
 tbl("tb",["Status","Trades","Net points","Gross P&L","Net P&L"],bd,([s,a])=>`<tr><td>${s}</td><td>${a.length}</td><td class="${C(sum(a,"pts"))}">${P(sum(a,"pts"))}</td><td class="${C(sum(a,"gross"))}">${SG(sum(a,"gross"))}</td><td class="${C(sum(a,"net"))}"><b>${SG(sum(a,"net"))}</b></td></tr>`);
 const sel=$("mf").value,months=[...new Set(rows.map(r=>r.trade_date.slice(0,7)))],f=$("mf").value;
 if(ADMIN&&$("bi")){const cur=$("bi").value,m={};T.filter(t=>t.active).forEach(t=>{const k=instKey(t.strike);m[k]=(m[k]||0)+1});$("bi").innerHTML='<option value="">Choose an instrument…</option>'+Object.entries(m).sort().map(([k,n])=>`<option value="${esc(k)}"${k===cur?" selected":""}>${esc(k)} (${n} trades)</option>`).join("")}
 $("mf").innerHTML='<option value="">All months</option>'+months.map(m=>`<option${m===sel?" selected":""}>${m}</option>`).join("");
 tbl("tl",["Date","Strike","Qty","Buy price","Exit price","Buy value","Sell value","TSL pts","Points","Gross P&L","Charges","Net P&L","Status","Trade note"].concat(ADMIN?[""]:[]),rows.filter(r=>!sel||r.trade_date.startsWith(sel)).reverse(),r=>r.off
  ?`<tr class="off"><td>${fd(r.trade_date)}</td><td>${esc(r.strike)}</td><td colspan="11">Not active</td>${noteCell(r.notes)}${ADMIN?`<td>${act(r.id)}</td>`:""}</tr>`
  :`<tr><td>${fd(r.trade_date)}</td><td>${esc(r.strike)}</td><td>${r.q}</td><td>${r.en}</td><td>${r.ex}</td><td>${R(r.buy)}</td><td>${R(r.sell)}</td><td>${P(r.tsl)}</td><td class="${C(r.pts)}">${P(r.pts)}</td><td class="${C(r.gross)}">${SG(r.gross)}</td><td>${R(r.ch)}</td><td class="${C(r.net)}"><b>${SG(r.net)}</b></td><td>${r.st}</td>${noteCell(r.notes)}${ADMIN?`<td>${act(r.id)}</td>`:""}</tr>`);
 const grp=k=>{const m={};tr.forEach(r=>{(m[k(r.trade_date)]=m[k(r.trade_date)]||[]).push(r)});return Object.entries(m).map(([k,a])=>({k,n:a.length,w:a.filter(x=>x.st==="Profit").length,pt:sum(a,"pts"),ts:sum(a,"tsl"),net:sum(a,"net")})).reverse()};
 const sm=(el,lab,k,lf)=>tbl(el,[lab,"Trades","Win rate","Points","TSL pts","Net P&L","Return %"],grp(k),g=>`<tr><td>${lf(g.k)}</td><td>${g.n}</td><td>${Math.round(g.w/g.n*100)}%</td><td class="${C(g.pt)}">${P(g.pt)}</td><td>${P(g.ts)}</td><td class="${C(g.net)}"><b>${SG(g.net)}</b></td><td class="${C(g.net)}">${g.net>0?"+":""}${(g.net/CAP*100).toFixed(1)}%</td></tr>`);
 const wkOf=d=>{const t=new Date(d+"T00:00:00");t.setDate(t.getDate()-((t.getDay()+6)%7));return t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0")};
 sm("td","Date",d=>d,fd);sm("tw","Week starting",wkOf,fd);sm("tm","Month",d=>d.slice(0,7),k=>new Date(k+"-01").toLocaleDateString("en-IN",{month:"long",year:"numeric"}));
 $("notes").innerHTML=N.map(n=>`<div class="note"><b>${esc(n.title)} <span class="tag">${esc(n.tag)}</span>${ADMIN?` <button class="x" data-dn="${n.id}">✕</button>`:""}</b>${esc(n.body)}</div>`).join("")||'<span class="mu">No plans or ideas yet.</span>';
}
const act=id=>`<button class="ed" data-ed="${id}">Edit</button> <button class="x" data-del="${id}">✕</button>`;

/* ---------------- admin ---------------- */
function adminPanel(){return`<div class="c ep"><p class="k" style="text-transform:none">You are editing: <b>${esc(S.name)}</b> (use the buttons above to switch portfolio)</p><h3>Add or edit a trade</h3><div class="fg"><input type="date" id="f_d"><input id="f_s" placeholder="Strike, e.g. SENSEX 3RD DEC 84000 CE"><input type="number" id="f_q" placeholder="Qty"><input type="number" step="any" id="f_en" placeholder="Entry price"><input type="number" step="any" id="f_ex" placeholder="Exit price"><input type="number" id="f_l" placeholder="Lot size"><input type="number" step="any" id="f_t" placeholder="TSL hit points"><textarea id="f_n" rows="2" placeholder="Trade note (optional)"></textarea><label style="align-self:center"><input type="checkbox" id="f_a" style="width:auto"> Not active</label></div>
<p id="qh" class="k" style="text-transform:none;margin:0 0 4px"></p><p id="ba" style="margin:0 0 10px;font-weight:600"></p><div id="cp" style="margin:0 0 10px"><div class="k" style="text-transform:none">Also add this trade to (qty is recalculated for each section’s own capital, using the lot size above):</div><div style="display:flex;gap:14px;flex-wrap:wrap;margin:4px 0">${PF.filter(p=>p.id!==CUR).map(p=>`<label><input type="checkbox" class="cc" value="${p.id}" checked style="width:auto"> ${esc(p.name)}</label>`).join("")||'<span class="mu">No other sections yet.</span>'}</div><p id="cpv" class="k" style="text-transform:none;margin:0"></p></div>
<div id="rnb" hidden style="margin:0 0 10px"><label><input type="checkbox" id="rn" style="width:auto"> If I changed the strike name, apply the new name to every trade that has the old name (all capital sections)</label></div>
<button class="btn p" id="ts">Save trade</button> <button class="btn" id="tc" hidden>Cancel edit</button>
<h3>Upload Excel / CSV</h3><p class="k" style="text-transform:none">Same layout as your sheet: Date, Strike, Qty, Entry Price, Exit Price, TSL Hit Points. Other columns are ignored and recalculated. Optional column: <b>Lot Size</b>. When recalculating, each trade’s lot size comes from its own Lot Size cell; if that is empty, from another row of the same instrument in the file; then from your lot size list; then from the box below.</p>
<div class="fg"><input type="file" id="cf" accept=".xlsx,.xls,.csv"><select id="cm"><option value="a">Add only new trades</option><option value="r">Replace all trades</option></select><select id="cq"><option value="f">Use the qty from the file</option><option value="c">Recalculate qty for this section (${+(S.trade_pct??30)}% of its capital)</option></select><input type="number" id="cl" placeholder="Lot size for recalculation"></div>
<h3>Lot sizes by instrument</h3><p class="k" style="text-transform:none">Type the instrument at the start of the strike (for example SENSEX) and the lot size fills in by itself. Change a number to edit it. Exchanges revise lot sizes from time to time, so keep this list up to date. For a stock option not on the list, type the lot size yourself, or add it here once.</p>
<div id="lotl"></div><div class="fg"><input id="ln" placeholder="Instrument, e.g. BOSCHLTD"><input type="number" id="ll" placeholder="Lot size"></div><button class="btn" id="la">Add / update</button>
<h3>Change the lot size of an instrument (recalculates its qty)</h3><p class="k" style="text-transform:none">Pick an instrument, type its lot size, and the qty of all its trades is recalculated: capital × trade size % ÷ entry price, rounded down to full lots. This changes those trades’ profit and loss, so download a backup first.</p>
<div class="fg"><select id="bi"></select><input type="number" id="bl" placeholder="New lot size"><select id="bs"><option value="s">This capital section only</option><option value="a">All capital sections</option></select></div>
<label><input type="checkbox" id="bk" checked style="width:auto"> Also save this lot size in my lot size list</label><br><button class="btn" id="bb" style="margin-top:8px">Recalculate qty for this instrument</button>
<h3>Download Excel</h3><p class="k" style="text-transform:none">Saves your trades as an Excel file, in the same layout as the upload. Use the full backup now and then to keep a safe copy.</p><button class="btn" id="dx1">Download this portfolio</button> <button class="btn" id="dx2">Download full backup (all portfolios)</button>
<h3>This portfolio: name, capital and charges</h3><div class="fg"><input id="s_n" placeholder="Page name"><input type="number" id="s_c" placeholder="Starting capital ₹"><input type="number" step="any" id="s_t" placeholder="Trade size, % of capital"><input type="number" id="s_l" placeholder="Default lot size (1 = no rounding)"><input type="number" step="any" id="s_b" placeholder="Brokerage per order ₹"><input type="number" step="any" id="s_p" placeholder="Other charges % of sell value"></div><button class="btn" id="ss">Save settings</button>
<h3>Delete this capital section</h3><p class="k" style="text-transform:none">Removes this page and all its trades. To add a new capital section, use the + button at the top.</p><button class="btn" id="pd">Delete this capital section</button>
<h3>Add plan / idea</h3><div class="fg"><input id="n_t" placeholder="Title"><select id="n_g"><option>Plan</option><option>Idea</option><option>Review</option></select></div><textarea id="n_b" rows="3" style="width:100%" placeholder="Details"></textarea><br><button class="btn" id="an" style="margin-top:8px">Add note</button>
<p id="st" class="k" style="text-transform:none;margin-top:12px"></p></div>`}
async function touch(){await sb.from("portfolios").update({updated_at:new Date().toISOString()}).eq("id",CUR)}
async function done(m){await touch();await load();msg(m)}
const bad=e=>{msg("Error: "+(e.message||e));return true};
function wireAdmin(){
 $("so").onclick=async()=>{await sb.auth.signOut();location.reload()};
 $("s_n").value=S.name;$("s_c").value=S.capital;$("cl").value=S.lot_size||1;$("s_t").value=S.trade_pct??30;$("s_l").value=S.lot_size??1;$("s_b").value=S.brokerage;$("s_p").value=+(S.other_pct*100).toFixed(4);
 const clr=()=>{["f_d","f_s","f_q","f_en","f_ex","f_t","f_n"].forEach(k=>$(k).value="");$("f_a").checked=false;EDIT=null;$("tc").hidden=true;$("ts").textContent="Save trade";delete $("f_q").dataset.m;$("qh").textContent="";$("ba").textContent="";delete $("f_l").dataset.m;delete $("f_l").dataset.src;$("rnb").hidden=true;$("rn").checked=false;$("f_l").value=S.lot_size||1;$("cp").hidden=false;cpv()};
 $("tc").onclick=clr;
 $("f_l").value=S.lot_size||1;
 const cpv=()=>{const el=$("cpv");if(!el)return;const en=+$("f_en").value,lot=+$("f_l").value||1,off=$("f_a").checked,picks=[...document.querySelectorAll(".cc:checked")].map(c=>PF.find(p=>p.id===+c.value)).filter(Boolean);
  if(!picks.length||(!off&&!(en>0))){el.textContent="";return}
  el.textContent="Copies: "+picks.map(p=>{if(off)return p.name+": not active";const q=Math.floor(p.capital*(+(p.trade_pct??30))/100/en/lot)*lot;return q>0?p.name+": "+q+" qty ("+R(q*en)+")":p.name+": too small for one lot, will be skipped"}).join("  ·  ")};
 document.querySelectorAll(".cc").forEach(c=>c.onchange=cpv);$("f_a").onchange=cpv;
 const ba=()=>{cpv();const q=+$("f_q").value,en=+$("f_en").value;$("ba").textContent=q&&en?"Buying amount: "+R(q*en)+" ("+(q*en/S.capital*100).toFixed(1)+"% of capital)":""};
 const auto=()=>{const en=+$("f_en").value,pc=+(S.trade_pct??30),lot=+$("f_l").value||1;
  if(!en||en<=0){$("qh").textContent="";ba();return}
  const amt=S.capital*pc/100,raw=amt/en,q=Math.floor(raw/lot)*lot;
  $("qh").textContent=q>0?`Auto qty: ${pc}% of ${R(S.capital)} = ${R(amt)} ÷ ${en} = ${Math.floor(raw)}, rounded down to ${q}${lot>1?" ("+q/lot+" lots of "+lot+")":""}. You can type your own qty.`:"Entry price is too high for even one lot at this trade size.";
  if(q>0&&$("f_l").dataset.src)$("qh").textContent+=" Lot size "+lot+" is from your list ("+$("f_l").dataset.src+").";if(q>0&&!$("f_q").dataset.m)$("f_q").value=q;ba()};
 $("f_en").oninput=auto;$("f_l").oninput=()=>{$("f_l").dataset.m="1";$("f_l").dataset.src="";delete $("f_q").dataset.m;auto()};
 $("f_s").oninput=()=>{const m=lotFor($("f_s").value);$("f_l").dataset.src=m?m.name:"";if(!$("f_l").dataset.m)$("f_l").value=m?m.lot:(S.lot_size||1);auto()};$("f_q").oninput=()=>{$("f_q").dataset.m=$("f_q").value?"1":"";ba()};
 let BUSY=false;$("ts").onclick=async()=>{if(BUSY)return;BUSY=true;try{await saveTrade()}finally{BUSY=false}};
 const saveTrade=async()=>{const g=k=>$(k).value.trim(),off=$("f_a").checked;
  if(!g("f_d")||!g("f_s")){msg("Enter the date and strike.");return}
  if(!off&&(g("f_q")===""||g("f_en")===""||g("f_ex")==="")){msg("Enter qty, entry and exit, or tick Not active.");return}
  const o={portfolio_id:CUR,trade_date:g("f_d"),strike:g("f_s"),active:!off,qty:off?null:+g("f_q"),entry_price:off?null:+g("f_en"),exit_price:off?null:+g("f_ex"),tsl_points:+g("f_t")||0,notes:g("f_n")};
  const rows=[o],info=[];
  if(!EDIT){const lot=+$("f_l").value||1,en=+g("f_en");
   [...document.querySelectorAll(".cc:checked")].forEach(c=>{const p=PF.find(x=>x.id===+c.value);if(!p)return;
    if(off){rows.push({...o,portfolio_id:p.id});info.push(p.name);return}
    const q=Math.floor(p.capital*(+(p.trade_pct??30))/100/en/lot)*lot;
    if(q>0){rows.push({...o,portfolio_id:p.id,qty:q});info.push(p.name+" ("+q+" qty)")}else info.push(p.name+" skipped, too small for one lot")})}
  let rn=null;
  if(EDIT&&$("rn").checked&&window.__old&&o.strike!==window.__old){const c=await sb.from("trades").select("id").eq("strike",window.__old),n=c.data?c.data.length:0;
   if(!confirm("Rename \""+window.__old+"\" to \""+o.strike+"\" in "+n+" trades (all capital sections)?"))return;rn=window.__old}
  msg("Saving…");const wasEdit=EDIT,y=window.__y;
  const r=wasEdit?await sb.from("trades").update(o).eq("id",wasEdit).select():await sb.from("trades").insert(rows).select();
  if(r.error&&bad(r.error))return;
  let renamed=0;
  if(rn){const u=await sb.from("trades").update({strike:o.strike}).eq("strike",rn).select("id");if(u.error&&bad(u.error))return;renamed=(u.data||[]).length;T=T.map(t=>t.strike===rn?{...t,strike:o.strike}:t)}
  const got=r.data||[];T=wasEdit?T.map(t=>t.id===wasEdit?(got.find(x=>x.id===wasEdit)||t):t):T.concat(got.filter(x=>x.portfolio_id===CUR));
  S.updated_at=new Date().toISOString();touch().catch(()=>{});clr();render();window.__y=null;
  msg("Saved."+(info.length?" Also copied to: "+info.join(", ")+".":" Live now.")+(rn?" New name applied to "+(renamed+1)+" trades.":""));
  if(wasEdit&&y!=null)scrollTo({top:y,behavior:"smooth"})};
 $("an").onclick=async()=>{if(!$("n_t").value.trim())return;const r=await sb.from("notes").insert({title:$("n_t").value.trim(),tag:$("n_g").value,body:$("n_b").value.trim()});if(r.error&&bad(r.error))return;await done("Note added.")};
 $("ss").onclick=async()=>{const r=await sb.from("portfolios").update({name:$("s_n").value.trim()||S.name,capital:+$("s_c").value,trade_pct:+$("s_t").value||30,lot_size:+$("s_l").value||1,brokerage:+$("s_b").value,other_pct:+$("s_p").value/100}).eq("id",CUR);if(r.error&&bad(r.error))return;await done("Settings saved.")};
 $("pd").onclick=async()=>{if(PF.length<2){msg("You need at least one portfolio.");return}if(!confirm("Delete the portfolio "+S.name+" and ALL its trades?"))return;const r=await sb.from("portfolios").delete().eq("id",CUR);if(r.error&&bad(r.error))return;CUR=null;location.hash="";await done("Portfolio deleted.")};
 $("dx1").onclick=()=>{if(!window.XLSX){msg("The Excel tool did not load. Refresh the page and try again.");return}
  const wb=XLSX.utils.book_new();addSheet(wb,S.name,T,S);XLSX.writeFile(wb,"Index-Premium-"+fnm(S.name)+"-"+today()+".xlsx",{cellDates:true});msg("Excel file downloaded.")};
 $("dx2").onclick=async()=>{if(!window.XLSX){msg("The Excel tool did not load. Refresh the page and try again.");return}msg("Preparing backup…");
  const a=await sb.from("trades").select("*").order("trade_date").order("id").range(0,4999);if(a.error&&bad(a.error))return;
  const wb=XLSX.utils.book_new();PF.forEach(p=>addSheet(wb,p.name,a.data.filter(t=>t.portfolio_id===p.id),p));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(PF.map(p=>({Portfolio:p.name,Capital:+p.capital,"Brokerage per order":+p.brokerage,"Other charges %":+(p.other_pct*100).toFixed(4),"Trade size % of capital":+(p.trade_pct??30),"Default lot size":+(p.lot_size??1)}))),"Settings");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(N.map(n=>({Title:n.title,Type:n.tag,Details:n.body}))),"Plans and ideas");
  XLSX.writeFile(wb,"Index-Premium-FULL-BACKUP-"+today()+".xlsx",{cellDates:true});msg("Full backup downloaded.")};
 const drawLots=()=>{$("lotl").innerHTML=LOT.length?LOT.map(l=>`<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><b style="min-width:150px">${esc(l.name)}</b><input type="number" class="lv" data-id="${l.id}" value="${+l.lot}" style="width:110px"><button class="x" data-ld="${l.id}">✕</button></div>`).join(""):`<span class="mu">${LOTERR?"The lot size list is not set up yet. Run the lot size SQL in Supabase first.":"No instruments yet."}</span>`;
  document.querySelectorAll(".lv").forEach(i=>i.onchange=async()=>{const l=+i.value;if(!(l>0)){msg("Lot size must be a number above 0.");return}const r=await sb.from("lot_sizes").update({lot:l}).eq("id",i.dataset.id);if(r.error&&bad(r.error))return;await done("Lot size updated.")})};
 drawLots();
 $("bi").onchange=()=>{const m=LOT.find(l=>normU(l.name)===$("bi").value);if(m)$("bl").value=m.lot};
 $("bb").onclick=async()=>{const key=$("bi").value,lot=+$("bl").value,all=$("bs").value==="a";
  if(!key){msg("Choose an instrument first.");return}if(!(lot>0)){msg("Type the new lot size.");return}
  msg("Checking trades…");let q=sb.from("trades").select("*").eq("active",true).range(0,4999);if(!all)q=q.eq("portfolio_id",CUR);
  const g=await q;if(g.error&&bad(g.error))return;
  const pf=Object.fromEntries(PF.map(p=>[p.id,p])),hit=g.data.filter(t=>instKey(t.strike)===key&&pf[t.portfolio_id]);
  if(!hit.length){msg("No trades found for "+key+".");return}
  let skip=0;const upd=[];
  hit.forEach(t=>{const p=pf[t.portfolio_id],nq=Math.floor(p.capital*(+(p.trade_pct??30))/100/+t.entry_price/lot)*lot;if(!(nq>0)){skip++;return}if(nq!==+t.qty)upd.push({old:+t.qty,row:{...t,qty:nq}})});
  if(!upd.length){msg("Nothing to change: the "+key+" trades already match lot size "+lot+(skip?" ("+skip+" too small for one lot)":"")+".");return}
  const ex=upd[0];
  if(!confirm("Change the lot size of "+key+" to "+lot+"?\n"+upd.length+" trades will get a new qty ("+(all?"all capital sections":S.name)+"). This changes their profit and loss and cannot be undone.\nExample: "+ex.row.strike+": qty "+ex.old+" → "+ex.row.qty+(skip?"\n"+skip+" trades are too small for one lot and stay as they are.":"")))return;
  msg("Updating "+upd.length+" trades…");
  for(let i=0;i<upd.length;i+=200){const r=await sb.from("trades").upsert(upd.slice(i,i+200).map(u=>u.row),{onConflict:"id"});if(r.error&&bad(r.error))return}
  const m=new Map(upd.map(u=>[u.row.id,u.row.qty]));T=T.map(t=>m.has(t.id)?{...t,qty:m.get(t.id)}:t);
  let note="";if($("bk").checked){const e2=LOT.find(l=>normU(l.name)===key),r2=await sb.from("lot_sizes").upsert({name:e2?e2.name:key,lot},{onConflict:"name"});
   if(r2.error)note=" (could not save it to the lot size list)";else{if(e2)e2.lot=lot;else LOT.push({id:Date.now(),name:key,lot});LOT.sort((x,y)=>x.name<y.name?-1:1);drawLots()}}
  S.updated_at=new Date().toISOString();touch().catch(()=>{});render();
  msg("Lot size "+lot+" applied to "+key+": "+upd.length+" trades updated"+(skip?"; "+skip+" skipped (too small for one lot)":"")+"."+note)};
 $("la").onclick=async()=>{const n=$("ln").value.trim().toUpperCase(),l=+$("ll").value;if(!n||!(l>0)){msg("Enter an instrument name and a lot size.");return}const r=await sb.from("lot_sizes").upsert({name:n,lot:l},{onConflict:"name"});if(r.error&&bad(r.error))return;await done("Lot size saved: "+n+" = "+l+".")};
 $("cf").onchange=upload;
 if(!window.__wired){window.__wired=true;APP.addEventListener("click",async e=>{const t=e.target;
  if(t.dataset.del){if(!confirm("Delete this trade?"))return;const r=await sb.from("trades").delete().eq("id",t.dataset.del);if(r.error&&bad(r.error))return;T=T.filter(x=>String(x.id)!==t.dataset.del);if(EDIT&&String(EDIT)===t.dataset.del)$("tc").click();S.updated_at=new Date().toISOString();touch().catch(()=>{});render();msg("Deleted.")}
  if(t.dataset.dn){if(!confirm("Delete this note?"))return;const r=await sb.from("notes").delete().eq("id",t.dataset.dn);if(r.error&&bad(r.error))return;await done("Deleted.")}
  if(t.dataset.ld){if(!confirm("Remove this instrument from the lot size list?"))return;const r=await sb.from("lot_sizes").delete().eq("id",t.dataset.ld);if(r.error&&bad(r.error))return;await done("Removed from the list.")}
  if(t.dataset.ed){const x=T.find(r=>String(r.id)===t.dataset.ed);EDIT=x.id;$("f_d").value=x.trade_date;$("f_s").value=x.strike;$("f_q").value=x.qty??"";$("f_en").value=x.entry_price??"";$("f_ex").value=x.exit_price??"";$("f_t").value=x.tsl_points??"";$("f_n").value=x.notes||"";$("f_a").checked=!x.active;$("tc").hidden=false;$("ts").textContent="Update trade";$("cp").hidden=true;$("rnb").hidden=false;window.__old=x.strike;window.__y=scrollY;$("f_q").dataset.m="1";ba();scrollTo({top:0,behavior:"smooth"})}})}
}
const iso=d=>{const x=new Date(d.getTime()+43200000);return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0")};
async function upload(e){
 const f=e.target.files[0];if(!f)return;msg("Reading file…");
 try{const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true}),a=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:null});
  const nm=c=>String(c==null?"":c).trim().toLowerCase(),hi=a.findIndex(r=>r&&r.some(c=>nm(c)==="date")&&r.some(c=>nm(c)==="strike"));
  if(hi<0){msg("Could not find the Date and Strike headings in the file.");return}
  const h=a[hi].map(nm),ix=n=>h.indexOf(n),num=v=>v===null||v===""||isNaN(+v)?null:+v,out=[],recalc=$("cq").value==="c",dl=+$("cl").value||1;let small=0,badDate=0;
  const raw=[];
  a.slice(hi+1).forEach(r=>{let d=r[ix("date")];if(!d||!r[ix("strike")])return;if(d instanceof Date)d=iso(d);else{d=String(d).trim();const m=d.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if(m){if(+m[2]>12||+m[2]<1||+m[1]>31||+m[1]<1){badDate++;return}d=m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}
    else{d=d.slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){const p=new Date(d);if(isNaN(p)){badDate++;return}d=iso(p)}}}
   if(!okDate(d)){badDate++;return}
   raw.push({d,st:String(r[ix("strike")]).replace(/\s+/g," ").trim(),en:num(r[ix("entry price")]),ex:num(r[ix("exit price")]),q:num(r[ix("qty")]),lc:num(r[ix("lot size")]),tsl:num(r[ix("tsl hit points")])||0,nt:String(r[ix("notes")]||"").trim()})});
  const fileLot={};raw.forEach(x=>{if(x.lc>0)fileLot[instKey(x.st)]=x.lc});
  raw.forEach(x=>{let q=x.q;const ok=x.en!==null&&x.ex!==null&&(recalc||q!==null);
   if(ok&&recalc){const lot=(x.lc>0?x.lc:0)||fileLot[instKey(x.st)]||(lotFor(x.st)||{}).lot||dl,qq=Math.floor(S.capital*(+(S.trade_pct??30))/100/x.en/lot)*lot;if(!(qq>0)){small++;return}q=qq}
   out.push({portfolio_id:CUR,trade_date:x.d,strike:x.st,active:ok,qty:ok?q:null,entry_price:ok?x.en:null,exit_price:ok?x.ex:null,tsl_points:ok?x.tsl:0,notes:x.nt})});
  if(recalc){const s=out.find(o=>o.active);if(!confirm("Recalculate the qty of "+out.length+" rows using "+(+(S.trade_pct??30))+"% of "+S.name+" capital ("+R(S.capital)+")?"+(s?"\nExample: "+s.strike+" → "+s.qty+" qty ("+R(s.qty*s.entry_price)+")":"")+(small?"\n"+small+" rows are too small for one lot and will be skipped.":""))){e.target.value="";msg("");return}}
  const key=o=>[o.trade_date,o.strike,recalc?"":o.qty,o.entry_price,o.exit_price,o.active].join("|");let rows=out;
  if($("cm").value==="r"){if(!confirm("Replace ALL trades in "+S.name+" with the "+out.length+" rows in this file?")){e.target.value="";msg("");return}const d=await sb.from("trades").delete().eq("portfolio_id",CUR);if(d.error&&bad(d.error))return}
  else{const have={};T.forEach(t=>{const k=key({trade_date:t.trade_date,strike:t.strike,qty:t.qty==null?null:+t.qty,entry_price:t.entry_price==null?null:+t.entry_price,exit_price:t.exit_price==null?null:+t.exit_price,active:t.active});have[k]=(have[k]||0)+1});rows=out.filter(o=>{const k=key(o);if(have[k]>0){have[k]--;return false}return true})}
  for(let i=0;i<rows.length;i+=300){const r=await sb.from("trades").insert(rows.slice(i,i+300));if(r.error&&bad(r.error))return}
  e.target.value="";await done(rows.length+" trades added from the file"+(recalc?", qty recalculated for "+S.name:"")+(small?"; "+small+" skipped (too small for one lot)":"")+(badDate?"; "+badDate+" rows skipped because the date could not be read":"")+(out.length>rows.length?"; "+(out.length-rows.length)+" already saved were skipped":"")+".")}catch(err){bad(err)}
}
const XCOLS=["Date","Strike","Qty","Entry Price","Exit Price","TSL Hit Points","Buy Value","Sell Value","Points","Gross P&L","Charges","Net P&L","Status","Cumulative Net P&L","Equity","Notes"];
const dd=s=>new Date(s+"T12:00:00"),today=()=>new Date().toISOString().slice(0,10),fnm=s=>String(s).replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"")||"portfolio";
function tradeRows(list,p){
 const keep=S;S=p;let cum=0;
 try{return list.slice().sort((a,b)=>a.trade_date<b.trade_date?-1:a.trade_date>b.trade_date?1:a.id-b.id).map(t=>{const c=calc(t);
  if(c.off)return{Date:dd(t.trade_date),Strike:t.strike,"TSL Hit Points":"NOT ACTIVE",Status:"Not active",Notes:t.notes||""};
  cum+=c.net;return{Date:dd(t.trade_date),Strike:t.strike,Qty:c.q,"Entry Price":c.en,"Exit Price":c.ex,"TSL Hit Points":c.tsl,"Buy Value":c.buy,"Sell Value":c.sell,Points:c.pts,"Gross P&L":c.gross,Charges:+c.ch.toFixed(2),"Net P&L":+c.net.toFixed(2),Status:c.st,"Cumulative Net P&L":+cum.toFixed(2),Equity:+((+p.capital)+cum).toFixed(2),Notes:t.notes||""}})}
 finally{S=keep}
}
function addSheet(wb,name,list,p){
 const base=String(name).replace(/[:\\\/?*\[\]]/g,"").slice(0,28)||"Sheet";let k=base,i=2;while(wb.SheetNames.includes(k))k=base+" "+i++;
 const ws=XLSX.utils.json_to_sheet(tradeRows(list,p),{header:XCOLS,cellDates:true,dateNF:"yyyy-mm-dd"});ws["!cols"]=XCOLS.map((c,j)=>({wch:j===1?30:j===15?24:14}));XLSX.utils.book_append_sheet(wb,ws,k);
}
async function addPortfolio(){
 const n=(prompt("Name for the new capital section, e.g. ₹50 Lakh")||"").trim();if(!n)return;
 const c=+String(prompt("Capital for "+n+" in ₹, e.g. 5000000")||"").replace(/[^0-9.]/g,"");if(!c){alert("Please enter the capital as a number.");return}
 const r=await sb.from("portfolios").insert({name:n,capital:c,sort:PF.length+1}).select().single();
 if(r.error){alert("Error: "+r.error.message);return}CUR=r.data.id;location.hash=CUR;await load();
}
function loginView(){
 APP.innerHTML=`<div class="c login"><h1 style="font-size:20px">Index Premium · Admin</h1><p class="sub">Sign in to edit your results</p><input type="email" id="le" placeholder="Email" autocomplete="username"><input type="password" id="lp" placeholder="Password" autocomplete="current-password"><button class="btn p" id="lb">Sign in</button><p id="lm" class="dn"></p></div>`;
 const go=async()=>{const{error}=await sb.auth.signInWithPassword({email:$("le").value.trim(),password:$("lp").value});if(error){$("lm").textContent="Wrong email or password.";return}AUTH=true;load()};
 $("lb").onclick=go;$("lp").onkeydown=e=>{if(e.key==="Enter")go()};
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-rm]");if(!b)return;const c=b.parentNode,s=c.querySelector(".s"),f=c.querySelector(".f"),open=f.hidden;f.hidden=!open;s.hidden=open;b.textContent=open?"Show less":"Read more"});
(async()=>{if(ADMIN){const{data}=await sb.auth.getSession();AUTH=!!data.session;if(!AUTH){loginView();return}}load()})();
})();
