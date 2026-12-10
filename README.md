# vvz-mcp

MCP-Server (stdio) für das Vorlesungsverzeichnis der WU Wien, <https://vvz.wu.ac.at>.
Das VVZ hat keine API; der Server ruft die öffentlichen HTML-Seiten **read-only** ab und liefert strukturierte JSON-Daten.

> **Inoffizielles Projekt.** Keine Verbindung zur WU Wien. Nutzung auf eigene Verantwortung und nur im Rahmen
> von „fair use“, siehe [Fair Use](#fair-use) und [Haftungsausschluss](#haftungsausschluss).

## Tools

| Tool | Zweck |
|---|---|
| `vvz_list_semesters` | Alle Semester (`26W`, `26S`, …), aktuelles markiert |
| `vvz_search_courses` | Suche nach Titel, Vortragenden, LV-Nummer (Wildcards, and/or/not); Paginierung |
| `vvz_get_course` | Vollständige LV: Typ, Leiter, Planpunkte, Termine mit Räumen, Inhalte, Lernergebnisse, Beurteilung, Voraussetzungen |
| `vvz_list_institutes` / `vvz_list_institute_courses` | Institute (mit Filter) und deren LVs |
| `vvz_list_instructors` / `vvz_get_instructor` | Vortragende (mit Namensfilter) und deren LVs |
| `vvz_get_curriculum_point` | Planpunkt: ECTS, Studienpläne, passende LVs |
| `vvz_get_room` | Raum und Belegung einer Woche |

Alle Tools akzeptieren `semester` (Default: aktuelles Semester) und, wo sinnvoll, `lang` (`de`/`en`).
Fehler (unbekannte LV, ungültige Eingabe, VVZ nicht erreichbar) kommen als `isError`-Ergebnis mit klarer Meldung.

## Installation

Voraussetzung: Node.js ≥ 20. Am einfachsten startest du den Server per `npx` direkt aus diesem
GitHub-Repository – kein Klonen, kein manueller Build (beim ersten Start wird einmalig gebaut).

Einbindung in Claude Code:

```bash
claude mcp add vvz -- npx -y github:blueqwertz/vvz-mcp
```

Oder in `.mcp.json` / Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "vvz": {
      "command": "npx",
      "args": ["-y", "github:blueqwertz/vvz-mcp"]
    }
  }
}
```

Optionale Umgebungsvariablen: `VVZ_DEFAULT_SEMESTER` (z. B. `26S`), `VVZ_BASE_URL`, z. B.
`"env": { "VVZ_DEFAULT_SEMESTER": "26S" }` in der JSON-Konfiguration.

### Alternativ: lokal aus dem Quellcode

```bash
git clone https://github.com/blueqwertz/vvz-mcp.git
cd vvz-mcp
npm ci
npm run build
claude mcp add vvz -- node /pfad/zu/vvz-mcp/dist/index.js
```

## Entwicklung

```bash
npm run dev          # Server per tsx starten (stdio)
npm test             # Parser-, HTTP- und Server-Tests gegen gespeicherte HTML-Fixtures
npm run typecheck
npm run smoke        # Build + Ende-zu-Ende gegen das echte VVZ über stdio
npm run test:live    # Live-Prüfung auf Markup-Änderungen (läuft in CI wöchentlich)
```

Aufbau: `src/http.ts` (Cache, Rate-Limit 300 ms, Retry, Timeout) → `src/client.ts` (URL-Bau, Validierung)
→ `src/parse/*` (cheerio-Parser) → `src/server.ts` (MCP-Tools).
Neue Fixtures: Seite mit `curl` nach `test/fixtures/` speichern und Parser-Test ergänzen.

## Hinweise

- Das VVZ ist ein altes Perl-CGI. Ändert die WU das Markup, schlagen die Live-Tests als Erstes an.
- Der Server schont das VVZ (serielle Requests, 10 min Cache, generischer User-Agent) – bitte nicht umgehen.
- Die VVZ-Suche liefert maximal 250 Treffer (`truncated: true` im Ergebnis).
- `vvz_get_room` zeigt nur die LV-Nummern der gewählten Woche; Details pro Termin stehen in `vvz_get_course`.
- Nicht abgedeckt: Studienplan-Baum der Bachelor-/Masterstudien (nur über Planpunkt-Ids erreichbar).

## Fair Use

Der Server greift auf die öffentlich zugänglichen Seiten des VVZ zu, also auf Infrastruktur der WU Wien.
Nutze ihn bitte nur im Rahmen von **„fair use“**: für gelegentliche, persönliche Abfragen in üblichem Umfang.
Nicht erlaubt ist, die Server der WU mit vielen Requests zu belasten, etwa durch Massenabfragen,
automatisiertes Abgrasen des ganzen Verzeichnisses, parallel laufende Instanzen oder Schleifen ohne Pause.
Die eingebauten Schutzmechanismen (Rate-Limit, Cache, serielle Requests) dürfen nicht entfernt oder umgangen werden.
Ändert die WU ihre Bedingungen für den Zugriff auf das VVZ, gelten diese vorrangig.

## Haftungsausschluss

- **Kein offizielles Angebot der WU Wien.** Dieses Projekt ist ein unabhängiges, privates Open-Source-Projekt.
  Es steht in keiner Verbindung zur Wirtschaftsuniversität Wien und wird von ihr weder betrieben, unterstützt
  noch geprüft. „WU“, „Wirtschaftsuniversität Wien“ und „VVZ“ werden nur genannt, um die abgefragte Datenquelle
  zu bezeichnen.
- **Nutzung auf eigene Verantwortung.** Die Software wird ohne jede Gewähr bereitgestellt. Für die Richtigkeit,
  Vollständigkeit und Aktualität der gelieferten Daten wird keine Haftung übernommen. Maßgeblich sind allein die
  Angaben im offiziellen VVZ der WU. Wer den Server nutzt, ist selbst dafür verantwortlich, dass die Nutzung
  zulässig ist und den Fair-Use-Grundsatz einhält.
- Bei Fragen zum VVZ selbst wende dich an die WU, nicht an dieses Projekt. Fehler im Tool gehören in die
  GitHub-Issues dieses Repositories.
