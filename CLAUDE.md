# LiftLog – Hinweise für Claude

Lies zuerst `SPEC.md`. Dort stehen Funktionen, Datenmodell, Progressionslogik, Backup, Design-Tokens und Etappen.

## Projekt
- Gym-Tracker-PWA für einen Nutzer (Sakin, iPhone, Chrome). Öffentliches Repo `madhanuman/liftlog`, Deploy auf GitHub Pages.
- Private Daten (Backups, Bilder) liegen in `madhanuman/liftlog-data` und werden nur zur Laufzeit über die GitHub-API mit dem Token des Nutzers geladen.

## Harte Regeln
- **Nie** Bilder der Figuren, Fotos oder ein Token in dieses Repo committen. App-Icons nur grafisch (Lime/Tinte).
- UI-Texte auf Deutsch (Schweiz), kein «ß».
- Nicht einbauen: Aufwärmrechner, Notizen pro Übung, RIR-Erfassung, Scheibenrechner.
- Design aus `docs/design/*.dc.html` übernehmen (Masse, Farben, Texte). Keine generische UI-Bibliothek, die den Look ändert.

## Arbeitsweise (Wunsch des Nutzers)
- Antworten kurz und direkt, ausführlich nur auf Nachfrage.
- Bei grösseren Schritten zuerst den Ansatz kurz vorschlagen und um ein Okay fragen. Kleine Verbesserungen am bestehenden Code ohne Rückfrage.
- Nach einem Build: kurz sagen, was fertig ist und wie man es testet. Keine lange Liste der Änderungen.
- In Etappen arbeiten (SPEC Abschnitt 9). Jede Etappe muss lauffähig sein: `npm run build` und `npm test` grün, danach Commit und Push auf `main`.

## Befehle
- `npm run dev`: Dev-Server (`--host` fürs Testen auf dem iPhone im gleichen WLAN)
- `npm test`: Vitest
- `npm run build`: Produktionsbuild, Deploy über `.github/workflows/deploy.yml` bei Push auf `main`
