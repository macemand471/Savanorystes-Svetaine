#!/usr/bin/env bash
# Detalus Vilniaus žemėlapis: iš OpenStreetMap (Geofabrik Lietuvos ištrauka) padaro failą
# plyteles public/zemelapis/plyteles/{z}/{x}/{y}.pbf – pastatai su aukščiais, gatvės su pavadinimais, parkai, vanduo.
# Plytelių daug, todėl jų nelaikome Git'e: jas sukuria GitHub Actions prieš įkeliant svetainę
# (deploy-hostinger.yml), o mokinio žemėlapis jas skaito iš voluntis.lt (be išorinių serverių).
#
# Reikia Java 25 (tokios reikia naujausiam Planetiler). Lokaliai: bash scripts/zemelapis.sh (parsisiunčia ~1,5 GB, užtrunka kelias minutes).
# Be jų žemėlapis vis tiek veikia, tik paprastesnis (iš vilnius-3d.json).
set -euo pipefail

# Vilniaus ribos (tokios pat kaip VILNIUS_BOUNDS faile src/js/cityData.js): vakarai, pietūs, rytai, šiaurė
BOUNDS='24.95,54.56,25.50,54.84'
WORK="${ZEMELAPIS_WORK:-.zemelapis}" # darbinis aplankas (atsisiųsti duomenys), įrašytas į .gitignore
OUT='public/zemelapis/plyteles' # aplankas su plytelėmis (be papildomų npm paketų naršyklėje)

mkdir -p "$WORK"
# Planetiler – atviro kodo įrankis, kuris iš OpenStreetMap padaro žemėlapio plyteles (OpenMapTiles schema).
if [ ! -f "$WORK/planetiler.jar" ]; then
  curl -fsSL -o "$WORK/planetiler.jar" \
    https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar
fi

# OpenStreetMap duomenys. Bandome kelis serverius iš eilės (jei vienas tuo metu neatsako).
OSM="$WORK/data/sources/osm.pbf"
mkdir -p "$WORK/data/sources"
# 1) Geofabrik Lietuvos ištrauka (greičiausia). 2) Jei nepasiekiama – tik Vilnius per Overpass API
#    (XML, kurį paverčiame .pbf su osmium; jį įdiegia GitHub darbas).
if [ ! -s "$OSM" ]; then
  echo 'Siunčiama iš Geofabrik'
  curl -fL --retry 2 --retry-all-errors --retry-delay 15 --connect-timeout 30 -o "$OSM" \
    https://download.geofabrik.de/europe/lithuania-latest.osm.pbf || rm -f "$OSM"
fi
if [ ! -s "$OSM" ]; then
  IFS=, read -r W S E N <<<"$BOUNDS"
  QUERY="[out:xml][timeout:1500][maxsize:4000000000];nwr($S,$W,$N,$E);(._;>;);out meta;"
  for api in https://overpass-api.de/api/interpreter https://overpass.kumi.systems/api/interpreter; do
    echo "Siunčiama iš $api"
    if curl -fL --retry 2 --retry-all-errors --retry-delay 30 --connect-timeout 30 --max-time 1800 \
      --data-urlencode "data=$QUERY" -o "$WORK/vilnius.osm" "$api"; then
      osmium cat "$WORK/vilnius.osm" -o "$OSM" --overwrite && break
    fi
    rm -f "$OSM"
  done
fi
test -s "$OSM" || { echo 'Nepavyko parsisiųsti OpenStreetMap duomenų'; exit 1; }

# --download parsisiunčia ir vandens ribas bei kitus pagalbinius duomenis į $WORK/data/sources.
java -Xmx5g -jar "$WORK/planetiler.jar" \
  --download --osm-path="$OSM" \
  --download_dir="$WORK/data/sources" --tmpdir="$WORK/tmp" \
  --bounds="$BOUNDS" \
  --maxzoom=15 \
  --building_merge_z13=false \
  --tile_compression=none \
  --output="$OUT?format=files" --force

echo "Plytelių: $(find "$OUT" -name '*.pbf' | wc -l), dydis: $(du -sh "$OUT" | cut -f1)"
