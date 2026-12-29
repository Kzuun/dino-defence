# Dino Defence

Forsvarsspill i 3D for nettleser. Versjon 0.4: én base, 25 bølger, åtte fiendetyper, 20 våpen, teknologitre og tre vanskelighetsgrader. PC med mus og tastatur eller controller.

**Spille:** dobbeltklikk `DinoDefence.html`. Alt ligger i den ene filen, og spillet trenger ikke nett.

**Taster:** B bygger, G starter bølgen, E tar våpenet av et tårn eller åpner en port, U oppgraderer det du står ved, T åpner teknologitreet, 1 til 3 bytter våpen, V endrer farten (1x til 3x), N slår automatisk neste bølge av og på, H viser eller skjuler tasteoversikten, Esc gir pause.

## Mapper
- `DinoDefence.html` – det ferdige spillet
- `kilde/src/core` – spillreglene, uten grafikk. Balansetall og bølger ligger i `balance.ts`, våpen og teknologitre i `arsenal.ts`
- `kilde/src/client` – grafikk, styring, lyd og menyer
- `kilde/tests` – tester av reglene, og datastyrte spillere som måler vanskelighetsgraden
- `kilde/assets` – modeller og lisenser
- `kilde/tools` – bygging og nettlesertester

## Endre og bygge på nytt
Krever Node.js 22 eller nyere. Kjør i mappen `kilde`: `npm install`, `npm test`, `npm run build`. Resultatet havner i `kilde/dist`.

## Lisenser
Alt kan brukes i et spill som selges.
- Babylon.js: Apache 2.0 (behold denne henvisningen ved utgivelse)
- Dinosaurer: Quaternius, CC0
- Figurer: KayKit Adventurers av Kay Lousberg, CC0
- Bygninger, våpen, landskap og lyd er laget i koden
