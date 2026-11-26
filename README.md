# vvz-mcp

MCP-Server (stdio) für das Vorlesungsverzeichnis der WU Wien, <https://vvz.wu.ac.at>.
Das VVZ hat keine API; der Server ruft die öffentlichen HTML-Seiten **read-only** ab und liefert strukturierte JSON-Daten.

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

```bash
npm ci
npm run build
```

Einbindung in Claude Code:

```bash
claude mcp add vvz -- node /pfad/zu/vvz-mcp/dist/index.js
```

Oder in `.mcp.json` / Claude Desktop:

```json
{ "mcpServers": { "vvz": { "command": "node", "args": ["/pfad/zu/vvz-mcp/dist/index.js"] } } }
```

Optionale Umgebungsvariablen: `VVZ_DEFAULT_SEMESTER` (z. B. `26S`), `VVZ_BASE_URL`.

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
