# Žemėlapiai

## Pagrindinis puslapis

3D Vilniaus maketas: `src/js/city3d.js` (WebGL 2, be paketų), duomenys iš OpenStreetMap –
`public/zemelapis/vilnius-3d.json`. Kameros atstumas – `CAMERA_DISTANCE`.

Kiekviename rajone 1–2 vietose lėtai įsižiebia ir prigęsta keli pastatai – žiburiai (`src/js/cityLights.js`).
Vietos parenkamos pagal sėklą, todėl visada tos pačios. Tai dekoracija, ne tikros veiklos. Sumažinus judesį
žiburiai šviečia nemirgėdami.

Naršyklė gali atimti WebGL kontekstą (pvz. persikrovus vaizdo tvarkyklei). Tada žemėlapis pasileidžia iš naujo:
kelis kartus po pauzės (`src/js/cityRetry.js`) ir kaskart, kai žmogus vėl atslenka iki jo.

## Mokinio žemėlapis (`/mokinys/zemelapis`)

- MapLibre GL: `src/js/cityMap.js`, puslapis – `src/js/studentMap.js`, stilius – `src/js/detailedMapStyle.js`.
- Plytelės `/zemelapis/plyteles/{z}/{x}/{y}.pbf` guli mūsų serveryje. Jas kartą per mėnesį sukuria
  `scripts/zemelapis.sh` GitHub Actions'e, Git'e jų nėra. Be plytelių (lokaliai) rodomas paprastesnis stilius iš
  `vilnius-3d.json`.
- Pastatus už miesto ribos išmetame kuriant plyteles (`scripts/pastatai-mieste.mjs`), o ne naršyklėje: MapLibre
  filtras `distance` prie ribos žemėlapį stabdydavo kelioms sekundėms. `metadata.json` pasako svetainei, kad
  plytelės jau paruoštos (`cityBuildings`) ir kada sukurtos (`builtAt`, įrašoma į plytelių adresą).
- Rodome tik Vilniaus miestą, ne rajoną. Už ribos (`public/zemelapis/vilniaus-ribos.json`, kuria
  `scripts/miesto-ribos.mjs`) piešiamos supaprastintos apylinkės (`src/js/mapSurroundings.js`). Atsidaro šiek
  tiek arčiau miesto centro (`showStartView`), o uždarius bilietą rodomas visas miestas (`showWholeCity`).
- Kiekviena veikla – bilietėlis (srities ikona, valandos, data). Paspaudus kamera priskrenda ir atsiranda bilietas su
  registracija. Arti esančios veiklos – bilietų juostelė: skaičius ir po bilietėlį kiekvienai sričiai; paspaudus ji
  suplyšta ir žemėlapis priartėja. Veiklas grupuoja MapLibre, HTML žymekliai su grupėmis sinchronizuojami (`syncMarkers`).
  Paties žymeklio `transform` nekeisk: jį naudoja MapLibre.
- Sričių filtrai viršuje – tokie pat bilietėliai: įjungus nusispalvina šaknelė su ikona. Filtrų ir žymeklių spalvos bendros
  (`.sm-cat-*`, prislopintos `--area-icon-*`), kad būtų aišku, kuri veikla kurios srities.
- Atsiradimo animaciją parenka `animateIn`: jau matyti bilietėliai (pvz. atidarius bilietą) iš naujo neanimuojami.
- Kol tikrų veiklų nėra, žemėlapis tuščias: pavyzdinių mokiniui nerodome.

## Veiklos vieta

- Organizacija pažymi tašką formoje (`src/js/placePicker.js`, tik mieste), saugoma `activities.lat` ir `lng`.
  Be taško veikla rodoma rajono viduryje (`DISTRICT_CENTERS` faile `src/js/cityData.js`).
- Įrašius adresą taškas padedamas pats: `src/js/geocode.js` iš naršyklės kviečia Nominatim (OpenStreetMap).
  Tai vienintelė išorinė paslauga, siunčiamas tik veiklos adresas. Per PHP neveiktų: iš Hostinger serverio
  Nominatim nepasiekiama.
