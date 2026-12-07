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
- **Autonom bauen:** Phase 1 und Phase 2 komplett umsetzen, ohne zwischendurch um ein Okay zu fragen. Offene Detailfragen selbst sinnvoll entscheiden (SPEC und Design sind die Leitplanken) und am Schluss kurz auflisten.
- Nur stoppen, wenn etwas ohne den Nutzer nicht geht (z.B. Repo-Einstellungen auf GitHub). Dann kurz sagen, was er tun muss, und mit dem Rest weitermachen.
- In Etappen committen (SPEC Abschnitt 9). Vor jedem Commit `npm run build` und `npm test` grün, danach Push auf `main`.
- Antworten kurz und direkt. Am Ende: was fertig ist, wie man es auf dem iPhone installiert und testet, welche Entscheide getroffen wurden. Keine lange Liste der Änderungen.

## Was der Nutzer selbst tun muss (in README.md unter «Einrichtung» dokumentieren)
1. Repo `liftlog` → Settings → Pages → Source: **GitHub Actions** (einmalig).
2. Fine-grained Token erstellen: github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Repository access: «Only select repositories» → `liftlog-data`. Permissions → Repository permissions → **Contents: Read and write**. Ablauf: 1 Jahr. Token kopieren und in der App bei der Einrichtung einfügen.
3. iPhone: App-URL in Chrome öffnen → Teilen → «Zum Home-Bildschirm».
4. Optional für die Mitteilung bei Pausenende: Cloudflare-Konto + API-Token (Vorlage «Edit Cloudflare Workers») als Repo-Secret `CLOUDFLARE_API_TOKEN` (SPEC Abschnitt 11).

## Befehle
- `npm run dev`: Dev-Server (`--host` fürs Testen auf dem iPhone im gleichen WLAN)
- `npm test`: Vitest
- `npm run build`: Produktionsbuild, Deploy über `.github/workflows/deploy.yml` bei Push auf `main`
- `npm run lint`: ESLint; `npm run e2e`: Playwright-Klicktest gegen den Build (beides läuft auch im Deploy)
