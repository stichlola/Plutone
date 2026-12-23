"use strict";

const ETICHETTA_STATO = { in_attesa: "Da approvare", approvato: "Online", rifiutato: "Rifiutato", nascosto: "Nascosto" };
let annunci = [];
let utenti = [];
let filtro = "in_attesa";

// ---------- accesso
async function avvia() {
  let s;
  try { s = await api("/api/gestione/stato"); } catch (e) { avviso(e.message, true); return; }
  if (s.autenticato) return entra();
  $("#login").hidden = false;
  if (!s.attivo) $("#login-testo").textContent = "Backend disattivato: imposta ADMIN_USER e ADMIN_PASSWORD sul server.";
}
$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  $("#errore-login").textContent = "";
  try {
    await api("/api/gestione/accesso", { method: "POST", body: { utente: f.elements.utente.value, password: f.elements.password.value } });
    f.reset();
    $("#login").hidden = true;
    entra();
  } catch (err) { $("#errore-login").textContent = err.message; }
});
$("#g-esci").addEventListener("click", async () => {
  try { await api("/api/gestione/esci", { method: "POST" }); } catch { /* esco comunque */ }
  location.reload();
});
function sessioneScaduta(e) {
  if (e.status === 401) { location.reload(); return true; }
  return false;
}
function entra() {
  $("#pannello").hidden = false;
  caricaAnnunci();
  caricaUtenti();
}

// ---------- sezioni e filtri
$("#sezioni").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-sezione]");
  if (!b) return;
  $$("#sezioni button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  $("#sez-annunci").hidden = b.dataset.sezione !== "annunci";
  $("#sez-utenti").hidden = b.dataset.sezione !== "utenti";
});
$("#filtri-stato").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-stato]");
  if (!b) return;
  filtro = b.dataset.stato;
  $$("#filtri-stato button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  disegnaAnnunci();
});

// ---------- finestra di conferma (con campo facoltativo)
function finestra({ titolo, corpo, ok = "Conferma" }) {
  const d = $("#dlg");
  $("#dlg-titolo").textContent = titolo;
  $("#dlg-corpo").innerHTML = corpo;
  $("#dlg-ok").textContent = ok;
  return new Promise((risolvi) => {
    const chiudi = (v) => { d.close(); $("#dlg-ok").onclick = $("#dlg-no").onclick = null; risolvi(v); };
    $("#dlg-ok").onclick = () => chiudi({ ok: true, testo: ($("#dlg-testo") || {}).value || "" });
    $("#dlg-no").onclick = () => chiudi({ ok: false });
    d.addEventListener("cancel", () => risolvi({ ok: false }), { once: true });
    d.showModal();
  });
}

// ---------- annunci
async function caricaAnnunci() {
  try { annunci = await api("/api/gestione/annunci"); }
  catch (e) { if (!sessioneScaduta(e)) avviso(e.message, true); return; }
  $("#c-attesa").textContent = annunci.filter((a) => a.stato === "in_attesa").length;
  disegnaAnnunci();
}

function disegnaAnnunci() {
  const lista = annunci.filter((a) => filtro === "tutti" || a.stato === filtro);
  const box = $("#g-elenco");
  if (!lista.length) { box.innerHTML = '<div class="vuoto"><strong>Niente da mostrare</strong>Nessun annuncio in questa categoria.</div>'; return; }
  box.innerHTML = lista.map((a) => {
    const p = a.proprietario;
    const azioni = [];
    if (a.stato !== "approvato") azioni.push('<button class="btn btn-navy btn-sm" data-az="approvato">Approva</button>');
    if (a.stato === "approvato") azioni.push('<button class="btn btn-line btn-sm" data-az="nascosto">Nascondi</button>');
    if (a.stato === "in_attesa") azioni.push('<button class="btn btn-line btn-sm" data-az="rifiutato">Rifiuta</button>');
    azioni.push('<button class="btn btn-danger btn-sm" data-az="elimina">Elimina</button>');
    return `
    <article class="annuncio g-annuncio" data-id="${esc(a.id)}">
      ${fotoHtml(a.foto[0], ETICHETTA_TIPO[a.tipo], "")}
      <div class="corpo">
        <span class="stato ${esc(a.stato)}">${esc(ETICHETTA_STATO[a.stato])}</span>
        <h3>${esc(a.titolo)} <small class="small">rif. ${esc(a.rif)}</small></h3>
        <div class="dati"><span>${esc(ETICHETTA_TIPO[a.tipo])}</span><span>${esc(a.indirizzo)}</span>${a.mq ? `<span>${formatoMq(a.mq)}</span>` : ""}${a.canone ? `<span>${esc(a.canone)}</span>` : ""}</div>
        <p class="proprietario">${p ? `${esc(p.nome)} · <a href="mailto:${esc(p.email)}">${esc(p.email)}</a>${p.telefono ? " · " + esc(p.telefono) : ""}${p.bloccato ? ' · <span class="sospeso">sospeso</span>' : ""}` : "Proprietario non trovato"}</p>
        <p class="testo">${esc(a.descrizione)}</p>
        ${a.foto.length ? `<div class="foto-mini">${a.foto.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
        ${a.nota ? `<p class="nota">Nota: ${esc(a.nota)}</p>` : ""}
        <div class="btn-row">${azioni.join("")}</div>
      </div>
    </article>`;
  }).join("");
  gestisciFoto(box);
}

$("#g-elenco").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-az]");
  if (!b) return;
  const a = annunci.find((x) => x.id === b.closest(".annuncio").dataset.id);
  if (!a) return;
  const az = b.dataset.az;
  try {
    if (az === "elimina") {
      const r = await finestra({ titolo: "Eliminare l'annuncio?", corpo: `<p>"${esc(a.titolo)}" e le sue foto saranno cancellati per sempre.</p>`, ok: "Elimina" });
      if (!r.ok) return;
      await api("/api/gestione/annunci/" + a.id, { method: "DELETE" });
    } else if (az === "rifiutato" || az === "nascosto") {
      const r = await finestra({
        titolo: az === "rifiutato" ? "Rifiutare l'annuncio?" : "Nascondere l'annuncio?",
        corpo: '<div class="field"><label for="dlg-testo">Nota per il proprietario (facoltativa)</label><textarea id="dlg-testo" maxlength="300" style="min-height:90px"></textarea></div>',
        ok: az === "rifiutato" ? "Rifiuta" : "Nascondi",
      });
      if (!r.ok) return;
      await api(`/api/gestione/annunci/${a.id}/stato`, { method: "POST", body: { stato: az, nota: r.testo } });
    } else {
      await api(`/api/gestione/annunci/${a.id}/stato`, { method: "POST", body: { stato: az } });
    }
    avviso("Fatto");
    caricaAnnunci();
    caricaUtenti();
  } catch (err) { if (!sessioneScaduta(err)) avviso(err.message, true); }
});

// ---------- utenti
async function caricaUtenti() {
  try { utenti = await api("/api/gestione/utenti"); }
  catch (e) { if (!sessioneScaduta(e)) avviso(e.message, true); return; }
  $("#g-utenti").innerHTML = utenti.length ? utenti.map((u) => `
    <tr data-id="${esc(u.id)}">
      <td>${esc(u.nome)} ${u.bloccato ? '<span class="sospeso">sospeso</span>' : ""}</td>
      <td><a href="mailto:${esc(u.email)}">${esc(u.email)}</a></td>
      <td>${esc(u.telefono || "—")}</td>
      <td>${u.annunci}</td>
      <td><div class="azioni">
        <button class="btn btn-line btn-sm" data-az="blocca">${u.bloccato ? "Riattiva" : "Sospendi"}</button>
        <button class="btn btn-line btn-sm" data-az="password">Nuova password</button>
        <button class="btn btn-danger btn-sm" data-az="elimina">Elimina</button>
      </div></td>
    </tr>`).join("") : '<tr><td colspan="5">Nessun utente registrato.</td></tr>';
}

$("#g-utenti").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-az]");
  if (!b) return;
  const u = utenti.find((x) => x.id === b.closest("tr").dataset.id);
  if (!u) return;
  try {
    if (b.dataset.az === "blocca") {
      await api("/api/gestione/utenti/" + u.id, { method: "PATCH", body: { bloccato: !u.bloccato } });
    } else if (b.dataset.az === "password") {
      const r = await finestra({ titolo: "Nuova password?", corpo: `<p>Creo una password temporanea per ${esc(u.nome)}. Quella attuale smette di funzionare.</p>`, ok: "Crea" });
      if (!r.ok) return;
      const n = await api(`/api/gestione/utenti/${u.id}/password`, { method: "POST" });
      await finestra({ titolo: "Password temporanea", corpo: `<p>Comunicala a ${esc(u.nome)}. Non verrà mostrata di nuovo.</p><div class="password-temp">${esc(n.password)}</div>`, ok: "Chiudi" });
    } else if (b.dataset.az === "elimina") {
      const r = await finestra({ titolo: "Eliminare l'utente?", corpo: `<p>${esc(u.nome)}, i suoi annunci e le sue foto saranno cancellati per sempre.</p>`, ok: "Elimina" });
      if (!r.ok) return;
      await api("/api/gestione/utenti/" + u.id, { method: "DELETE" });
    }
    caricaUtenti();
    caricaAnnunci();
  } catch (err) { if (!sessioneScaduta(err)) avviso(err.message, true); }
});

avvia();
