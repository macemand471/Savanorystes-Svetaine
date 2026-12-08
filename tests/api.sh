#!/usr/bin/env bash
# PHP API patikra: paleisk `npm run api` (ar php -S) ir duomenų bazę su migracijomis, tada:
#   bash tests/api.sh            (numatytas adresas http://localhost:8000)
# Tikrina /api/busena.php, CSRF apsaugą, registraciją bandomajame režime ir klausimų siuntimą.
set -euo pipefail

BASE="${API_URL:-http://localhost:8000}/api"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
fail() { echo "KLAIDA: $1" >&2; exit 1; }

echo "1. /api/busena.php"
curl -sf "$BASE/busena.php" | grep -q '"ok":true' || fail "duomenų bazė nepasiekiama"

echo "2. registracija be CSRF žetono atmetama (403)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d '{}' "$BASE/registracija.php")
[ "$code" = 403 ] || fail "tikėtasi 403, gauta $code"

token=$(curl -sf -c "$JAR" -b "$JAR" "$BASE/csrf.php" | sed -E 's/.*"token":"([0-9a-f]+)".*/\1/')
[ -n "$token" ] || fail "negautas CSRF žetonas"
post() {
  curl -s -w '\n%{http_code}' -c "$JAR" -b "$JAR" -X POST -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $token" -d "$1" "$BASE/registracija.php"
}

echo "3. netinkami duomenys -> 422 su klaidomis"
out=$(post '{"role":"organization","email":"ne-pastas","password":"123","agree":false}')
[ "$(tail -n1 <<<"$out")" = 422 ] || fail "tikėtasi 422: $out"
grep -q '"code":"register.errorCode"' <<<"$out" || fail "nėra kodo klaidos: $out"

echo "4. visos 4 rolės registruojasi bandomajame režime"
for role in student teacher organization school; do
  body=$(printf '{"role":"%s","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"slaptazodis1","placeName":"Bandymų gimnazija","code":"123456789","agree":true}' "$role")
  out=$(post "$body")
  [ "$(tail -n1 <<<"$out")" = 200 ] || fail "$role: $out"
  grep -q '"test":true' <<<"$out" || fail "$role: ne bandomasis režimas: $out"
done
echo "5. klausimas: netinkami duomenys -> 422, teisingi -> 200, ketvirtas iš eilės -> 429"
ask() {
  curl -s -w '\n%{http_code}' -c "$JAR" -b "$JAR" -X POST -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $token" -d "$1" "$BASE/klausimas.php"
}
out=$(ask '{"email":"ne-pastas","message":"trumpa"}')
[ "$(tail -n1 <<<"$out")" = 422 ] || fail "klausimas: tikėtasi 422: $out"
for i in 1 2 3; do
  out=$(ask '{"email":"testas@pvz.lt","message":"Bandomasis klausimas"}')
  [ "$(tail -n1 <<<"$out")" = 200 ] || fail "klausimas $i: $out"
done
out=$(ask '{"email":"testas@pvz.lt","message":"Bandomasis klausimas"}')
[ "$(tail -n1 <<<"$out")" = 429 ] || fail "klausimas: tikėtasi 429: $out"
echo "Viskas gerai."
