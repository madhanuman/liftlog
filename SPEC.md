# LiftLog – Spezifikation

Persönlicher Gym-Tracker für **einen** Nutzer (Sakin). Er läuft als PWA auf dem iPhone und wird über **Chrome → «Zum Home-Bildschirm»** installiert.
Ziel: im Gym schnell loggen, sehen was heute dran ist und wo gesteigert wird. Die App soll Lust aufs Training machen.

## 1. Rahmen

| Thema | Entscheid |
|---|---|
| Stack | Vite + React + TypeScript, `vite-plugin-pwa` (Service Worker, offline) |
| Daten lokal | IndexedDB (z.B. `idb` oder Dexie). Die App funktioniert komplett offline. |
| Hosting | GitHub Pages aus diesem Repo über GitHub Actions, `base: '/liftlog/'` |
| Backup | Automatisch ins **private** Repo `madhanuman/liftlog-data` über die GitHub-API (Fine-grained-Token) |
| Sprache | UI nur Deutsch (Schweiz): **kein ß**, immer «ss». Gewicht in kg mit Punkt als Dezimaltrenner (28.5). |
| Zielgerät | iPhone, Hochformat, 390 × 844 als Referenz, Safe Areas beachten (`env(safe-area-inset-*)`) |
| App-Updates | Neue Version wird beim Start, bei jeder Rückkehr in die App (höchstens 1× pro Minute), alle 15 Min und mit «Update suchen» (Einstellungen → App) gesucht. Banner unter der Kopfzeile: «Update wird geladen …» → «Update wird installiert …» → nach dem Neuladen «Neue Version installiert». Automatisch auf Start, Verlauf und Einstellungen oder im Hintergrund; nie während eines Trainings oder Abschlusses (kurz «Update bereit · kommt nach dem Training», danach automatisch), nie mit aktivem Feld oder offenem Dialog. Auf anderen Screens (z.B. Plan-Editor) Knopf «Jetzt aktualisieren». Wechselt ein Versuch nicht, nur noch per Knopf (kein Neuladen in Schlaufe). Einstellungen → App zeigt Build-Zeit und Commit (`src/lib/update.ts`, `src/lib/appUpdate.ts`). |
| Fehler | Stürzt ein Screen ab oder scheitert der Start, erscheint statt eines weissen Bildschirms «Da ist etwas schiefgelaufen» mit «Neu starten» und «Daten als JSON sichern» (Notfall-Export direkt aus IndexedDB). |

**Harte Regel:** In dieses öffentliche Repo kommen **keine Bilder der Figuren** und **kein Token**. Bilder liegen nur in `liftlog-data` und auf dem Gerät.

## 2. Bewusst NICHT gewünscht

Kein Aufwärmrechner, keine Notizen pro Übung, keine RIR-Erfassung, kein Scheibenrechner, kein Login oder Server, keine Social-Funktionen.

## 3. Trainingsplan

Seed: `docs/seed/plan.json` (Katalog der Übungen + die früheren 4 Einheiten Torso/Limbs). Beim ersten Start wird er in die IndexedDB geladen und wie jeder gespeicherte Plan mit `migratePlan` (`lib/catalog.ts`) auf den aktuellen Stand gebracht. Danach ist der Plan in der App bearbeitbar.

- **Ganzkörper 3× pro Woche, Fokus Oberkörper.** Zyklus: Ganzkörper A → B → C → wieder A. Katalogstand 5 ersetzt einmalig Torso A/B und Limbs A/B. Eigene Einheiten bleiben (auch im Zyklus), Bilder und eigene Startgewichte der alten Einheiten werden übernommen. Ein Plan ganz ohne die alten Einheiten bleibt, wie er ist. Alte Einheiten im Verlauf behalten Name und Bild.
- Aufbau jeder Einheit: zuerst zwei Grundübungen Brust und Rücken (A und C beginnen mit Brust, B mit Rücken), danach Schultern und Arme, kleine Muskeln als Supersätze. **Eine Beinübung am Schluss**. Seit Katalogstand 6 **2 Sätze pro Übung** (lieber jede Einheit fertig als 3 Sätze halb), Pause = Standardpause (3 Min). Sätze pro Woche: Rücken 10, Brust 8, seitliche Schulter 6, Bizeps 6, Trizeps 6, hintere Schulter 4, Quadrizeps 4, Hamstrings 2, vordere Schulter 2. B mit Supersatz Pec Deck + Seitheben, kein Bauch mehr. Je ca. 53 Min.
- **Ganzkörper Hanteln** (Katalogstand 7) für ein Gym ohne Maschinen: nicht im Zyklus, Start über «Frei» auf Home, danach geht der Zyklus mit der fälligen Einheit weiter. Übungen: Schrägbankdrücken (Smith Machine), Klimmzüge, Schrägbank-Rudern (Kurzhantel, brustgestützt), Seitheben + Reverse Fly (Kurzhantel, Supersatz), Schrägbank-Curls + Overhead Trizeps-Extension (Kurzhantel, Supersatz), Goblet-Kniebeuge (Kettlebell). 2 Sätze, ca. 53 Min. Keine Kabelzüge: Die Kabeltürme dort haben eine Übersetzung 2:1, das würde den Verlauf der Kabelübungen verfälschen. Smith-Schrägbank, Klimmzüge und Schrägbank-Curls teilen den Verlauf mit den anderen Einheiten. Leichte Kurzhanteln in 1-kg-Schritten (Schrägbank-Curls ab Katalogstand 7 von 2 auf 1 kg, nur wenn noch 2 kg eingestellt war). Katalogstand 7 benennt um: «Seitheben (Maschine oder Kurzhantel)» → «Seitheben (Maschine)», «Schrägbankdrücken an der Multipresse» → «Schrägbankdrücken (Smith Machine)». Ein Plan ganz ohne Ganzkörper A/B/C bekommt nur die neuen Übungen, nicht die Einheit.
- Zyklus-Einheiten nur mit Übungen aus den bisherigen Einheiten. Waden, Tibialis und hängendes Beinheben sind nicht mehr im Plan, bleiben aber im Katalog.
- `optionalInCycle: true` (im Standardplan keine): Home schlägt die Einheit im Zyklus vor. Auslassen geht über einen dezenten Textknopf «… auslassen» beim Zyklus (nicht zum Auslassen einladen).
- `optional: true` auf einer Übung (im Standardplan keine): Sie wird angezeigt, kann aber ohne Nachfrage weggelassen werden.
- `supersetWithNext: true`: Diese Übung und die nächste im Wechsel. Nach der ersten folgt keine Pause, die Pause der zweiten gilt für das Paar.
- Übungen kommen in mehreren Einheiten vor (z.B. `latzug`, `kabel-seitheben`, `overhead-trizeps`). Der **Verlauf und die Vorwerte gehören zur Übung im jeweiligen Gym (exerciseId, gymId)**, nicht zur Einheit.
- `stepKg` pro Übung = Gewichtsschritt für ± und für die Empfehlung «steigern» (Standard aus den Einstellungen).
- `bodyweight: true` → kein Gewichtsfeld, nur Wiederholungen. Zusatzgewicht ist optional möglich.
- `baseKg` pro Übung = **Grundgewicht der Maschine** (Schlitten, Hebel; Plan → Übung → Grundgewicht, ± 2.5 oder Zahl antippen). Eingetragen werden nur die Scheiben («Scheiben · kg» im Training, darunter «+ 8 kg Grundgewicht = 68 kg gesamt»). Beim Speichern hält jeder Eintrag sein Grundgewicht fest (`entry.baseKg`); ältere Einträge ohne diesen Wert gelten mit dem aktuellen Grundgewicht der Übung. Statistik (Verlauf, Rekorde, Volumen, CSV «Gesamt kg») rechnet mit dem Gesamtgewicht. Die Progression rechnet frühere Einheiten auf die aktuelle Maschine um (gleiches Gesamtgewicht, auf `stepKg` gerundet), damit ein Maschinenwechsel nicht als Sprung zählt. Katalogstand 6 setzt Flachbankdrücken (Maschine) auf 8 kg und Beinpresse (Linear Hack Press) auf 27.5 kg.
- Flachbankdrücken (Maschine) hiess bis Katalogstand 5 «Iso-Lateral horizontales Drücken (Hammer Strength)».

### Umfang und Reihenfolge ab Katalogstand 11

- Eine stabile Sortierung setzt die Beinübungen ans Ende des Plans und der aktiven Reihenfolge. Gemischte Supersätze werden dabei getrennt. Bestehende Einträge und laufende Trainings bleiben bei der Migration unberührt.
- **Komplett** ist die Vorgabe. **Verkürzt** wird auf Home oder per `#/kurz` gewählt. Die Kurzversion wird pro Start berechnet. Die ersten zwei Oberkörperblöcke haben Vorrang, dann folgen möglichst wenig abgedeckte Muskelgruppen und ein abschliessender Beinsatz. Fehlt danach die Schulter, kommt ein Satz der am wenigsten abgedeckten Schulterübung dazu, und der Supersatz verliert dafür eine Runde (rund 30 Minuten bleiben). Die Auswahl berücksichtigt direkte Sätze aus den letzten Trainingstagen relativ zum Umfang im aktuellen Zyklus. Die Vorschau und beide Startknöpfe auf Home verwenden denselben Plan.
- Grundlage sind 45 Sekunden pro Arbeitssatz, die konfigurierten Pausen und 90 Sekunden für jeden Stationswechsel. Die Pause nach dem letzten Satz entfällt. Bei drei Minuten Pause hat der Kurzplan neun Sätze in fünf Übungen (geschätzt 29:15) oder mit ergänzter Schulter acht Sätze in sechs Übungen (geschätzt 30:00). Die leichte Woche reduziert den Umfang zusätzlich.
- Die Kurzversion endet nach spätestens 45 Minuten ab `startedAt` inklusive Pausen. Die App prüft den Zeitstempel auch nach Wiederaufnahme. Eine abgelaufene Einheit ohne bestätigte Sätze wird verworfen. Ansonsten wird sie mit den bestätigten Sätzen einmal gespeichert und zählt im Zyklus. Änderungen aus einem Kurztraining werden nie in die Vorlage übernommen.
- **Trainingsort** speichert Gerätewerte je Profil und Übung. Ohne `gymId` gilt das Stammgym. Zyklus und Galerie gelten für alle Gyms. Vorwerte, Empfehlungen und Bestleistungen sind nach Gym getrennt. Die Seilzugübersetzung dient als rechnerischer Hinweis. Geloggt wird das eingestellte Gewicht.
- **Training** zeigt den letzten vergleichbaren Durchgang neben den heutigen Zielen. Vor dem letzten Satz bestimmt die normale Progressionslogik die exakte Schwelle für den nächsten Schritt. Bei wechselnder Last, Wiedereinstieg oder leichter Woche entfällt diese Anzeige.

Erste echte Daten: `docs/seed/history.json` (Training vom 02.12.2026) beim ersten Start importieren.

## 4. Progressive Overload (Double Progression)

Pro Übung mit Wdh.-Bereich `repMin–repMax` und `sets` Sätzen. Bewertet wird die **letzte Einheit dieser Übung**, und zwar mit **ihren eigenen Planwerten** (im Eintrag gespeichert), weil eine Übung in mehreren Einheiten mit verschiedenen Sätzen/Bereichen vorkommt:

```
m = kleinste Wdh., k = Anzahl Sätze, Σ = Summe über die geplanten Sätze von min(Wdh., repMax)
«mehr Wdh.» = gleiches Gewicht wie die Einheit davor und höhere Summe der Wdh. (gleiche Anzahl Sätze verglichen)
Satz 1 < repMin                                        → ↓ reduzieren   (Gewicht − stepKg)
  … ausser Satz 1 >= repMin − 2 und
      erste Einheit nach einer Steigerung              → → halten       («Erstes Mal mit diesem Gewicht …»)
      oder mehr Wdh. als davor                         → → halten       («Mehr Wdh. als davor …»)
k >= sets && Σ >= sets × repMax − 1  (1 Satz: ohne −1) → ↑ steigern     (Gewicht + stepKg, Ziel-Wdh. = repMin)
m < repMin und die Einheit davor (gleiches Gewicht) auch → ↓ reduzieren
  … ausser mehr Wdh. als davor                         → → halten
m < repMin zum ersten Mal                              → → halten       («ein schwacher Satz ist okay»)
sonst                                                  → → halten       (gleiches Gewicht, Ziel: pro Satz +1 Wdh. bis repMax)
```

So wird Fortschritt nie mit ↓ bestraft, und grosse Sprünge (z.B. 5 → 6.25 kg = +25 %) pendeln nicht hin und her.

- **Grosser Sprung:** Ist `stepKg` 15 % oder mehr des aktuellen Gewichts (letzte Einheit, sonst `startKg`, plus Grundgewicht), zeigt der Plan-Editor bei der Übung einen Hinweis mit einem breiteren Bereich (grob 2.5 % Last pro Wdh., z.B. 10–20 statt 10–15), per Tipp übernehmbar.
- **Stillstand:** 3 Einheiten mit gleichem Gewicht, ohne dass die neueren die älteste übertreffen (Summe Wdh.) → Chip «→ Stillstand» mit Tipp (10 % leichter neu aufbauen oder Übung ersetzen).
- **Leichte Woche (Deload):** Home schlägt sie vor, wenn mindestens 3 Übungen aus dem Plan stillstehen oder seit 8 Wochen (mindestens 16 Einheiten) ohne Erholung trainiert wird. «Leichte Woche starten» gilt 7 Tage: halbe Sätze (aufgerundet), nie schwerer als zuletzt (ein fälliges ↓ bleibt), Ziel `repMin`, nicht bis ans Limit. «Später» fragt nach 7 Tagen wieder, «Beenden» ebenso. Einheiten der leichten Woche (`session.deload`) zählen weder für die Progression noch für den Kraftverlauf. Eine leichte Woche oder mehr als 7 Tage zwischen zwei Einheiten gelten als Erholung: Stillstand und die 8 Wochen zählen danach neu.
- **Wiedereinstieg:** Liegt das letzte Training im gewählten Gym (egal welche Einheit) 14 Tage oder länger zurück, gilt für jede Übung mit Historie: rund 10 % leichter als das zuletzt bewegte Gewicht (bei Maschinen 10 % vom Gesamtgewicht), auf ganze `stepKg` gerundet (ist ein Schritt grösser als 10 %, bleibt das Gewicht), Ziel `sets × repMin`. Chip «Wiedereinstieg», Home zeigt «Wiedereinstieg nach x Tagen · rund 10 % leichter».
- Im Training sind die Werte vorausgefüllt: Gewicht = empfohlenes Gewicht, Wdh. = Ziel pro Satz. Der Nutzer bestätigt nur noch oder passt mit ± an.
- Die Empfehlung ist sichtbar als Chip: Lime **↑**, neutral **→**, Orange **↓**, dazu ein Satz Erklärung (z.B. «Letztes Mal 10 · 9 · 8. Schaffst du 3 × 10 (1 Wdh. darf fehlen), gehst du nächstes Mal auf 30 kg.»).
- Gibt es noch keine Historie, gilt `startKg` aus dem Plan mit Ziel `repMin`.
- Home fasst die nächste Einheit zusammen: «↑ 2 steigern · ↓ 1 reduzieren · 3 halten».

## 5. Screens (Design: `docs/design/`, siehe Abschnitt 8)

1. **Home** (`Main.dc.html`): Begrüssung, grosse Karte «Nächste Einheit im Zyklus» mit Bild, Start und Zusammenfassung der Empfehlungen. Zyklus als Kreise (aktuelle markiert, optionale gestrichelt), «Frei» = beliebige Einheit wählen. «Zuletzt» mit Fortschrittsring und «x Einheiten diese Woche» (ab Montag). Unter der Karte bei Bedarf der Vorschlag «Zeit für eine leichte Woche» bzw. «Leichte Woche bis …» mit «Beenden». Status «Gesichert» (Backup). Schwebende Navigation: Home / Verlauf / Einstellungen + Lime-Play-Knopf.
2. **Training** (`Training.dc.html`): Bild der Übung, «Übung x von n», Knöpfe Ersetzen und Reihenfolge. Chip mit der Empfehlung. Satzkarte mit Doto-Zahlen für kg und Wdh., ±-Knöpfe (kg in `stepKg`, Wdh. ±1). Satz-Chips (erledigt / läuft / geplant), Knopf «Satz n erledigt», Überspringen (fragt «Später machen» oder «Heute auslassen»). Stoppuhr der Einheit oben, Beenden: Ist mindestens ein Satz geloggt, wird die Einheit gespeichert und zählt für den Zyklus (offene Übungen fallen heute weg), sonst verworfen.
3. **Pausentimer** (`Pause.dc.html`): startet automatisch nach «Satz erledigt», Dauer = `restSec` (Supersatz siehe oben). Grosser Doto-Countdown, darunter «weiter um 16:43» (Ende auf die Minute aufgerundet, damit ein Blick auf die iPhone-Uhr reicht, wenn man in eine andere App wechselt), −15 / Pause / +15 / Überspringen, Vorschau der nächsten Übungen. Ton kurz vor und am Ende, in einer anderen App die Mitteilung bei Pausenende (Abschnitt 11). Der Timer basiert auf einem **Zeitstempel (`endsAt`)**, nicht auf Intervallen, damit er nach Sperre oder Hintergrund stimmt.
4. **Übung ersetzen** (`Ersetzen.dc.html`): Fenster mit Alternativen für den gleichen Muskel (aus dem Katalog, mit Vorwerten), Suche im Katalog, eigene Übung anlegen, «Später machen» (Gerät besetzt: Block hinter andere Oberkörperübungen, vor die Beine; sind nur noch Beine offen, danach) und «Überspringen».
5. **Reihenfolge** (`Reihenfolge.dc.html`): Erledigte Übungen sind fixiert. Die laufende Übung (oder der Supersatz) lässt sich mit «Später» hinten anstellen, geloggte Sätze bleiben. Übersprungene holt «Zurückholen» wieder in die Liste. Die restlichen lassen sich verschieben: antippen + ↑/↓, in der App zusätzlich per Drag & Drop (z.B. `@dnd-kit`).
6. **Abschluss** (`Abschluss.dc.html`): Bild `31_abschluss.webp`, Dauer, Volumen (Σ kg × Wdh., mit Grundgewicht), Sätze. «Neuer Rekord» (neues Höchstgewicht oder mehr Wdh. bei gleichem/höherem Gewicht als je zuvor). «Nächstes Mal» mit Empfehlungen. **Für jede Änderung am Ablauf** (Ersetzt, Reihenfolge, Übersprungen) die Wahl **«Nur heute» / «Im Plan speichern»** (Standard: Nur heute). Danach Backup auslösen.
7. **Verlauf** zeigt unter «Kraft» den besten Satz, den Verlauf der letzten acht Einheiten, Rekorde je Wiederholungszahl und Veränderungen über acht Wochen. Für Körpergewichtsübungen lassen sich Wdh. ohne Zusatz und maximale Zusatzlast getrennt anzeigen. In den Details blendet ein Tipp auf «Satz» diesen Satz für die Progression, Rekorde und Kraftauswertung aus. Satzzeitpunkte und Pausen werden bei neuen Trainings gespeichert. «Zyklus» zeigt einen Rückblick je vollständiger Folge der Pflichteinheiten, den Vergleich direkter Sätze mit dem aktuellen Plan und einen Kalender über 52 Wochen. «Galerie» bietet drei persönliche Titelbilder für 30 Arbeitssätze, zwei vollständige Zyklen und zehn Rekorde. Bestehender Verlauf zählt mit, leichte Wochen und ausgeschlossene Sätze zählen nicht für die Freischaltung.
8. **Einstellungen** (`Einstellungen.dc.html`): Backup-Karte (Repo, letzter Stand, Token ändern, «Sichern»), Schalter für Pausentimer automatisch, Ton, Bildschirm anlassen und «Mitteilung bei Pausenende» mit «Test-Mitteilung» (nur wenn der Push-Server eingerichtet ist). Standardpause (Standard 3 Min, gilt für jede Übung ohne eigene Pause), Standard-Gewichtsschritt. Plan bearbeiten (Einheiten, Übungen, Sätze, Wdh., Pause, Bild + Ausschnitt). Export als CSV und JSON, Import von JSON. Abschnitt «App»: Version (Build-Zeit · Commit) und «Update suchen».

Zusätzlich: **Einrichtung beim ersten Start**: Token einfügen, Verbindung testen, vorhandenes Backup laden (neues Gerät) oder neu anfangen.

## 6. Bilder

- Pro Einheit und pro Übung ein Bildfeld. Bilder liegen im privaten Repo unter `images/app/<datei>.webp` (Dateinamen im Plan, Feld `image`). Die Originale in `images/original/` werden nicht geladen.
- Laden über die GitHub-API mit Token: `GET https://api.github.com/repos/madhanuman/liftlog-data/contents/images/app/<datei>` mit `Accept: application/vnd.github.raw`. Danach im Cache bzw. in der IndexedDB ablegen und nur einmal laden. Einmal pro Start vergleicht die App den Git-Blob-SHA der gespeicherten Bilder mit dem Ordner-Listing (`images/app`, `images/custom`) und lädt geänderte neu (Bilder, die noch auf den Upload warten, bleiben).
- Ohne Token oder offline ohne Cache: Verlaufs-Platzhalter `.ph` (siehe Design), kein Fehler.
- **Eigenes Bild wählen** (Plan bearbeiten): Foto vom Gerät → im Browser auf max. 1200 px als WebP (q 0.8) → lokal speichern und nach `images/custom/<exerciseId>.webp` hochladen.
- **Ausschnitt (Fokuspunkt):** pro Bild `focus: {x, y}` in % speichern, Anzeige mit `object-position` bzw. `background-position`. Einstellen durch Tippen auf den Fokuspunkt in einer Vorschau mit zwei Beispiel-Ausschnitten (rund und breit).

## 7. Backup / Sync

- Token: Fine-grained PAT, nur für `liftlog-data`, Berechtigung **Contents: Read and write**. Gespeichert nur lokal (localStorage), nie im Code.
- Datei `data/liftlog.json` im privaten Repo = kompletter Stand (Plan, Einstellungen ohne Token, alle Einheiten). Schreiben per `PUT /contents/...` mit `sha`. Die Git-Historie dient als Versionierung.
- Auslöser: Einheit beendet, Plan geändert, «Sichern». Debounce 10 s. Offline → in die Warteschlange, beim nächsten Online-Ereignis nachholen.
- Statusanzeige: «Gesichert» / «Nicht gesichert (x Änderungen)» / Fehler mit Grund (Token abgelaufen usw.). Es gibt keinen Konflikt-Zustand mehr.
- Token-Ablauf: Ab 21 Tagen vorher zeigt der Status-Chip (Home, Abschluss) «Token: noch x Tage» bzw. «Token abgelaufen» (Orange, Schlüssel); Tippen führt zu den Einstellungen.
- Neues Gerät: nach der Token-Eingabe `data/liftlog.json` laden.
- **Zusammenführen statt überschreiben:** Hat ein anderes Gerät inzwischen gesichert (`updatedAt` ≠ zuletzt bekannter Stand), wird der GitHub-Stand vor dem Hochladen übernommen: Einheiten nach ID vereinigt (bei gleicher ID gewinnt das neuere `updatedAt`), gelöschte Einheiten stehen in `deleted` (ID → Zeitpunkt) und kommen nicht zurück, beim Plan gewinnt das neuere `updatedAt`, Einstellungen bleiben vom Gerät. Nur Import und «Neu anfangen» überschreiben bewusst.
- Kein Commit, wenn nichts neu ist. Gerätebezogene Schalter (Ton, Pausentimer automatisch, Bildschirm anlassen, Mitteilung bei Pausenende) lösen kein eigenes Backup aus, sie kommen beim nächsten mit.
- Export: CSV (Datum, Einheit, Übung, Satz, kg, Wdh., Gesamt kg) und JSON (gleiches Format wie das Backup). kg wie eingetragen, «Gesamt kg» mit Grundgewicht der Maschine.

## 8. Design

Quelle: `docs/design/*.dc.html` (Claude-Design-Canvas, Original: https://claude.ai/artifact/TETRrd9JQnkizBeu6gqPp9, privat). Die Dateien sind HTML mit Inline-Styles. **Masse, Farben, Abstände und Texte von dort übernehmen.** Die `{{…}}`/`<sc-for>`-Syntax und der `DCLogic`-Block sind Canvas-Logik und werden in React umgesetzt. `/_blob/…`-URLs sind die Bilder (Zuordnung in `docs/design/README.md`).

Tokens:
- Hintergrund `#F4F1E7`, oben Verlauf `linear-gradient(180deg, #DCEFE3 0%, #F4F1E7 55–60%)`
- Tinte `#0E1A14`, Text sekundär `#56655C`, Text tertiär `#5E6D65` (im Design `#6E7D74`, für Kontrast ≥ 4.5 : 1 leicht dunkler), Linien `rgba(14,26,20,.06–.12)`
- Lime (steigern, Primär-Akzent) `#D6FF3D`, Lime dunkel `#B8E62A`. Orange (reduzieren) Fläche `#FFE1D1`, Text `#A33A0C`. Backup ok `#2F6B4A`
- Glas `.g`: `rgba(255,255,255,.62)` + Rahmen `rgba(255,255,255,.9)` + `backdrop-filter: blur(20px)`
- Rundungen: Karten 22–32 px, Sheets 36 px, Knöpfe/Chips Pille (999 px). Touch-Ziele ≥ 44 px (kleine Chips wie die Satz-Chips behalten ihre Optik und bekommen per `.hit` eine unsichtbar vergrösserte Tippfläche), Hauptknopf 64 px hoch
- Schrift: **Plus Jakarta Sans** 500/600/700 für die UI, **Doto** 900 (Punktmatrix) für Zahlen (kg, Wdh., Timer, Statistik)
- Icons: Linien-SVG mit Strichstärke 1.8–2.2 (z.B. Lucide). Keine Emojis.

## 9. Etappen

**Phase 1 – nutzbar im Gym**
1. Projekt-Setup: Vite/React/TS, PWA-Manifest (Name «LiftLog», Icon ohne Figuren: Lime/Tinte), Pages-Workflow, ESLint, Vitest
2. Datenmodell + IndexedDB + Import der Seeds
3. Progressionslogik als reine Funktionen **mit Tests** (Abschnitt 4)
4. Home (Zyklus-Vorschlag + freie Wahl), Training, Pausentimer, einfacher Abschluss
5. Bildschirm anlassen: Wake Lock API, Fallback falls nicht unterstützt
6. Token-Einrichtung + Auto-Backup + Bilder laden

**Phase 2 – komplett (direkt nach Phase 1, ohne Rückfrage)**
Verlauf, Ersetzen, Reihenfolge, Abschluss mit «Nur heute / Im Plan speichern», Einstellungen, Plan-Editor mit Bild + Ausschnitt, CSV/JSON-Export und -Import.

## 10. Hinweise iOS

- Chrome auf iOS nutzt WebKit. «Zum Home-Bildschirm» → Standalone-PWA. `apple-touch-icon` und `apple-mobile-web-app-*`-Meta setzen.
- Die Vibration-API gibt es auf iOS nicht, darum nur Ton (Web Audio, zuerst durch eine Nutzeraktion freischalten). Der Lautlos-Schalter stummt den Ton. Wo `navigator.audioSession` existiert, gibt es den Schalter «Ton bei Lautlos» (Typ `playback`, kann laufende Musik unterbrechen, Standard aus).
- Im Hintergrund (andere App, gesperrt) hält iOS die Web-App an: kein Ton, und eine Web-App kann keine Mitteilung selbst planen. Darum «weiter um …» im Pausentimer und die Mitteilung bei Pausenende über Web Push (Abschnitt 11).
- Wake Lock in der Home-Screen-App erst ab neueren iOS-Versionen zuverlässig, darum testen und bei Bedarf einen Fallback einbauen.
- Speicher: `navigator.storage.persist()` anfragen. Das Backup ist die eigentliche Absicherung.

## 11. Mitteilung bei Pausenende (Web Push)

Damit die Pause auch in TikTok, Spotify oder mit gesperrtem iPhone auffällt. Nur in der App vom Home-Bildschirm (ab iOS 16.4), Erlaubnis beim Einschalten in den Einstellungen.

- **App** (`src/lib/restPush.ts`, `src/lib/push.ts`): Beim Pausenstart zwei Mitteilungen planen: «Pause vorbei» 3 s nach Pausenende und «Pause 1 Min überzogen» 60 s nach Pausenende. Text = nächster Satz («Latzug, Satz 2 von 2 · 28.5 kg × 10», kg wie eingetragen). Bei −15/+15 oder Fortsetzen neu planen. Absagen, sobald die App sichtbar ist und keine Pause läuft (Ende in der App, Überspringen, angehalten, Training beendet, Zurückkommen nach der Mitteilung). Im Hintergrund nie absagen, auch wenn iOS die App kurz weiterlaufen lässt. Beim Öffnen werden gezeigte Mitteilungen weggeräumt. Service Worker: `public/push-sw.js` (per `importScripts`), Antippen öffnet LiftLog.
- **Push-Server** (`push/`, Cloudflare Worker, Gratis-Plan): `GET /key` (öffentlicher VAPID-Schlüssel), `POST /schedule`, `/cancel`, `/status` mit dem Abo des Geräts, Body als Text (JSON), damit der Browser keine Vorab-Anfrage braucht. Pro Abo ein Durable Object (SQLite) mit Wecker. Zeiten kommen relativ («in ms»), der Server rechnet mit seiner Uhr. Eine laufende Nummer `v` pro Gerät verhindert, dass eine ältere Anfrage eine neuere überschreibt. Verschlüsselung nach RFC 8291 (aes128gcm), Absender nach RFC 8292 (VAPID, `sub` = App-URL), TTL 90 s, hohe Dringlichkeit. Das VAPID-Schlüsselpaar erzeugt der Server beim ersten Aufruf und behält es im Speicher: kein Geheimnis im Repo. Nur Abos von Apple, Google, Mozilla, Microsoft; höchstens 3 Nachrichten, höchstens 20 Min voraus, Texte gekürzt. Abgelaufene Abos (404/410) werden gelöscht. Tests: RFC-Testvektor, Planung mit Speicher im Arbeitsspeicher.
- **Deploy**: `.github/workflows/push-worker.yml` bei Änderungen in `push/` oder von Hand. Braucht das Repo-Secret `CLOUDFLARE_API_TOKEN` (README, Einrichtung), ohne Secret wird übersprungen. Holt die Konto-ID, legt bei Bedarf eine workers.dev-Subdomain an, deployt mit Wrangler und prüft `/key`. Die Adresse (`https://liftlog-push.liftlog-a4ba09.workers.dev`, steht im Log des Workflows) ist in `src/lib/push.ts` (`PUSH_URL`) eingetragen; leer = Schalter ausgeblendet. Lokal: `npx wrangler dev` in `push/`, App mit `VITE_PUSH_URL=http://127.0.0.1:8787`.
