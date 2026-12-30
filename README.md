# Dino Defence

Forsvarsspill i 3D for nettleser. Versjon 0.7: ti brett med 25 bølger hver, endeløs modus og et bonusbrett bak en portal, 21 våpen, teknologitre, smie, 18 ting å bygge, tam dinosaur, evner og kastevåpen og tre vanskelighetsgrader. PC med mus og tastatur eller controller.

**Spille:** bygg spillet som beskrevet under, og dobbeltklikk `kilde/dist/DinoDefence.html`. Alt ligger i den ene filen, og spillet trenger ikke nett.

**Taster:** B bygger, G starter bølgen, R lader om, E bruker det du står ved (tårn, port, smie eller portal), U oppgraderer det, T åpner teknologitreet, M åpner reisekartet, 1 til 4 bytter våpen, musehjulet zoomer kameraet, V endrer farten (1x til 3x), N slår automatisk neste bølge av og på, C ruller unna, Q slår i nærkamp, X kaster, Z bytter kastevåpen, 5 til 7 er evner, Y ber dyret følge eller vente, J reparerer alt mellom bølgene, L åpner dagboken, H viser eller skjuler tasteoversikten, Esc gir pause. I byggemodus flytter C og angrer Z.

## Mapper
- `kilde/src/core` – spillreglene, uten grafikk. Balansetall ligger i `balance.ts`, brett og bølger i `stages.ts`, våpen, teknologitre og smie i `arsenal.ts`, evner, oppdrag, handelsmann og prestasjoner i `extras.ts`
- `kilde/src/client` – grafikk, styring, lyd og menyer
- `kilde/tests` – tester av reglene, og datastyrte spillere som måler vanskelighetsgraden
- `kilde/assets` – modeller og lisenser
- `kilde/tools` – bygging og nettlesertester

## Endre og bygge på nytt
Krever Node.js 22 eller nyere. Kjør i mappen `kilde`: `npm install`, `npm test`, `npm run build`. Resultatet havner i `kilde/dist`.

## Lisenser
Dette gjelder det spillet er bygd på. Lisenstekstene ligger i `kilde/nett/lisenser.txt` og `kilde/assets/source`. Alt kan brukes i et spill som selges.
- Babylon.js: Apache 2.0 (behold denne henvisningen ved utgivelse)
- Dinosaurer: Quaternius, CC0
- Figurer: KayKit Adventurers av Kay Lousberg, CC0
- Åtte av våpnene og minen bygger på Free CC0 Guns & Explosives Pack (3dmodelscc0.itch.io), CC0, forenklet
- Bygninger, resten av våpnene, landskap og lyd er laget i koden
