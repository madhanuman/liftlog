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
4. **Mitteilung bei Pausenende (optional):** braucht den kleinen Push-Server im Ordner `push/` (Cloudflare, gratis).
   - Konto auf https://dash.cloudflare.com/sign-up erstellen und die E-Mail bestätigen.
   - https://dash.cloudflare.com/profile/api-tokens → «Create Token» → bei «Edit Cloudflare Workers» «Use template» → Account Resources: Include + dein Konto, Zone Resources: Include + All zones → «Continue to summary» → «Create Token» → Token kopieren.
   - Repo `liftlog` → Settings → Secrets and variables → Actions → «New repository secret»: Name `CLOUDFLARE_API_TOKEN`, Wert = Token.
   - Danach deployt Actions → «Push-Server» den Server. In der App: Einstellungen → «Mitteilung bei Pausenende» einschalten und erlauben, dann «Testen».

## Entwicklung

```bash
npm install
npm run dev      # Dev-Server, mit --host fürs iPhone im gleichen WLAN
npm test         # Vitest
npm run lint     # ESLint
npm run build    # Produktionsbuild nach dist/
npm run e2e      # Klicktest (Playwright) gegen den Build, vorher einmal: npx playwright install chromium
```

Der Deploy (`.github/workflows/deploy.yml`) läuft nur weiter, wenn Lint, Tests, Build und Klicktest grün sind. Der Push-Server (`push/`) hat einen eigenen Workflow (`push-worker.yml`), seine Tests laufen in `npm test` mit.
