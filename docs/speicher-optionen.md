# Speicher-Optionen für das Check-in-Barometer (LAB-7)

Stand: 23.12.2026. Tarife und Grenzen stammen von den verlinkten Anbieterseiten. Die Lösungen sind noch nicht praktisch ausprobiert.

**Zu entscheiden:** Wo werden die Stimmen gesammelt, und woran erkennt die App den Moderator?

**Empfehlung:** Option A (Cloudflare) mit geheimem Moderator-Link. Die Begründung steht [am Ende](#empfehlung).

## Überblick

| | A: Cloudflare | B: Firebase (Google) | C: Supabase |
| --- | --- | --- | --- |
| Kosten für unsere Nutzung | 0 € | 0 € | 0 €, ohne Pausen ab 25 $ im Monat |
| Neue Stimmen ohne Neuladen | Ja | Ja | Ja |
| Nach längerer Nichtnutzung | Keine Pause dokumentiert | Keine Pause dokumentiert | **Pausiert nach etwa 1 Woche** |
| Moderator-Rechte im Speicher abgesichert | Ja | Ja | Ja |
| Öffentlich sichtbare Zugangsdaten | Keine, nur eine Adresse | Projekt-Schlüssel, unbedenklich | Projekt-Schlüssel, unbedenklich |
| Speicherort der Umfragen | EU | Belgien, technische Geräte-Kennung in den USA | Frankfurt |
| Deine Arbeit bei späteren Stories | Keine, Änderungen gehen mit dem Merge live | Geänderte Regeln selbst einfügen | Geänderte Datenbank-Befehle selbst ausführen |
| Größter Nachteil | Eigenes kleines Programm nötig | Regeln sind verschachtelt, Fehler fallen schwer auf | Pause zwischen den Retros |

## Woran die App den Moderator erkennt

Vorschlag für alle drei Optionen: der **geheime Moderator-Link**, der in den Produktentscheidungen schon als Möglichkeit steht.

1. Wer „Umfrage starten“ anklickt, bekommt zwei Links: den Teilnehmer-Link für den Meeting-Chat und einen Moderator-Link mit einem langen, zufälligen Geheimnis.
2. Der Browser merkt sich das Geheimnis. Nach dem Neuladen bleibst du Moderator. Auf einem anderen Gerät öffnest du den Moderator-Link.
3. Beim Aufdecken, Bearbeiten und Starten einer neuen Runde prüft **der Speicher** das Geheimnis. Versteckte Schaltflächen allein würden nicht schützen.
4. Bis zum Aufdecken gibt der Speicher nur die Gesamtzahl der Stimmen heraus. Die Verteilung kommt vorher bei niemandem an, auch nicht beim Moderator.

Das gilt bei jeder Option:

- **Wer den Moderator-Link hat, ist Moderator.** Er gehört nicht in den Chat. Die App sollte das Geheimnis sofort aus der Adresszeile entfernen, damit es beim Bildschirmteilen nicht sichtbar ist.
- **Geht der Link verloren** und sind die Browserdaten gelöscht, hilft nur eine neue Umfrage.
- **„Eine Stimme pro Gerät“ heißt: pro Browser.** Ohne Anmeldung kann jemand mit einem zweiten Browser erneut abstimmen.
- **Jede Person, die die Seite kennt, kann Umfragen starten.** Bei Missbrauch könnte das kostenlose Kontingent aufgebraucht werden.
- **Du als Betreiber könntest gespeicherte Daten im Konto des Anbieters einsehen,** auch vor dem Aufdecken. Namen stehen dort nicht.
- **Alte Umfragen bleiben liegen,** bis sie gelöscht werden. Eine Frist dafür ist noch nicht festgelegt. Das kann eine spätere Story klären und beeinflusst diese Entscheidung nicht.

## Option A: Cloudflare (Workers mit Durable Objects)

**Was ist das?** Ein kleines eigenes Programm im Internet, das jede Umfrage wie ein Wahlhelfer verwaltet: Es nimmt Stimmen an und gibt nur heraus, was gerade sichtbar sein darf.

**Kosten und Grenzen (kostenloser Tarif)**

- 100.000 Anfragen pro Tag und 5 GB Speicher ([Preise Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)). Eine Retro mit 10 Personen braucht nach unserer Schätzung höchstens einige Tausend.
- Ist eine Tagesgrenze erreicht, können Anfragen bis 0:00 Uhr UTC (1 Uhr deutscher Winterzeit) fehlschlagen ([Quelle](https://developers.cloudflare.com/durable-objects/platform/pricing/)).

**Was du einrichtest**

1. Ein kostenloses Cloudflare-Konto anlegen.
2. Dieses GitHub-Repo mit Cloudflare verbinden und dabei nur für dieses eine Repo Zugriff geben ([Anleitung](https://developers.cloudflare.com/workers/ci-cd/builds/)). Das geht erst, wenn der Agent das Programm in LAB-3 angelegt hat.
3. Dem Agenten die Adresse nennen, die Cloudflare anzeigt.

Danach veröffentlicht Cloudflare Änderungen nach jedem Merge selbst.

**Welche Daten liegen wo?** Frage, Antworten, Status, Stimmen mit zufälliger Geräte-Kennung und ein Prüfwert des Moderator-Geheimnisses. Gespeichert und verarbeitet wird die Umfrage in der EU, wenn der Agent das so einstellt ([Speicherort](https://developers.cloudflare.com/durable-objects/reference/data-location/)). Anfragen können vorher über Cloudflare-Standorte außerhalb der EU laufen, und eine technische Kennung der Umfrage wird auch außerhalb der EU protokolliert.

**Kommen neue Stimmen ohne Neuladen an?** Ja. Das Programm schickt Änderungen über eine offene Verbindung an alle Geräte ([Quelle](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)).

**Moderator und Schutz des Ergebnisses**

- Das Programm vergleicht das Geheimnis aus dem Moderator-Link mit dem gespeicherten Prüfwert. Passt es nicht, lehnt es Aufdecken, Bearbeiten und neue Runde ab.
- Teilnehmende haben keinen direkten Zugriff auf den Speicher. Sie bekommen vor dem Aufdecken nur die Gesamtzahl und danach nur die Summe pro Antwort.

**Öffentlich sichtbare Zugangsdaten:** Keine. Sichtbar ist nur die Adresse des Programms. Das ist unbedenklich, weil das Programm jede Anfrage prüft.

**Nachteil:** Es ist keine fertige Datenbank. Der Agent schreibt und pflegt zusätzlich ein kleines Programm.

## Option B: Firebase Realtime Database (Google)

**Was ist das?** Eine fertige Online-Datenbank von Google, die Änderungen sofort an alle geöffneten Seiten verteilt.

**Kosten und Grenzen (kostenloser Tarif „Spark“)**

- 100 gleichzeitig verbundene Geräte, 1 GB Speicher, 10 GB Datenabruf pro Monat ([Preise](https://firebase.google.com/pricing)).
- Zahlungsdaten sind nicht nötig. Wird ein Monatskontingent überschritten, ist der Dienst **bis Monatsende abgeschaltet** ([Tarife](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)).
- Höchstens 100 neue Geräte pro Stunde aus demselben Netzwerk ([Grenzen](https://firebase.google.com/docs/auth/limits)).

**Was du einrichtest**

1. Mit einem Google-Konto ein Firebase-Projekt anlegen.
2. Eine Realtime Database am Standort Belgien (`europe-west1`) anlegen.
3. Die „anonyme Anmeldung“ einschalten ([Anleitung](https://firebase.google.com/docs/auth/web/anonymous-auth)).
4. Eine Web-App registrieren und die angezeigten Projektdaten dem Agenten geben.
5. Die Zugriffsregeln des Agenten einfügen und veröffentlichen, erneut bei jeder Story, die sie ändert.

**Welche Daten liegen wo?** Frage, Antworten, Status, Stimmen und Moderator-Geheimnis liegen in Belgien ([Standorte](https://firebase.google.com/docs/database/locations)). Die technische Geräte-Kennung verarbeitet Google **ausschließlich in den USA**. IP-Adressen werden dort einige Wochen aufbewahrt ([Datenschutz](https://firebase.google.com/support/privacy)).

**Kommen neue Stimmen ohne Neuladen an?** Ja, das ist die Kernfunktion dieser Datenbank.

**Moderator und Schutz des Ergebnisses**

- Firebase gibt jedem Browser im Hintergrund eine zufällige Kennung. Niemand muss etwas eingeben. Technisch ist es aber ein anonymes Konto. Wenn „keine Benutzerkonten“ auch das ausschließt, entfällt Option B.
- Öffnet jemand den Moderator-Link, prüft die Datenbank das Geheimnis und merkt sich diesen Browser als Moderator. Nur er darf aufdecken, bearbeiten und eine neue Runde starten.
- Zugriffsregeln sperren die Stimmen, bis aufgedeckt ist ([Regeln](https://firebase.google.com/docs/database/security/rules-conditions)).
- Die Regeln können nicht zählen. Deshalb braucht es eine zweite, lesbare Liste „hat abgestimmt“. Nach dem Aufdecken könnten technisch Versierte die einzelnen Stimmen mit Zufallskennung sehen, aber ohne Namen.

**Öffentlich sichtbare Zugangsdaten:** Der Projekt-Schlüssel und die Projektdaten. Das ist unbedenklich, solange die Regeln stimmen: Laut Google benennt der Schlüssel nur das Projekt und darf im Code stehen ([Quelle](https://firebase.google.com/docs/projects/api-keys)).

**Nachteil:** Der ganze Schutz hängt an den Regeln. Sie werden für unsere Anforderungen verschachtelt, und ein Fehler darin fällt in der App nicht auf.

## Option C: Supabase

**Was ist das?** Eine fertige Online-Datenbank mit Tabellen, ähnlich einer gemeinsamen Excel-Datei mit strengen Zugriffsrechten.

**Kosten und Grenzen (kostenloser Tarif)**

- 500 MB Datenbank, 5 GB Datenabruf, 2 aktive Projekte ([Preise](https://supabase.com/pricing)) und 200 gleichzeitige Verbindungen ([Grenzen](https://supabase.com/docs/guides/realtime/limits)).
- **Bei wenig Nutzung innerhalb von 7 Tagen wird das Projekt pausiert.** Vorher kommt eine E-Mail. Fortsetzen musst du es von Hand, möglich ist das 1 Jahr lang ([Quelle](https://supabase.com/docs/guides/platform/free-project-pausing)). Bei einer Retro alle zwei Wochen ist damit zu rechnen.
- Ohne Pausen kostet es ab 25 $ im Monat ([Preise](https://supabase.com/pricing)).
- Wer die Grenzen dauerhaft überschreitet, wird eingeschränkt, in der Regel mit Vorwarnung ([Quelle](https://supabase.com/docs/guides/platform/billing-faq)).

**Was du einrichtest**

1. Ein Supabase-Konto und ein Projekt am Standort Frankfurt anlegen.
2. Die Datenbank-Befehle des Agenten einfügen und ausführen, erneut bei jeder Story, die sie ändert.
3. Projekt-Adresse und öffentlichen Schlüssel („Publishable key“) dem Agenten geben. Den „Secret key“ **niemals** weitergeben.
4. Vor einer Retro prüfen, ob das Projekt pausiert ist.

**Welche Daten liegen wo?** Frage, Antworten, Status, Stimmen mit zufälliger Geräte-Kennung und ein Prüfwert des Moderator-Geheimnisses liegen in Frankfurt ([Standorte](https://supabase.com/docs/guides/platform/regions)).

**Kommen neue Stimmen ohne Neuladen an?** Ja. Die Datenbank meldet allen Geräten, dass sich etwas geändert hat, und die App holt den neuen Stand ([Quelle](https://supabase.com/docs/guides/realtime/broadcast)).

**Moderator und Schutz des Ergebnisses**

- Die Tabellen sind für die App komplett gesperrt. Erlaubt sind nur wenige feste Aktionen wie „abstimmen“, „Stand abrufen“ und „aufdecken“ ([Quelle](https://supabase.com/docs/guides/database/functions)).
- Bei Moderator-Aktionen prüft die Datenbank das Geheimnis aus dem Moderator-Link.
- „Stand abrufen“ liefert vor dem Aufdecken nur die Gesamtzahl und danach nur die Summe pro Antwort.

**Öffentlich sichtbare Zugangsdaten:** Die Projekt-Adresse und der „Publishable key“. Das ist unbedenklich, solange die Tabellen gesperrt sind: Der Schlüssel ist laut Supabase für öffentliche Webseiten gedacht ([Quelle](https://supabase.com/docs/guides/getting-started/api-keys)). Der „Secret key“ umgeht dagegen jeden Schutz und darf nie ins Repo.

**Nachteil:** Die Pause zwischen den Retros. Im ungünstigen Fall merkst du sie erst, wenn das Team schon wartet.

## Empfehlung

**Option A: Cloudflare mit geheimem Moderator-Link.**

1. **Verlässlich zum Retro-Termin:** Anders als bei Supabase ist im kostenlosen Tarif keine Pause bei Nichtnutzung dokumentiert.
2. **Passt am besten zu „anonym“ und „verdeckt“:** Teilnehmende erhalten nie einzelne Stimmen, nur Summen. Es braucht auch keine anonymen Konten wie bei Firebase.
3. **Wenig Arbeit für dich:** Nach der Einrichtung gehen Änderungen mit dem Merge live. Bei B und C müsstest du Regeln oder Befehle von Hand übertragen, und Vergessenes könnte eine Schutzlücke lassen.
4. **Der Schutz ist im Pull Request sichtbar:** Die Prüfregeln liegen als Code im Repo und lassen sich automatisch testen.

Dafür nimmst du in Kauf, dass zur Webseite ein kleines eigenes Programm dazukommt.

**Wann eine andere Option besser passt**

- **Firebase**, wenn du lieber eine fertige Datenbank ohne eigenes Programm möchtest und die Verarbeitung der Geräte-Kennung in den USA in Ordnung ist.
- **Supabase**, wenn 25 $ im Monat in Ordnung sind oder du das Projekt vor jeder Retro prüfst.

**Früh testen:** Manche Firmennetze sperren fremde Adressen oder offene Verbindungen. Das kann jede Option treffen. Öffne die App deshalb nach LAB-3 einmal aus dem Netz, in dem die Retro stattfindet.

### Vorschlag für „Produktentscheidungen“ in Confluence

| Thema | Entscheidung |
| --- | --- |
| Speicher | Cloudflare (Workers mit Durable Objects), kostenloser Tarif, Speicherort EU. |
| Moderator-Erkennung | Geheimer Moderator-Link neben dem Teilnehmer-Link. Der Speicher prüft das Geheimnis bei jeder Moderator-Aktion. |
