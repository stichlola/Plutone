"use strict";

const schede = { accedi: $("#form-accedi"), registrati: $("#form-registrati") };
const tabs = { accedi: $("#tab-accedi"), registrati: $("#tab-registrati") };

function mostra(nome) {
  for (const k of Object.keys(schede)) {
    schede[k].hidden = k !== nome;
    tabs[k].setAttribute("aria-selected", String(k === nome));
  }
}
tabs.accedi.addEventListener("click", () => mostra("accedi"));
tabs.registrati.addEventListener("click", () => mostra("registrati"));
mostra(location.hash === "#registrati" ? "registrati" : "accedi");

// se è già dentro, va direttamente alla sua area
api("/api/io").then((r) => { if (r.utente) location.replace(P + "area.html"); }).catch(() => {});

function invia(form, url, leggiDati) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errore = $(".errore", form);
    const bottone = $("button[type=submit]", form);
    errore.textContent = "";
    bottone.disabled = true;
    try {
      await api(url, { method: "POST", body: leggiDati(new FormData(form)) });
      location.href = P + "area.html";
    } catch (err) {
      errore.textContent = err.message;
      bottone.disabled = false;
    }
  });
}

invia(schede.accedi, "/api/accesso", (f) => ({ email: f.get("email"), password: f.get("password") }));
invia(schede.registrati, "/api/registrazione", (f) => ({
  nome: f.get("nome"),
  email: f.get("email"),
  telefono: f.get("telefono"),
  password: f.get("password"),
  sito_web: f.get("sito_web"),
  privacy: f.get("privacy") === "on",
}));
