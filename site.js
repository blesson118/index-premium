/* Shared header, footer and contact button for all public pages.
   Fill in CONTACT below. Anything left empty is simply not shown. */
(()=>{
const CONTACT={
 whatsapp:"",   // country code + number, digits only, e.g. "919876543210"
 email:"",      // e.g. "hello@yourdomain.com"
 reg:""         // registration / licence details, if you have any, e.g. "SEBI Reg. No. INH000000000"
};
const PAGES=[["index","Home"],["services","Our Services"],["track-record","Track Record"],["terms","Terms &amp; Conditions"],["about","About Us"]];
const cur=(location.pathname.split("/").pop()||"").toLowerCase().replace(/\.html$/,"")||"index";
const links=PAGES.map(([p,l])=>`<a href="${p}.html"${p===cur?' class="on" aria-current="page"':""}>${l}</a>`).join("");

document.body.insertAdjacentHTML("afterbegin",
`<header class="sh"><div class="shi">
<a class="brand" href="index.html"><span class="logo">IP</span><span>Index Premium <b>Desk</b></span></a>
<button class="mb" id="mb" aria-label="Menu" aria-expanded="false">&#9776;</button>
<div class="sl" id="sl">${links}</div></div></header>`);

const wa=CONTACT.whatsapp?`<a class="bt gold" href="https://wa.me/${CONTACT.whatsapp.replace(/\D/g,"")}" target="_blank" rel="noopener">Contact on WhatsApp</a>`:"";
const em=CONTACT.email?`<a class="bt line" href="mailto:${CONTACT.email}">${CONTACT.email}</a>`:"";
document.querySelectorAll("[data-contact]").forEach(e=>{e.innerHTML=wa+" "+em});

document.body.insertAdjacentHTML("beforeend",
`<footer class="sf"><div class="sfi">
<div class="rk"><b>Risk disclaimer:</b> Trading in index options involves substantial risk, and losses, including consecutive losses, are possible. Profits are not guaranteed, and past performance does not indicate future results. Nothing on this website is a promise or assurance of returns.</div>
<div class="sfl">${links}</div>
${CONTACT.reg?`<p class="cp">${CONTACT.reg}</p>`:""}
<p class="cp">&copy; ${new Date().getFullYear()} Index Premium Desk. All rights reserved.</p></div></footer>`);

const mb=document.getElementById("mb"),sl=document.getElementById("sl");
mb.onclick=()=>{const o=sl.classList.toggle("open");mb.setAttribute("aria-expanded",o)};
})();
