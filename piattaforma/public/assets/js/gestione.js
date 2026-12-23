// Backend di Plutone: approvazione degli annunci e gestione degli utenti
"use strict";

const vistaLogin = $("#login");
const vistaPannello = $("#pannello");
const NOMI_STATO = {
  in_attesa: "In attesa",
  approvato: "Online",
  rifiutato: "Rifiutato",
  nascosto: "Nascosto",
};
const FILTRI = [["in_attesa", "Da approvare"], ["approvato", "Online"], ["rifiutato", "Rifiutati"], ["nascosto", "Nascosti"], ["tutti", "Tutti"]];

let annunci = [];
let utenti = [];
let filtro = "in_attesa";

// ---------- accesso
function mostraLogin(messaggio, disattivato) {
  vistaPannello.hidden = true;
  vistaLogin.hidden = false;
  if (messaggio) $("#login-msg").textContent = messaggio;
  $("#form-login").hidden = Boolean(disattivato);
}

$("#form-login").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.currentTarget.elements;
  const errore = $("#errore-login");
  const bottone = $("button[type=submit]", ev.currentTarget);
  errore.textContent = "";
  bottone.disabled = true;
  try {
    await api("/api/gestione/accesso", { method: "POST", body: { utente: f.utente.value, password: f.password.value } });
    f.password.value = "";
    await apriPannello();
  } catch (e) {
    errore.textContent = e.message;
  } finally {
    bottone.disabled = false;
  }
});

$("#g-esci").addEventListener("click", async (ev) => {
  ev.preventDefault();
  try { await api("/api/gestione/esci", { method: "POST" }); } catch { /* esco comunque */ }
  mostraLogin("Accesso riservato a Plutone.");
});

// se la sessione è scaduta torno alla schermata di accesso
function errore(e) {
  if (e.status === 401) { mostraLogin("La sessione è scaduta: accedi di nuovo."); return; }
  avviso(e.message, true);
}

// ---------- annunci
function bottone(azione, id, testo, classe) {
  return `<button class="btn btn-sm ${classe}" type="button" data-azione="${azione}" data-id="${esc(id)}">${testo}</button>`;
}

function cardAnnuncio(a) {
  const p = a.proprietario;
  const prop = p
    ? `<p class="proprietario"><strong>${esc(p.nome)}</strong> · <a href="mailto:${esc(p.email)}">${esc(p.email)}</a>${p.telefono ? " · " + esc(p.telefono) : ""}${p.bloccato ? ' <em class="badge">account sospeso</em>' : ""}</p>`
    : `<p class="proprietario">Proprietario non più presente</p>`;
  const miniature = a.foto.length
    ? `<div class="foto-mini">${a.foto.map((f) => `<a href="${esc(f)}" target="_blank" rel="noopener"><img src="${esc(f)}" alt="" loading="lazy"></a>`).join("")}</div>` : "";
  const dati = [formatoMq(a.mq), a.canone ? esc(a.canone) : ""].filter(Boolean).map((d) => `<span>${d}</span>`).join("");
  const azioni = [];
  if (a.stato !== "approvato") azioni.push(bottone("approva", a.id, "Approva", "btn-giallo"));
  if (a.stato === "in_attesa") azioni.push(bottone("rifiuta", a.id, "Rifiuta", "btn-line"));
  if (a.stato === "approvato") azioni.push(bottone("nascondi", a.id, "Nascondi", "btn-line"));
  azioni.push(bottone("elimina", a.id, "Elimina", "btn-danger"));
  return `<article class="annuncio g-annuncio">
    ${fotoHtml(a.foto[0], ETICHETTA_TIPO[a.tipo], a.titolo)}
    <div class="corpo">
      <span class="stato ${esc(a.stato)}">${esc(NOMI_STATO[a.stato] || a.stato)}</span>
      <h3>${esc(a.titolo)} <span class="small">· Rif. ${esc(a.rif)}</span></h3>
      <div class="where">${SVG_PIN}${esc(a.indirizzo)} · ${esc(ETICHETTA_TIPO[a.tipo])}</div>
      ${dati ? `<div class="dati">${dati}</div>` : ""}
      ${prop}
      <p class="testo">${esc(a.descrizione)}</p>
      ${miniature}
      ${a.nota ? `<p class="nota"><strong>Nota:</strong> ${esc(a.nota)}</p>` : ""}
      <div class="btn-row">${azioni.join("")}</div>
    </div>
  </article>`;
}

function mostraAnnunci() {
  const conta = (s) => annunci.filter((a) => a.stato === s).length;
  $("#filtri").innerHTML = FILTRI.map(([k, nome]) => {
    const n = k === "tutti" ? annunci.length : conta(k);
    const badge = k === "in_attesa" && n ? `<span class="conta">${n}</span>` : "";
    return `<button type="button" data-filtro="${k}" aria-pressed="${k === filtro}">${nome}${badge}</button>`;
  }).join("");
  const lista = filtro === "tutti" ? annunci : annunci.filter((a) => a.stato === filtro);
  const el = $("#elenco");
  if (!lista.length) {
    el.innerHTML = `<div class="vuoto"><strong>Niente da vedere</strong>Non ci sono annunci in questa sezione.</div>`;
    return;
  }
  el.innerHTML = lista.map(cardAnnuncio).join("");
  gestisciFoto(el);
}

async function caricaAnnunci() {
  annunci = await api("/api/gestione/annunci");
  mostraAnnunci();
}

async function cambiaStato(id, stato, nota) {
  await api(`/api/gestione/annunci/${id}/stato`, { method: "POST", body: { stato, nota } });
  await caricaAnnunci();
}

$("#filtri").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-filtro]");
  if (!b) return;
  filtro = b.dataset.filtro;
  mostraAnnunci();
});

$("#elenco").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button[data-azione]");
  if (!b) return;
  const a = annunci.find((x) => x.id === b.dataset.id);
  if (!a) return;
  try {
    switch (b.dataset.azione) {
      case "approva":
        await cambiaStato(a.id, "approvato");
        avviso("Annuncio approvato: ora è online.");
        break;
      case "rifiuta":
      case "nascondi": {
        const stato = b.dataset.azione === "rifiuta" ? "rifiutato" : "nascosto";
        const nota = prompt("Motivo (facoltativo). Lo vede il proprietario:", "");
        if (nota === null) return;
        await cambiaStato(a.id, stato, nota);
        avviso(stato === "rifiutato" ? "Annuncio rifiutato." : "Annuncio nascosto.");
        break;
      }
      case "elimina":
        if (!confirm(`Eliminare definitivamente "${a.titolo}"?`)) return;
        await api("/api/gestione/annunci/" + a.id, { method: "DELETE" });
        await caricaAnnunci();
        avviso("Annuncio eliminato.");
        break;
    }
  } catch (e) { errore(e); }
});

// ---------- utenti
function mostraUtenti() {
  const corpo = $("#utenti");
  if (!utenti.length) {
    corpo.innerHTML = `<tr><td colspan="6">Nessun utente registrato.</td></tr>`;
    return;
  }
  corpo.innerHTML = utenti.map((u) => `<tr>
    <td><strong>${esc(u.nome)}</strong>${u.bloccato ? ' <span class="sospeso">sospeso</span>' : ""}</td>
    <td><a href="mailto:${esc(u.email)}">${esc(u.email)}</a></td>
    <td>${esc(u.telefono || "—")}</td>
    <td>${esc(formatoData(u.creato))}</td>
    <td>${u.annunci}</td>
    <td class="azioni">
      ${bottone("blocca", u.id, u.bloccato ? "Riattiva" : "Sospendi", "btn-line")}
      ${bottone("password", u.id, "Password temporanea", "btn-line")}
      ${bottone("elimina-utente", u.id, "Elimina", "btn-danger")}
    </td>
  </tr>`).join("");
}

async function caricaUtenti() {
  utenti = await api("/api/gestione/utenti");
  mostraUtenti();
}

$("#utenti").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button[data-azione]");
  if (!b) return;
  const u = utenti.find((x) => x.id === b.dataset.id);
  if (!u) return;
  try {
    switch (b.dataset.azione) {
      case "blocca":
        await api("/api/gestione/utenti/" + u.id, { method: "PATCH", body: { bloccato: !u.bloccato } });
        await caricaUtenti();
        avviso(u.bloccato ? "Account riattivato." : "Account sospeso.");
        break;
      case "password": {
        if (!confirm(`Creare una password temporanea per ${u.nome}? Quella attuale smette di funzionare.`)) return;
        const r = await api(`/api/gestione/utenti/${u.id}/password`, { method: "POST", body: {} });
        $("#dlg-corpo").innerHTML = `<h2>Password temporanea</h2>
          <p class="intro">Per ${esc(u.nome)} (${esc(u.email)}). Comunicala al proprietario: dopo l'accesso potrà cambiarla dalla sua area. Questa schermata la mostra una volta sola.</p>
          <div class="password-temp">${esc(r.password)}</div>
          <button class="btn btn-navy" type="button" data-azione="chiudi">Ho annotato la password</button>`;
        $("#dlg").showModal();
        break;
      }
      case "elimina-utente":
        if (!confirm(`Eliminare l'account di ${u.nome} e tutti i suoi annunci? Non si può annullare.`)) return;
        await api("/api/gestione/utenti/" + u.id, { method: "DELETE" });
        await Promise.all([caricaUtenti(), caricaAnnunci()]);
        avviso("Utente eliminato.");
        break;
    }
  } catch (e) { errore(e); }
});

$("#dlg").addEventListener("click", (ev) => {
  if (ev.target.closest("[data-azione=chiudi]") || ev.target === ev.currentTarget) {
    $("#dlg").close();
    $("#dlg-corpo").innerHTML = "";
  }
});

// ---------- schede Annunci / Utenti
function scegliScheda(nome) {
  const utentiVisibili = nome === "utenti";
  $("#t-annunci").setAttribute("aria-selected", String(!utentiVisibili));
  $("#t-utenti").setAttribute("aria-selected", String(utentiVisibili));
  $("#p-annunci").hidden = utentiVisibili;
  $("#p-utenti").hidden = !utentiVisibili;
}
$("#t-annunci").addEventListener("click", () => scegliScheda("annunci"));
$("#t-utenti").addEventListener("click", () => scegliScheda("utenti"));

// ---------- avvio
async function apriPannello() {
  await Promise.all([caricaAnnunci(), caricaUtenti()]);
  vistaLogin.hidden = true;
  vistaPannello.hidden = false;
}

(async function avvia() {
  try {
    const s = await api("/api/gestione/stato");
    if (!s.attivo) {
      mostraLogin("Il backend è disattivato: imposta ADMIN_USER e ADMIN_PASSWORD (almeno 10 caratteri) sul server.", true);
    } else if (s.autenticato) {
      await apriPannello();
    } else {
      mostraLogin();
    }
  } catch (e) {
    mostraLogin(e.message, true);
  }
})();
