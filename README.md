# Ordmoln

Skapa ordmoln av ord och meningar direkt i webbläsaren och skriv ut dem som PDF (A4 liggande, 300 DPI) eller PNG. Allt körs i webbläsaren, utan server.

## Så använder du den

1. Skriv eller klistra in ord och meningar, en per rad.
2. Klicka på **Skapa ordmoln**.
3. Klicka på **Exportera PDF** eller **Exportera PNG**.

Det som står flera gånger blir större. Titeln (valfri) skrivs ovanför molnet och blir filnamnet. Det du skriver sparas automatiskt i webbläsaren.

## Utveckling

```bash
npm install
npm run dev        # utvecklingsserver
npm test           # Vitest
npm run lint       # oxlint
npm run build      # typkontroll + produktionsbygge i dist/
```

Koden ligger i `src/services/`:

- `parser.ts` delar upp texten i ord och meningar och räknar dem.
- `cloudGenerator.ts` bestämmer storlek, färg och stil och ritar molnet i en oval med wordcloud2.js.
- `export.ts` bygger PDF- och PNG-filerna.
- `storage.ts` autosparar senaste projektet under `wordcloud-last-project`.

## Publicering

`.github/workflows/deploy.yml` bygger och testar varje pull request och publicerar `main` på GitHub Pages. Under repots **Settings → Pages** ska **Source** vara **GitHub Actions**.
