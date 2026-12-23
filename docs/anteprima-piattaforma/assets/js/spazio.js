// Dettaglio di uno spazio approvato: foto, informazioni e richiesta via e-mail a Plutone
"use strict";

const id = new URLSearchParams(location.search).get("id") || "";
const contenitore = $("#contenitore");

function nonTrovato(messaggio) {
  contenitore.innerHTML = `<div class="vuoto"><strong>Spazio non disponibile</strong>${esc(messaggio)}<p><a class="btn btn-navy" href="${P}index.html">Vedi gli altri spazi</a></p></div>`;
}

function mostra(s, email) {
  document.title = `${s.titolo} | Plutone`;
  const righe = [
    ["Tipo", ETICHETTA_TIPO[s.tipo]],
    ["Dove", s.indirizzo],
    s.mq ? ["Superficie", formatoMq(s.mq).replace(/&sup2;/g, "²")] : null,
    s.canone ? ["Canone", s.canone] : null,
    ["Riferimento", s.rif],
  ].filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k === "Superficie" ? v : esc(v)}</dd>`).join("");

  const oggetto = `Richiesta informazioni - Rif. ${s.rif}`;
  const testo = `Buongiorno,\nvorrei avere informazioni sullo spazio "${s.titolo}" (${s.indirizzo}), riferimento ${s.rif}.\n\nGrazie.`;
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(testo)}` : "";

  const miniature = s.foto.length > 1
    ? `<div class="miniature">${s.foto.map((f, i) => `<button type="button" data-i="${i}" aria-label="Foto ${i + 1}" aria-current="${i === 0}"><img src="${esc(f)}" alt=""></button>`).join("")}</div>`
    : "";

  contenitore.innerHTML = `<div class="dettaglio">
    <div class="galleria">
      <div class="grande" id="grande">${fotoHtml(s.foto[0], ETICHETTA_TIPO[s.tipo], s.titolo)}</div>
      ${miniature}
    </div>
    <aside class="scheda">
      <span class="tag giallo">${esc(ETICHETTA_TIPO[s.tipo])}</span>
      <h2>${esc(s.titolo)}</h2>
      <p class="where">${SVG_PIN}${esc(s.indirizzo)}</p>
      <dl class="righe">${righe}</dl>
      <p class="descrizione">${esc(s.descrizione)}</p>
      ${mailto ? `<a class="btn btn-giallo" href="${esc(mailto)}">Richiedi informazioni</a>` : ""}
      <p class="small">Ti rispondiamo noi e ti mettiamo in contatto con il proprietario.</p>
    </aside>
  </div>`;
  gestisciFoto(contenitore);

  $$(".miniature button").forEach((b) => b.addEventListener("click", () => {
    $("#grande").innerHTML = fotoHtml(s.foto[Number(b.dataset.i)], ETICHETTA_TIPO[s.tipo], s.titolo);
    gestisciFoto($("#grande"));
    $$(".miniature button").forEach((x) => x.setAttribute("aria-current", String(x === b)));
  }));
}

if (!/^[a-f0-9]{16}$/.test(id)) {
  nonTrovato("Il link non è corretto.");
} else {
  Promise.all([api("/api/spazi/" + id), configurazione()])
    .then(([s, c]) => mostra(s, c.email))
    .catch((e) => nonTrovato(e.status === 404 ? "Questo spazio non è più disponibile o non esiste." : e.message));
}
