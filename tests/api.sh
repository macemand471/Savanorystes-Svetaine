#!/usr/bin/env bash
# PHP API patikra: paleisk `npm run api` (ar php -S) ir duomenų bazę su migracijomis, tada:
#   bash tests/api.sh            (numatytas adresas http://localhost:8000)
# Tikrina /api/busena.php, CSRF apsaugą, registraciją bandomajame režime, klausimų siuntimą,
# prisijungimą, atsijungimą ir slaptažodžio atkūrimą.
# Prisijungimo testams reikia tiesioginės prieigos prie bazės (MYSQL – komanda, kuri skaito SQL iš stdin):
#   MYSQL="docker exec -i db mariadb -uvoluntis -pvietinis voluntis" bash tests/api.sh
set -euo pipefail

MYSQL="${MYSQL:-mysql -h 127.0.0.1 -u voluntis -pvietinis voluntis}"
sql() { $MYSQL -N <<<"$1"; }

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

# ---------- Prisijungimas ----------
EMAIL='prisijungimas@pvz.lt'
JAR2="$(mktemp)"
trap 'rm -f "$JAR" "$JAR2"; sql "DELETE FROM users WHERE email = '"'$EMAIL'"'; DELETE FROM login_attempts WHERE email = '"'$EMAIL'"';" || true' EXIT
hash=$(php -r 'echo password_hash("senas-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email = '$EMAIL'; DELETE FROM login_attempts WHERE email = '$EMAIL';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
     VALUES ('$EMAIL', '$hash', 'teacher', 'Ona', 'Mokytoja');"

# Užklausa su nauju CSRF žetonu (po prisijungimo sesija keičiasi, todėl žetoną imame kas kartą).
api() { # api <failas> <json> [slapukų failas]
  local jar="${3:-$JAR}" tok
  tok=$(curl -sf -c "$jar" -b "$jar" "$BASE/csrf.php" | sed -E 's/.*"token":"([0-9a-f]+)".*/\1/')
  curl -s -w '\n%{http_code}' -c "$jar" -b "$jar" -X POST -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $tok" -d "$2" "$BASE/$1"
}
whoami() { curl -sf -c "${1:-$JAR}" -b "${1:-$JAR}" "$BASE/vartotojas.php"; }
status() { tail -n1 <<<"$1"; }

echo "6. be prisijungimo vartotojas.php -> user null"
whoami | grep -q '"user":null' || fail "tikėtasi user null"

echo "7. neteisingas slaptažodis -> 401, teisingas -> 200"
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"blogas-slaptazodis\"}")
[ "$(status "$out")" = 401 ] || fail "tikėtasi 401: $out"
out=$(api prisijungti.php '{"email":"nera@pvz.lt","password":"bet-koks-1"}')
[ "$(status "$out")" = 401 ] || fail "nežinomas el. paštas: tikėtasi 401: $out"
out=$(api prisijungti.php "{\"email\":\"PRISIJUNGIMAS@pvz.lt\",\"password\":\"senas-slaptazodis\"}")
[ "$(status "$out")" = 200 ] || fail "prisijungimas: $out"
whoami | grep -q '"firstName":"Ona"' || fail "po prisijungimo vartotojas.php nerodo vartotojo"
grep -q "$EMAIL" <<<"$(whoami)" && fail "vartotojas.php neturi rodyti el. pašto"

echo "8. atsijungti be CSRF -> 403, su CSRF -> 200"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" -X POST "$BASE/atsijungti.php")
[ "$code" = 403 ] || fail "atsijungimas be CSRF: $code"
out=$(api atsijungti.php '{}')
[ "$(status "$out")" = 200 ] || fail "atsijungimas: $out"
whoami | grep -q '"user":null' || fail "po atsijungimo vis dar prisijungęs"

echo "9. po 5 nesėkmingų bandymų -> 429 net su teisingu slaptažodžiu"
sql "DELETE FROM login_attempts WHERE email = '$EMAIL';"
for i in 1 2 3 4 5; do api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"blogas-$i-xx\"}" >/dev/null; done
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"senas-slaptazodis\"}")
[ "$(status "$out")" = 429 ] || fail "tikėtasi 429: $out"

echo "10. slaptažodžio atkūrimo prašymas: visada 200, nuoroda sukuriama tik esamam vartotojui"
api slaptazodis-pamirsau.php '{"email":"nera@pvz.lt"}' >/dev/null
out=$(api slaptazodis-pamirsau.php "{\"email\":\"$EMAIL\"}")
[ "$(status "$out")" = 200 ] || fail "pamiršau: $out"
rows=$(sql "SELECT COUNT(*) FROM password_resets r JOIN users u ON u.id = r.user_id WHERE u.email = '$EMAIL';")
[ "$rows" = 1 ] || fail "tikėtasi 1 atkūrimo nuorodos, yra $rows"

echo "11. naujas slaptažodis: neteisinga nuoroda -> 422, teisinga -> 200, antrą kartą -> 422"
# Kita sesija lieka prisijungusi seniu slaptažodžiu – po pakeitimo ji turi būti atjungta.
sql "DELETE FROM login_attempts WHERE email = '$EMAIL';"
api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"senas-slaptazodis\"}" "$JAR2" >/dev/null
whoami "$JAR2" | grep -q '"firstName":"Ona"' || fail "antra sesija neprisijungė"
token=$(php -r 'echo bin2hex(random_bytes(32));')
token_hash=$(php -r 'echo hash("sha256", $argv[1]);' "$token")
sql "INSERT INTO password_resets (user_id, token_hash, expires_at)
     SELECT id, '$token_hash', NOW() + INTERVAL 1 HOUR FROM users WHERE email = '$EMAIL';"
out=$(api slaptazodis-naujas.php "{\"token\":\"$(printf '0%.0s' {1..64})\",\"password\":\"naujas-slaptazodis\"}")
[ "$(status "$out")" = 422 ] || fail "neteisinga nuoroda: $out"
out=$(api slaptazodis-naujas.php "{\"token\":\"$token\",\"password\":\"naujas-slaptazodis\"}")
[ "$(status "$out")" = 200 ] || fail "naujas slaptažodis: $out"
out=$(api slaptazodis-naujas.php "{\"token\":\"$token\",\"password\":\"dar-kitas-slaptazodis\"}")
[ "$(status "$out")" = 422 ] || fail "nuoroda veikė antrą kartą: $out"
whoami "$JAR2" | grep -q '"user":null' || fail "sena sesija neatjungta pakeitus slaptažodį"
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"senas-slaptazodis\"}")
[ "$(status "$out")" = 401 ] || fail "senas slaptažodis vis dar tinka: $out"
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"naujas-slaptazodis\"}")
[ "$(status "$out")" = 200 ] || fail "naujas slaptažodis netinka: $out"
echo "Viskas gerai."
