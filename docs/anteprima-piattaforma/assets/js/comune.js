// Funzioni condivise da tutte le pagine della piattaforma (ANTEPRIMA)
"use strict";

// cartella dell'anteprima: serve per i collegamenti tra le pagine
const P = "/anteprima-piattaforma/";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// rende sicuro un testo prima di metterlo in una pagina
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// chiamata al server: restituisce i dati oppure lancia un errore con il messaggio da mostrare
async function api(url, opzioni = {}) {
  const init = { method: opzioni.method || "GET", headers: {}, credentials: "same-origin" };
  if (init.method !== "GET") init.headers["X-Plutone"] = "1";
  if (opzioni.body instanceof FormData) {
    init.body = opzioni.body;
  } else if (opzioni.body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opzioni.body);
  }
  let res;
  try { res = await fetch(url, init); }
  catch { throw new Error("Connessione non riuscita. Controlla la rete e riprova."); }
  let dati = null;
  try { dati = await res.json(); } catch { /* risposta vuota */ }
  if (!res.ok) {
    const e = new Error((dati && dati.error) || "Qualcosa è andato storto. Riprova.");
    e.status = res.status;
    throw e;
  }
  return dati;
}

let timerAvviso;
function avviso(testo, errore) {
  let t = $("#avviso");
  if (!t) {
    t = document.createElement("div");
    t.id = "avviso";
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.className = "toast" + (errore ? " err" : "");
  t.textContent = testo;
  t.hidden = false;
  clearTimeout(timerAvviso);
  timerAvviso = setTimeout(() => { t.hidden = true; }, 4500);
}

const ETICHETTA_TIPO = { locale: "Locale intero", vetrina: "Vetrina" };
const SVG_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';

// foto con segnaposto: se l'immagine manca o non si carica resta lo sfondo blu
function fotoHtml(url, etichetta, alt) {
  const img = url ? `<img src="${esc(url)}" alt="${esc(alt || "")}" loading="lazy">` : "";
  return `<div class="ph" data-label="${esc(etichetta)}">${img}</div>`;
}
function gestisciFoto(radice) {
  $$(".ph img", radice || document).forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
}

function formatoMq(mq) { return mq ? `${esc(String(mq).replace(".", ","))} m²` : ""; }
function formatoData(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

// e-mail di Plutone, letta dal server: serve per i link "Scrivici"
let configPromessa;
function configurazione() {
  if (!configPromessa) configPromessa = api("/api/config").catch(() => ({ email: "" }));
  return configPromessa;
}
configurazione().then((c) => {
  $$("a[data-mail]").forEach((a) => {
    if (!c.email) return;
    a.href = "mailto:" + c.email;
    a.textContent = c.email;
  });
});
