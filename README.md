# Dino Defence

Forsvarsspill i 3D for nettleser. Versjon 0.5: ti brett med 25 bølger hver og et bonusbrett bak en portal, 21 våpen, teknologitre, smie, 16 ting å bygge og tre vanskelighetsgrader. PC med mus og tastatur eller controller.

**Spille:** dobbeltklikk `DinoDefence.html`. Alt ligger i den ene filen, og spillet trenger ikke nett.

**Taster:** B bygger, G starter bølgen, R lader om, E bruker det du står ved (tårn, port, smie eller portal), U oppgraderer det, T åpner teknologitreet, M åpner reisekartet, 1 til 4 bytter våpen, V endrer farten (1x til 3x), N slår automatisk neste bølge av og på, H viser eller skjuler tasteoversikten, Esc gir pause.

## Mapper
- `DinoDefence.html` – det ferdige spillet
- `kilde/src/core` – spillreglene, uten grafikk. Balansetall ligger i `balance.ts`, brett og bølger i `stages.ts`, våpen, teknologitre og smie i `arsenal.ts`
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
