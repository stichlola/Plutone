// Accesso e registrazione dei proprietari
"use strict";

const tabAccedi = $("#tab-accedi");
const tabRegistrati = $("#tab-registrati");
const formAccedi = $("#form-accedi");
const formRegistrati = $("#form-registrati");

function scegliScheda(registrati) {
  tabAccedi.setAttribute("aria-selected", String(!registrati));
  tabRegistrati.setAttribute("aria-selected", String(registrati));
  formAccedi.hidden = registrati;
  formRegistrati.hidden = !registrati;
}
tabAccedi.addEventListener("click", () => { scegliScheda(false); history.replaceState(null, "", "#accedi"); });
tabRegistrati.addEventListener("click", () => { scegliScheda(true); history.replaceState(null, "", "#registrati"); });
window.addEventListener("hashchange", () => scegliScheda(location.hash === "#registrati"));
scegliScheda(location.hash === "#registrati");

async function invia(form, url, corpo, erroreId) {
  const errore = $(erroreId);
  const bottone = $("button[type=submit]", form);
  errore.textContent = "";
  bottone.disabled = true;
  try {
    await api(url, { method: "POST", body: corpo });
    location.href = "/area.html";
  } catch (e) {
    errore.textContent = e.message;
    bottone.disabled = false;
  }
}

formAccedi.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = formAccedi.elements;
  invia(formAccedi, "/api/accesso", { email: f.email.value, password: f.password.value }, "#errore-accedi");
});

formRegistrati.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = formRegistrati.elements;
  invia(formRegistrati, "/api/registrazione", {
    nome: f.nome.value,
    email: f.email.value,
    telefono: f.telefono.value,
    password: f.password.value,
    sito_web: f.sito_web.value,
    privacy: f.privacy.checked,
  }, "#errore-registrati");
});

// se sei già dentro vai direttamente all'area
api("/api/io").then((r) => { if (r.utente) location.replace("/area.html"); }).catch(() => {});
