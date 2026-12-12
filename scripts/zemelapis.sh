#!/usr/bin/env bash
# Detalus Vilniaus žemėlapis: plytelės public/zemelapis/plyteles/{z}/{x}/{y}.pbf – pastatai su aukščiais,
# gatvės su pavadinimais, parkai, vanduo. Duomenys – OpenStreetMap, paruošti Protomaps (kasdien atnaujinamas
# viso pasaulio žemėlapis). Iš jo iškerpame tik Vilnių ir išskleidžiame į aplanką mūsų serveryje,
# todėl mokinių naršyklės kreipiasi tik į voluntis.lt.
#
# Plytelių daug, todėl jų nelaikome Git'e: jas sukuria GitHub Actions prieš įkeliant svetainę
# (deploy-hostinger.yml). Lokaliai: bash scripts/zemelapis.sh (reikia `pmtiles` programos, žr. žemiau).
# Be plytelių žemėlapis vis tiek veikia, tik paprastesnis (iš vilnius-3d.json).
set -euo pipefail

# Vilniaus ribos (tokios pat kaip VILNIUS_BOUNDS faile src/js/cityData.js): vakarai, pietūs, rytai, šiaurė
BOUNDS='24.95,54.56,25.50,54.84'
WORK="${ZEMELAPIS_WORK:-.zemelapis}" # darbinis aplankas, įrašytas į .gitignore
OUT='public/zemelapis/plyteles'
mkdir -p "$WORK"

# Naujausias Protomaps pasaulio žemėlapis, pvz. https://build.protomaps.com/20261211.pmtiles
BUILD=$(curl -fsSL https://build-metadata.protomaps.dev/builds.json | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const builds = JSON.parse(s).map((b) => b.key).filter((k) => /^\d{8}\.pmtiles$/.test(k)).sort();
    console.log(builds.at(-1));
  });')
echo "Žemėlapis: $BUILD"

# `pmtiles extract` parsisiunčia tik Vilniaus dalį (kelias dešimtis MB), ne visą pasaulį.
# Programą (go-pmtiles) įdiegia GitHub darbas; lokaliai: https://github.com/protomaps/go-pmtiles/releases
pmtiles extract "https://build.protomaps.com/$BUILD" "$WORK/vilnius.pmtiles" \
  --bbox="$BOUNDS" --maxzoom=15

rm -rf "$OUT"
node scripts/pmtiles-i-aplanka.mjs "$WORK/vilnius.pmtiles" "$OUT"
du -sh "$OUT"
