"use strict";

const ETICHETTA_STATO = { in_attesa: "In attesa di approvazione", approvato: "Online", rifiutato: "Non approvato", nascosto: "Nascosto" };
let annunci = [];
let inModifica = null; // annuncio che si sta modificando, oppure null se nuovo
let foto = []; // nomi dei file caricati: { nome, url }

const form = $("#form-annuncio");

async function avvia() {
  let r;
  try { r = await api("/api/io"); } catch (e) { avviso(e.message, true); return; }
  if (!r.utente) { location.replace(P + "accedi.html"); return; }
  $("#benvenuto").textContent = `Ciao ${r.utente.nome}. Qui gestisci i tuoi annunci.`;
  carica();
}

async function carica() {
  try { annunci = await api("/api/miei-annunci"); }
  catch (e) {
    if (e.status === 401) { location.replace(P + "accedi.html"); return; }
    $("#elenco").innerHTML = `<p class="errore">${esc(e.message)}</p>`;
    return;
  }
  disegna();
}

function disegna() {
  const box = $("#elenco");
  if (!annunci.length) {
    box.innerHTML = '<div class="vuoto"><strong>Nessun annuncio</strong>Pubblica il tuo primo spazio con il pulsante in alto.</div>';
    return;
  }
  box.innerHTML = annunci.map((a) => `
    <article class="annuncio" data-id="${esc(a.id)}">
      ${fotoHtml(a.foto[0], ETICHETTA_TIPO[a.tipo], "")}
      <div class="corpo">
        <span class="stato ${esc(a.stato)}">${esc(ETICHETTA_STATO[a.stato] || a.stato)}</span>
        <h3>${esc(a.titolo)}</h3>
        <div class="dati"><span>${esc(ETICHETTA_TIPO[a.tipo])}</span><span>${esc(a.indirizzo)}</span>${a.mq ? `<span>${formatoMq(a.mq)}</span>` : ""}</div>
        ${a.nota ? `<p class="nota">Nota di Plutone: ${esc(a.nota)}</p>` : ""}
        <div class="btn-row">
          ${a.stato === "approvato" ? `<a class="btn btn-line btn-sm" href="${P}spazio.html?id=${esc(a.id)}">Vedi online</a>` : ""}
          <button class="btn btn-line btn-sm" type="button" data-azione="modifica">Modifica</button>
          <button class="btn btn-danger btn-sm" type="button" data-azione="elimina">Elimina</button>
        </div>
      </div>
    </article>`).join("");
  gestisciFoto(box);
}

$("#elenco").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-azione]");
  if (!b) return;
  const a = annunci.find((x) => x.id === b.closest(".annuncio").dataset.id);
  if (!a) return;
  if (b.dataset.azione === "modifica") apriEditor(a);
  if (b.dataset.azione === "elimina") {
    if (!confirm(`Eliminare "${a.titolo}"? L'operazione non si può annullare.`)) return;
    try { await api("/api/miei-annunci/" + a.id, { method: "DELETE" }); avviso("Annuncio eliminato"); carica(); }
    catch (err) { avviso(err.message, true); }
  }
});

// ---------- modulo annuncio
function disegnaFoto() {
  const box = $("#foto-lista");
  box.innerHTML = foto.map((f, i) => `<div class="f"><img src="${esc(f.url)}" alt=""><button type="button" data-i="${i}" aria-label="Togli la foto">×</button></div>`).join("");
  $("#f-foto").disabled = foto.length >= 5;
}
$("#foto-lista").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-i]");
  if (!b) return;
  foto.splice(Number(b.dataset.i), 1);
  disegnaFoto();
});
$("#f-foto").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const dati = new FormData();
  dati.append("foto", file);
  try {
    const r = await api("/api/foto", { method: "POST", body: dati });
    foto.push({ nome: r.nome, url: r.url });
    disegnaFoto();
  } catch (err) { avviso(err.message, true); }
});

function apriEditor(a) {
  inModifica = a || null;
  form.reset();
  $("#errore-annuncio").textContent = "";
  $("#titolo-form").textContent = a ? "Modifica lo spazio" : "Nuovo spazio";
  foto = [];
  if (a) {
    form.elements.tipo.value = a.tipo;
    form.elements.titolo.value = a.titolo;
    form.elements.indirizzo.value = a.indirizzo;
    form.elements.mq.value = a.mq ? String(a.mq).replace(".", ",") : "";
    form.elements.canone.value = a.canone;
    form.elements.descrizione.value = a.descrizione;
    foto = a.fotoNomi.map((nome, i) => ({ nome, url: a.foto[i] }));
  }
  disegnaFoto();
  $("#editor").hidden = false;
  $("#elenco-wrap").hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
  form.elements.titolo.focus({ preventScroll: true });
}
function chiudiEditor() {
  $("#editor").hidden = true;
  $("#elenco-wrap").hidden = false;
  inModifica = null;
}
$("#nuovo").addEventListener("click", () => apriEditor(null));
$("#annulla").addEventListener("click", chiudiEditor);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errore = $("#errore-annuncio");
  const bottone = $("button[type=submit]", form);
  errore.textContent = "";
  bottone.disabled = true;
  const corpo = {
    tipo: form.elements.tipo.value,
    titolo: form.elements.titolo.value,
    indirizzo: form.elements.indirizzo.value,
    mq: form.elements.mq.value,
    canone: form.elements.canone.value,
    descrizione: form.elements.descrizione.value,
    foto: foto.map((f) => f.nome),
  };
  try {
    await api(inModifica ? "/api/miei-annunci/" + inModifica.id : "/api/miei-annunci", { method: inModifica ? "PUT" : "POST", body: corpo });
    avviso("Annuncio inviato. Lo controlliamo e lo pubblichiamo.");
    chiudiEditor();
    carica();
  } catch (err) {
    errore.textContent = err.message;
  }
  bottone.disabled = false;
});

// ---------- password e uscita
$("#form-password").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  $("#errore-password").textContent = "";
  try {
    await api("/api/password", { method: "POST", body: { attuale: f.elements.attuale.value, nuova: f.elements.nuova.value } });
    f.reset();
    avviso("Password aggiornata");
  } catch (err) { $("#errore-password").textContent = err.message; }
});
$("#esci").addEventListener("click", async () => {
  try { await api("/api/esci", { method: "POST" }); } catch { /* esco comunque */ }
  location.href = P + "index.html";
});

avvia();
