#!/usr/bin/env bash
# PHP API patikra: paleisk `npm run api` (ar php -S) ir duomenų bazę su migracijomis, tada:
#   bash tests/api.sh            (numatytas adresas http://localhost:8000)
# Tikrina /api/busena.php, CSRF apsaugą, registraciją bandomajame režime, klausimų siuntimą,
# prisijungimą, atsijungimą, slaptažodžio atkūrimą ir administratoriaus API.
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
ADMIN_EMAIL='admin-testas@pvz.lt'
ORG_EMAIL='org-testas@pvz.lt'
trap 'rm -f "$JAR" "$JAR2"; sql "DELETE FROM users WHERE email IN ('"'$EMAIL', '$ADMIN_EMAIL', '$ORG_EMAIL'"'); DELETE FROM login_attempts WHERE email IN ('"'$EMAIL', '$ADMIN_EMAIL'"');" || true' EXIT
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

# ---------- Administratorius ----------
echo "12. admin API: neprisijungęs -> 401, kita rolė -> 403"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR2" "$BASE/admin/apzvalga.php")
[ "$code" = 401 ] || fail "admin be prisijungimo: $code"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$BASE/admin/apzvalga.php")
[ "$code" = 403 ] || fail "admin kaip mokytojas: tikėtasi 403, gauta $code"
out=$(api admin/patvirtinti.php '{"type":"organization","id":1,"approve":true}')
[ "$(status "$out")" = 403 ] || fail "mokytojas patvirtino organizaciją: $out"

echo "13. admin mato apžvalgą ir tvirtina organizaciją"
hash=$(php -r 'echo password_hash("admin-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$ADMIN_EMAIL', '$ORG_EMAIL');
     INSERT INTO users (email, password_hash, role, first_name, last_name)
     VALUES ('$ADMIN_EMAIL', '$hash', 'admin', 'Ada', 'Admin'),
            ('$ORG_EMAIL', '$hash', 'organization', 'Olga', 'Org');
     INSERT INTO organizations (user_id, name, legal_code)
     SELECT id, 'Bandymų organizacija', '999999999' FROM users WHERE email = '$ORG_EMAIL';"
org_id=$(sql "SELECT o.id FROM organizations o JOIN users u ON u.id = o.user_id WHERE u.email = '$ORG_EMAIL';")
JAR3="$(mktemp)"
out=$(api prisijungti.php "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"admin-slaptazodis\"}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "admin prisijungimas: $out"
overview=$(curl -sf -b "$JAR3" "$BASE/admin/apzvalga.php") || fail "admin apžvalga nepasiekiama"
grep -q '"Bandymų organizacija"' <<<"$overview" || fail "apžvalgoje nėra organizacijos"
grep -q '"004_slaptazodzio_atkurimas"' <<<"$overview" || fail "apžvalgoje nėra migracijų"
grep -q 'password' <<<"$overview" && fail "apžvalgoje neturi būti slaptažodžių"
out=$(api admin/patvirtinti.php '{"type":"users","id":1,"approve":true}' "$JAR3")
[ "$(status "$out")" = 422 ] || fail "netinkamas tipas: $out"
out=$(api admin/patvirtinti.php "{\"type\":\"organization\",\"id\":$org_id,\"approve\":true}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "patvirtinimas: $out"
[ "$(sql "SELECT approved_at IS NOT NULL FROM organizations WHERE id = $org_id;")" = 1 ] || fail "organizacija nepatvirtinta"
out=$(api admin/patvirtinti.php "{\"type\":\"organization\",\"id\":$org_id,\"approve\":false}" "$JAR3")
[ "$(sql "SELECT approved_at IS NULL FROM organizations WHERE id = $org_id;")" = 1 ] || fail "patvirtinimas neatšauktas: $out"

echo "14. admin pažymi klausimą atsakytu"
q_id=$(sql "SELECT MAX(id) FROM questions;")
out=$(api admin/klausimas.php "{\"id\":$q_id,\"answered\":true}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "klausimas atsakytas: $out"
[ "$(sql "SELECT answered_at IS NOT NULL FROM questions WHERE id = $q_id;")" = 1 ] || fail "answered_at neįrašytas"
out=$(api admin/klausimas.php '{"id":999999,"answered":true}' "$JAR3")
[ "$(status "$out")" = 404 ] || fail "nežinomas klausimas: $out"

echo "15. admin trina vartotoją: mokytojas negali (403), savęs negalima (422), kitą – galima"
admin_id=$(sql "SELECT id FROM users WHERE email = '$ADMIN_EMAIL';")
org_user_id=$(sql "SELECT id FROM users WHERE email = '$ORG_EMAIL';")
out=$(api admin/trinti-vartotoja.php "{\"id\":$org_user_id}")
[ "$(status "$out")" = 403 ] || fail "mokytojas ištrynė vartotoją: $out"
out=$(api admin/trinti-vartotoja.php "{\"id\":$admin_id}" "$JAR3")
[ "$(status "$out")" = 422 ] || fail "admin ištrynė save: $out"
out=$(api admin/trinti-vartotoja.php "{\"id\":$org_user_id}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "trynimas: $out"
[ "$(sql "SELECT COUNT(*) FROM users WHERE id = $org_user_id;")" = 0 ] || fail "vartotojas neištrintas"
[ "$(sql "SELECT COUNT(*) FROM organizations WHERE id = $org_id;")" = 0 ] || fail "organizacija liko be paskyros"
out=$(api admin/trinti-vartotoja.php "{\"id\":$org_user_id}" "$JAR3")
[ "$(status "$out")" = 404 ] || fail "antras trynimas: $out"
rm -f "$JAR3"

echo "Viskas gerai."
