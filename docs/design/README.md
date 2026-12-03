# Design-Quellen

Export des Claude-Design-Canvas «LiftLog – Design v2» (Original: https://claude.ai/artifact/TETRrd9JQnkizBeu6gqPp9, privat).
Jede `.dc.html` ist ein Screen mit 390 × 844 px. Reihenfolge und Titel stehen in `canvas.json`.

| Datei | Screen |
|---|---|
| Main.dc.html | 01 Home |
| Training.dc.html | 02 Training |
| Pause.dc.html | 03 Pausentimer |
| Ersetzen.dc.html | 04 Übung ersetzen |
| Reihenfolge.dc.html | 05 Reihenfolge |
| Abschluss.dc.html | 06 Abschluss |
| Verlauf.dc.html | 07 Verlauf |
| Einstellungen.dc.html | 08 Einstellungen |

## Lesen
- Inline-Styles = verbindliche Masse und Farben.
- `{{wert}}`, `<sc-for>`, `<sc-if>` und der Block `class Component extends DCLogic` sind Canvas-Syntax und nur Vorlage für die React-Logik.
- `class="ph"` = Bildfeld mit Platzhalter-Verlauf. `class="im iNN"` = echtes Bild, die Zahl NN entspricht der Datei `NN_*.webp` in `liftlog-data/images/app/`:

| Klasse | Bild |
|---|---|
| i01–i04 | Einheiten: 01_torso-a, 02_limbs-a, 03_torso-b, 04_limbs-b |
| i05–i10 | Torso A: 05_iso-lateral-druecken … 10_reverse-pec-deck |
| i21, i23 | 21_einarmiger-latzug, 23_kabelrudern-breit |
| i31 | 31_abschluss |

Die `/_blob/…`-URLs funktionieren nur im Canvas. Die App lädt die Bilder aus `liftlog-data` (SPEC Abschnitt 6).
