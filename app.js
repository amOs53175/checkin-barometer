// Frage und Antworten sind vorerst fest vorgegeben (2 bis 10 Antworten).
// Ändert sich die Anzahl, auch ANZAHL_ANTWORTEN in worker/index.js anpassen.
const FRAGE = "Mit welcher Energie kommst du gerade in die Retro?";
const ANTWORTEN = [
  "Voller Akku",
  "Halb voll",
  "Fast leer",
  "Gedanklich noch woanders",
];

// Adresse des gemeinsamen Speichers. Sie ist öffentlich und kein Geheimnis.
const SPEICHER = location.hostname === "localhost"
  ? "http://localhost:8787"
  : "https://checkin-barometer.nuno-pais.workers.dev";

const liste = document.getElementById("antworten");
const meldung = document.getElementById("meldung");
const anzahl = document.getElementById("anzahl");
const kopiermeldung = document.getElementById("kopiermeldung");

// Der Link enthält die Umfrage, beim Moderator-Link zusätzlich das Geheimnis:
// #umfrage=ID oder #umfrage=ID&moderator=GEHEIMNIS
// Der Teil hinter # bleibt im Browser und wird nicht an GitHub übertragen.
const link = new URLSearchParams(location.hash.slice(1));
const umfrage = link.get("umfrage");
const geheimnis = moderatorGeheimnis();
const geraet = geraeteKennung();
let verbindung = null;
let lebtNoch = false;
let gezaehlt = null; // Antwort, die der Speicher bestätigt hat
let offen = null; // angeklickte Antwort, die noch nicht bestätigt ist

ANTWORTEN.forEach((antwort, nummer) => {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.textContent = antwort;
  knopf.addEventListener("click", () => {
    offen = nummer;
    anzeigen();
    senden({ geraet, antwort: nummer });
  });
  liste.append(knopf);
});

document.getElementById("frage").textContent = FRAGE;
document.getElementById("starten").addEventListener("click", umfrageStarten);
document.getElementById("link-kopieren").addEventListener("click", () => {
  kopieren(umfrageLink({ umfrage }), "Link kopiert.");
});
document.getElementById("moderator-link-kopieren").addEventListener("click", () => {
  kopieren(umfrageLink({ umfrage, moderator: geheimnis }), "Moderator-Link kopiert. Bitte nicht im Chat teilen.");
});
window.addEventListener("hashchange", () => location.reload());

if (!umfrage) {
  document.getElementById("start").hidden = false;
} else if (!/^[0-9a-f]{20}$/.test(umfrage)) {
  umfrageUnbekannt(); // zum Beispiel unvollständig kopierter Link
} else {
  document.getElementById("umfrage").hidden = false;
  document.getElementById("teilnehmer-link").value = umfrageLink({ umfrage });
  anzeigen();
  verbinden();
  setInterval(verbindungPruefen, 10000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) verbindungPruefen();
  });
}

function umfrageLink(teile) {
  return `${location.origin}${location.pathname}#${new URLSearchParams(teile)}`;
}

async function umfrageStarten() {
  const knopf = document.getElementById("starten");
  const startmeldung = document.getElementById("startmeldung");
  knopf.disabled = true;
  startmeldung.textContent = "Umfrage wird gestartet …";
  try {
    const antwort = await fetch(`${SPEICHER}/umfragen`, { method: "POST" });
    if (!antwort.ok) throw new Error(antwort.status);
    const neu = await antwort.json();
    // Öffnet die neue Umfrage. Die Seite lädt dadurch neu (siehe hashchange).
    const gemerkt = geheimnisMerken(neu.id, neu.geheimnis);
    location.hash = new URLSearchParams(gemerkt ? { umfrage: neu.id } : { umfrage: neu.id, moderator: neu.geheimnis });
  } catch {
    startmeldung.textContent = "Das hat nicht geklappt. Bitte versuche es noch einmal.";
    knopf.disabled = false;
  }
}

// Das Geheimnis steht nur beim Öffnen des Moderator-Links in der Adresszeile.
// Danach merkt es sich der Browser, damit es beim Bildschirmteilen nicht zu sehen ist.
function moderatorGeheimnis() {
  const ausLink = link.get("moderator");
  if (ausLink) {
    if (geheimnisMerken(umfrage, ausLink)) history.replaceState(null, "", umfrageLink({ umfrage }));
    return ausLink;
  }
  try {
    return localStorage.getItem(`moderator-${umfrage}`);
  } catch {
    return null;
  }
}

function geheimnisMerken(id, wert) {
  try {
    localStorage.setItem(`moderator-${id}`, wert);
    return true;
  } catch {
    return false; // Browser erlaubt kein Speichern
  }
}

async function kopieren(text, erfolg) {
  kopiermeldung.textContent = "";
  try {
    await navigator.clipboard.writeText(text);
    kopiermeldung.textContent = erfolg;
  } catch {
    kopiermeldung.textContent = "Kopieren hat nicht geklappt. Bitte erlaube der Seite den Zugriff auf die Zwischenablage.";
  }
}

// Zufällige Kennung, damit jedes Gerät nur eine Stimme hat. Sie enthält nichts Persönliches.
function geraeteKennung() {
  const neu = crypto.randomUUID();
  try {
    const vorhanden = localStorage.getItem("geraet");
    if (vorhanden) return vorhanden;
    localStorage.setItem("geraet", neu);
  } catch {
    // Browser erlaubt kein Speichern: Die Kennung gilt dann nur bis zum Neuladen.
  }
  return neu;
}

function verbinden() {
  const neue = new WebSocket(`${SPEICHER.replace("http", "ws")}/umfragen/${umfrage}`);
  verbindung = neue;
  neue.addEventListener("open", () => {
    lebtNoch = true;
    senden({ geraet, antwort: offen ?? undefined, geheimnis: geheimnis ?? undefined });
  });
  neue.addEventListener("message", (ereignis) => {
    lebtNoch = true;
    if (ereignis.data !== "pong") uebernehmen(JSON.parse(ereignis.data));
  });
  neue.addEventListener("close", (ereignis) => {
    if (verbindung !== neue) return;
    if (ereignis.code === 4404) umfrageUnbekannt();
    else verbindungVerloren();
  });
}

function umfrageUnbekannt() {
  document.getElementById("umfrage").hidden = true;
  document.getElementById("unbekannt").hidden = false;
}

function verbindungVerloren() {
  verbindung = null;
  anzeigen();
  setTimeout(() => {
    if (!verbindung) verbinden();
  }, 2000);
}

// Erkennt auch Verbindungen, die unbemerkt abgerissen sind, zum Beispiel im Ruhezustand.
function verbindungPruefen() {
  if (verbindung?.readyState !== WebSocket.OPEN) return;
  if (lebtNoch) {
    lebtNoch = false;
    verbindung.send("ping");
  } else {
    const alte = verbindung;
    verbindungVerloren();
    alte.close();
  }
}

function senden(nachricht) {
  if (verbindung?.readyState === WebSocket.OPEN) verbindung.send(JSON.stringify(nachricht));
}

function uebernehmen(stand) {
  anzahl.textContent = stand.gesamt === 1 ? "1 Stimme abgegeben" : `${stand.gesamt} Stimmen abgegeben`;
  if ("eigene" in stand) {
    gezaehlt = stand.eigene;
    if (offen === gezaehlt) offen = null;
  }
  // Ob dieses Gerät dem Moderator gehört, entscheidet der Speicher.
  if ("moderator" in stand) document.getElementById("moderation").hidden = !stand.moderator;
  anzeigen();
}

function anzeigen() {
  const markiert = offen ?? gezaehlt;
  [...liste.children].forEach((knopf, nummer) => {
    knopf.setAttribute("aria-pressed", String(nummer === markiert));
  });

  let text = "";
  if (verbindung?.readyState !== WebSocket.OPEN) {
    text = "Verbindung wird aufgebaut …";
  } else if (offen !== null) {
    text = "Deine Antwort wird gesendet …";
  } else if (gezaehlt !== null) {
    text = "Danke, deine Antwort ist gezählt.";
  }
  if (meldung.textContent !== text) meldung.textContent = text;
}
