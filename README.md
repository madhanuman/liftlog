# LiftLog

Persönlicher Gym-Tracker als PWA: Ganzkörper 3× pro Woche (Fokus Oberkörper), Progressive Overload mit Vorwerten, Pausentimer und Auto-Backup in ein privates Repo.

- Spezifikation: [SPEC.md](SPEC.md)
- Design: [docs/design](docs/design)
- App: https://madhanuman.github.io/liftlog/ (nach dem ersten Deploy)

Daten und Bilder liegen nicht in diesem Repo.

## Einrichtung

1. **GitHub Pages einschalten (einmalig):** Repo `liftlog` → Settings → Pages → Source: **GitHub Actions**. Danach baut jeder Push auf `main` die App neu (Actions → «Deploy»).
2. **Token erstellen:** github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   - Repository access: «Only select repositories» → `liftlog-data`
   - Permissions → Repository permissions → **Contents: Read and write**
   - Ablauf: 1 Jahr
   - Token kopieren und in der App bei der Einrichtung einfügen. Er bleibt nur auf dem Gerät (localStorage).
3. **iPhone:** https://madhanuman.github.io/liftlog/ in Chrome öffnen → Teilen → «Zum Home-Bildschirm».

## Entwicklung

```bash
npm install
npm run dev      # Dev-Server, mit --host fürs iPhone im gleichen WLAN
npm test         # Vitest
npm run lint     # ESLint
npm run build    # Produktionsbuild nach dist/
npm run e2e      # Klicktest (Playwright) gegen den Build, vorher einmal: npx playwright install chromium
```

Der Deploy (`.github/workflows/deploy.yml`) läuft nur weiter, wenn Lint, Tests, Build und Klicktest grün sind.
