// Frage und Antworten sind vorerst fest vorgegeben (2 bis 10 Antworten).
const FRAGE = "Mit welcher Energie kommst du gerade in die Retro?";
const ANTWORTEN = [
  "Voller Akku",
  "Halb voll",
  "Fast leer",
  "Gedanklich noch woanders",
];

document.getElementById("frage").textContent = FRAGE;

const liste = document.getElementById("antworten");

for (const antwort of ANTWORTEN) {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.textContent = antwort;
  knopf.setAttribute("aria-pressed", "false");
  knopf.addEventListener("click", () => {
    for (const anderer of liste.children) {
      anderer.setAttribute("aria-pressed", String(anderer === knopf));
    }
  });
  liste.append(knopf);
}
