// Area del proprietario: elenco, pubblicazione e modifica degli annunci
"use strict";

const MAX_FOTO = 5;
const NOMI_STATO = {
  in_attesa: "In attesa di approvazione",
  approvato: "Online",
  rifiutato: "Non approvato",
  nascosto: "Nascosto",
};

const vistaElenco = $("#vista-elenco");
const vistaForm = $("#vista-form");
const formAnnuncio = $("#form-annuncio");
let annunci = [];
let inModifica = null; // id dell'annuncio che sto modificando, oppure null per uno nuovo
let foto = [];         // [{ nome, url }]

// ---------- elenco
function schedaMia(a) {
  const dati = [formatoMq(a.mq), a.canone ? esc(a.canone) : ""].filter(Boolean).map((d) => `<span>${d}</span>`).join("");
  const nota = a.nota ? `<p class="nota"><strong>Nota di Plutone:</strong> ${esc(a.nota)}</p>` : "";
  const vedi = a.stato === "approvato"
    ? `<a class="btn btn-line btn-sm" href="/spazio.html?id=${encodeURIComponent(a.id)}">Vedi online</a>` : "";
  return `<article class="annuncio">
    ${fotoHtml(a.foto[0], ETICHETTA_TIPO[a.tipo], a.titolo)}
    <div class="corpo">
      <span class="stato ${esc(a.stato)}">${esc(NOMI_STATO[a.stato] || a.stato)}</span>
      <h3>${esc(a.titolo)}</h3>
      <div class="where">${SVG_PIN}${esc(a.indirizzo)} · ${esc(ETICHETTA_TIPO[a.tipo])}</div>
      ${dati ? `<div class="dati">${dati}</div>` : ""}
      ${nota}
      <div class="btn-row">
        ${vedi}
        <button class="btn btn-navy btn-sm" type="button" data-azione="modifica" data-id="${esc(a.id)}">Modifica</button>
        <button class="btn btn-danger btn-sm" type="button" data-azione="elimina" data-id="${esc(a.id)}">Elimina</button>
      </div>
    </div>
  </article>`;
}

function mostraElenco() {
  const el = $("#elenco");
  if (!annunci.length) {
    el.innerHTML = `<div class="vuoto"><strong>Nessuno spazio, per ora</strong>Pubblica il tuo primo annuncio: lo controlliamo e lo mettiamo online.</div>`;
    return;
  }
  el.innerHTML = annunci.map(schedaMia).join("");
  gestisciFoto(el);
}

async function carica() {
  annunci = await api("/api/miei-annunci");
  mostraElenco();
}

$("#elenco").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button[data-azione]");
  if (!b) return;
  const a = annunci.find((x) => x.id === b.dataset.id);
  if (!a) return;
  if (b.dataset.azione === "modifica") { apriForm(a); return; }
  if (b.dataset.azione === "elimina") {
    if (!confirm(`Vuoi eliminare l'annuncio "${a.titolo}"? Non si può annullare.`)) return;
    try {
      await api("/api/miei-annunci/" + a.id, { method: "DELETE" });
      avviso("Annuncio eliminato.");
      await carica();
    } catch (e) { avviso(e.message, true); }
  }
});

// ---------- modulo annuncio
function mostraFoto() {
  $("#foto-lista").innerHTML = foto.map((f, i) =>
    `<div class="f"><img src="${esc(f.url)}" alt="Foto ${i + 1}"><button type="button" data-rimuovi="${i}" aria-label="Togli la foto ${i + 1}">×</button></div>`).join("");
}

function apriForm(a) {
  inModifica = a ? a.id : null;
  formAnnuncio.reset();
  $("#errore-annuncio").textContent = "";
  $("#form-titolo").textContent = a ? "Modifica lo spazio" : "Nuovo spazio";
  $("#form-intro").textContent = a
    ? "Dopo la modifica l'annuncio torna in attesa e lo ricontrolliamo prima di rimetterlo online."
    : "Compila i dati: li controlliamo noi e poi lo spazio compare nella pagina pubblica. Il tuo nome e i tuoi contatti non vengono mostrati.";
  $("#salva").textContent = a ? "Salva e invia per l'approvazione" : "Invia per l'approvazione";
  const f = formAnnuncio.elements;
  if (a) {
    f.tipo.value = a.tipo;
    f.titolo.value = a.titolo;
    f.indirizzo.value = a.indirizzo;
    f.mq.value = a.mq || "";
    f.canone.value = a.canone || "";
    f.descrizione.value = a.descrizione;
  }
  foto = a ? a.fotoNomi.map((n) => ({ nome: n, url: "/uploads/" + n })) : [];
  mostraFoto();
  vistaElenco.hidden = true;
  vistaForm.hidden = false;
  window.scrollTo({ top: 0 });
  f.titolo.focus({ preventScroll: true });
}

function chiudiForm() {
  vistaForm.hidden = true;
  vistaElenco.hidden = false;
  window.scrollTo({ top: 0 });
}

$("#nuovo").addEventListener("click", () => apriForm(null));
$("#annulla").addEventListener("click", chiudiForm);

$("#foto-lista").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-rimuovi]");
  if (!b) return;
  foto.splice(Number(b.dataset.rimuovi), 1);
  mostraFoto();
});

$("#f-foto").addEventListener("change", async (ev) => {
  const input = ev.target;
  const scelte = [...input.files];
  input.value = "";
  const errore = $("#errore-annuncio");
  errore.textContent = "";
  const posti = MAX_FOTO - foto.length;
  if (scelte.length > posti) errore.textContent = `Puoi tenere al massimo ${MAX_FOTO} foto.`;
  const salva = $("#salva");
  salva.disabled = true;
  for (const file of scelte.slice(0, Math.max(posti, 0))) {
    const dati = new FormData();
    dati.append("foto", file);
    try {
      const r = await api("/api/foto", { method: "POST", body: dati });
      foto.push({ nome: r.nome, url: r.url });
      mostraFoto();
    } catch (e) {
      errore.textContent = e.message;
    }
  }
  salva.disabled = false;
});

formAnnuncio.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = formAnnuncio.elements;
  const corpo = {
    tipo: f.tipo.value,
    titolo: f.titolo.value,
    indirizzo: f.indirizzo.value,
    mq: f.mq.value,
    canone: f.canone.value,
    descrizione: f.descrizione.value,
    foto: foto.map((x) => x.nome),
  };
  const errore = $("#errore-annuncio");
  const salva = $("#salva");
  errore.textContent = "";
  salva.disabled = true;
  try {
    const modifica = Boolean(inModifica);
    await api(modifica ? "/api/miei-annunci/" + inModifica : "/api/miei-annunci", { method: modifica ? "PUT" : "POST", body: corpo });
    avviso(modifica ? "Modifiche salvate. L'annuncio torna in approvazione." : "Annuncio inviato. Lo controlliamo e lo mettiamo online.");
    chiudiForm();
    await carica();
  } catch (e) {
    errore.textContent = e.message;
  } finally {
    salva.disabled = false;
  }
});

// ---------- password e uscita
$("#form-password").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  const errore = $("#errore-password");
  errore.textContent = "";
  try {
    await api("/api/password", { method: "POST", body: { attuale: form.elements.attuale.value, nuova: form.elements.nuova.value } });
    form.reset();
    avviso("Password cambiata.");
  } catch (e) {
    errore.textContent = e.message;
  }
});

$("#esci").addEventListener("click", async () => {
  try { await api("/api/esci", { method: "POST" }); } catch { /* esco comunque */ }
  location.href = "/";
});

// ---------- avvio
api("/api/io")
  .then(async (r) => {
    if (!r.utente) { location.replace("/accedi.html"); return; }
    $("#benvenuto").textContent = `Ciao ${r.utente.nome}. Da qui pubblichi i tuoi spazi e segui lo stato di approvazione.`;
    $("#nuovo").hidden = false;
    $("#esci").hidden = false;
    $("#area").hidden = false;
    await carica();
  })
  .catch((e) => { $("#benvenuto").textContent = e.message; });
