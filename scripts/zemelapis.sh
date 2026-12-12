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

# --download pats parsisiunčia Lietuvos duomenis ir vandens ribas į $WORK/data/sources.
java -Xmx5g -jar "$WORK/planetiler.jar" \
  --download --area=lithuania \
  --download_dir="$WORK/data/sources" --tmpdir="$WORK/tmp" \
  --bounds="$BOUNDS" \
  --maxzoom=15 \
  --building_merge_z13=false \
  --tile_compression=none \
  --output="$OUT?format=files" --force

echo "Plytelių: $(find "$OUT" -name '*.pbf' | wc -l), dydis: $(du -sh "$OUT" | cut -f1)"
