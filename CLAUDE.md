# CLAUDE.md

# WordCloud Creator

## PRIORITERING

PRIORITET 1:
- Enkelt läge

PRIORITET 2:
- Avancerat läge

Om utvecklingstid eller komplexitet kräver kompromisser ska enkelt läge alltid prioriteras.

Målet är att 90 % av användarna aldrig behöver lämna enkelt läge.

---

# Projektvision

Bygg en modern webbapplikation för att skapa professionella ordmoln från fria ord och meningar.

Applikationen ska:

- fungera helt klientbaserat
- kunna hostas på GitHub Pages
- inte kräva någon backend
- vara enkel nog för lärare, föreningar, skolor och privatpersoner att använda
- generera utskriftsvänliga ordmoln med hög kvalitet
- fungera lika bra för svenska som engelska texter

Målet är att kunna skapa ordmoln som visuellt motsvarar eller överträffar WordClouds.com.

---

# Produktfilosofi

## Enkelhet först

Majoriteten av användarna ska kunna:

1. Klistra in ord eller meningar.
2. Klicka på "Skapa ordmoln".
3. Exportera som PDF eller PNG.

Användaren ska inte behöva förstå:

- färgpaletter
- former
- teckenstorlekar
- layoutalgoritmer
- exportinställningar

för att få ett bra resultat.

---

# Två användarlägen

```typescript
type ApplicationMode =
  | "simple"
  | "advanced";
```

## Enkelt läge (standard)

Mål:

- Efterlikna de befintliga PDF-exemplen så nära som möjligt.
- Fokusera helt på innehållet.
- Minimera antalet val.

### Synliga funktioner

- Titel
- Textarea
- Skapa ordmoln
- Exportera PDF
- Exportera PNG

### Dolda funktioner

- färgteman
- fontval
- former
- statistik
- normalisering
- bildmasker
- avancerad export

### Standardutseende

- vit bakgrund
- mjuka pastellfärger
- Fredoka eller liknande vänligt typsnitt
- automatisk storleksskalning
- automatisk layoutoptimering

### Export

PDF genereras direkt som:

- A4 liggande (landscape), som referens-PDF:erna
- 300 DPI

utan extra frågor.

---

## Avancerat läge

Ger tillgång till:

- teman
- former
- bildmasker
- statistik
- normalisering
- exportinställningar
- projektinställningar

---

# Teknisk stack

- React 19
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Lucide Icons

---

# NPM-paket

```bash
npm install wordcloud jspdf html2canvas file-saver clsx zod
npm install -D vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom eslint prettier typescript
```

---

# Ordmoln

- Canvas-rendering
- Stöd för svenska tecken (å, ä, ö)
- Frekvens styr storlek
- Ord och hela meningar stöds
- Hög prestanda för minst 1000 rader

---

# Anpassade former via bildmask

Finns endast i avancerat läge.

Användare ska kunna ladda upp PNG-masker för exempelvis:

- hjärta
- fotboll
- klubbemblem
- företagslogotyp
- julgran

Skapa:

```text
src/services/maskProcessor.ts
```

Maskformen ska bevaras vid PNG- och PDF-export.

---

# Projektlagring

- Spara projekt som JSON
- Ladda projekt från JSON
- Autospara senaste projektet

LocalStorage-nyckel:

```text
wordcloud-last-project
```

---

# GitHub Pages

Vite ska konfigureras för GitHub Pages.

Workflow:

```text
.github/workflows/deploy.yml
```

Deploy sker automatiskt från main.

---

# Testkrav

- parser.test.ts
- cloudGenerator.test.ts
- export.test.ts
- storage.test.ts
- maskProcessor.test.ts

---

# Definition of Done

## Enkelt läge

En användare ska kunna:

1. öppna sidan
2. klistra in ord och meningar
3. klicka på Skapa ordmoln
4. få ett resultat som liknar referens-PDF:erna
5. exportera till PDF eller PNG

utan att ändra en enda inställning.

## Avancerat läge

- teman fungerar
- former fungerar
- PNG-masker fungerar
- projekt kan sparas och laddas
- export fungerar

## Kvalitet

- alla tester passerar
- TypeScript strict mode
- inga any
- Lighthouse Performance >= 90
- Lighthouse Accessibility >= 95
