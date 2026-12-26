#!/usr/bin/env bash
# PHP API patikra: paleisk `npm run api` (ar php -S) ir duomenų bazę su migracijomis, tada:
#   bash tests/api.sh            (numatytas adresas http://localhost:8000)
# Tikrina /api/busena.php, CSRF apsaugą, registraciją bandomajame režime, klausimų siuntimą,
# prisijungimą, atsijungimą, slaptažodžio atkūrimą, administratoriaus API (ir būseną), klasių skelbimus, mokyklos erdvę, jos mokytojus ir automatinius laiškus (priminimus, įspėjimus prieš vasaros atostogas).
# Prisijungimo testams reikia tiesioginės prieigos prie bazės (MYSQL – komanda, kuri skaito SQL iš stdin):
#   MYSQL="docker exec -i db mariadb -uvoluntis -pvietinis voluntis" bash tests/api.sh
# Administratoriaus kodą testas perskaito iš PHP serverio žurnalo. Todėl config.php reikia 'mail_debug' => true, o
# serverio išvestį įrašyti į failą: npm run api > api.log 2>&1 (kitas failas – kintamasis API_LOG).
set -euo pipefail
export TZ=Europe/Vilnius # „šiandien“ testuose ir serveryje turi būti ta pati diena

MYSQL="${MYSQL:-mysql -h 127.0.0.1 -u voluntis -pvietinis voluntis}"
sql() { $MYSQL -N <<<"$1"; }

BASE="${API_URL:-http://localhost:8000}/api"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
fail() { echo "KLAIDA: $1" >&2; exit 1; }

# Ankstesnių paleidimų ribojimai (migracija 016) netrukdo: visi bandymai ateina iš to paties IP.
sql "DELETE FROM rate_limits;" 2>/dev/null || true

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
echo "3b. vardas su nuoroda ar skaičiais atmetamas (kad jo nebūtų galima įrašyti į tėvų laišką)"
out=$(post '{"role":"teacher","firstName":"www evil lt 123","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Gimnazija","agree":true}')
grep -q '"firstName":"register.errorFirstName"' <<<"$out" || fail "priimtas vardas su skaičiais: $out"

echo "3c. lengvai atspėjamas slaptažodis atmetamas"
for weak in 12345678 Slaptazodis1 aaaaaaaaa silpnas-testas; do
  out=$(post '{"role":"teacher","firstName":"Testas","lastName":"Testauskas","email":"silpnas-testas@pvz.lt","password":"'"$weak"'","placeName":"Gimnazija","agree":true}')
  grep -q '"password":"register.errorPasswordWeak"' <<<"$out" || fail "priimtas silpnas slaptažodis $weak: $out"
done

# Gimimo metai: vyresnis nei 14 m. ir jaunesnis (12 m.) mokinys.
OLDER=$(( $(date +%Y) - 16 ))
YOUNGER=$(( $(date +%Y) - 12 ))
echo "4. visos 4 rolės registruojasi bandomajame režime"
for role in student teacher organization school; do
  body=$(printf '{"role":"%s","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Bandymų gimnazija","code":"123456789","grade":"8","birthYear":"%s","agree":true}' "$role" "$OLDER")
  out=$(post "$body")
  [ "$(tail -n1 <<<"$out")" = 200 ] || fail "$role: $out"
  grep -q '"test":true' <<<"$out" || fail "$role: ne bandomasis režimas: $out"
  grep -q '"loggedIn":false' <<<"$out" || fail "$role: bandomajame režime prijungtas: $out"
done
echo "4b. mokinys: be klasės ir gimimo metų -> 422, jaunesniam reikia tėvų el. pašto"
out=$(post '{"role":"student","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Gimnazija","agree":true}')
[ "$(tail -n1 <<<"$out")" = 422 ] || fail "mokinys be klasės: $out"
grep -q '"grade":"register.errorGrade"' <<<"$out" || fail "nėra klasės klaidos: $out"
grep -q '"birthYear":"register.errorBirthYear"' <<<"$out" || fail "nėra gimimo metų klaidos: $out"
# Tais metais, kai sueina 14, reikia atsakyti, ar gimtadienis jau buvo.
out=$(post '{"role":"student","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Gimnazija","grade":8,"birthYear":'"$(( $(date +%Y) - 14 ))"',"agree":true}')
grep -q '"birthday":"register.errorBirthday"' <<<"$out" || fail "neklausta apie gimtadienį: $out"
out=$(post '{"role":"student","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Gimnazija","grade":6,"birthYear":'"$YOUNGER"',"parentEmail":"testas@pvz.lt","agree":true}')
grep -q '"parentEmail":"register.errorParentSame"' <<<"$out" || fail "tėvų el. paštas = savo: $out"
out=$(post '{"role":"student","firstName":"Testas","lastName":"Testauskas","email":"testas@pvz.lt","password":"bandymu-kodas-7","placeName":"Gimnazija","grade":6,"birthYear":'"$YOUNGER"',"parentEmail":"tevai@pvz.lt","agree":true}')
[ "$(tail -n1 <<<"$out")" = 200 ] || fail "jaunesnio mokinio registracija: $out"
grep -q '"parentPending":true' <<<"$out" || fail "nėra parentPending: $out"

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
trap 'rm -f "$JAR" "$JAR2"; sql "DELETE FROM users WHERE email IN ('"'$EMAIL', '$ADMIN_EMAIL', '$ORG_EMAIL', 'admin-antras@pvz.lt'"'); DELETE FROM login_attempts WHERE email IN ('"'$EMAIL', '$ADMIN_EMAIL'"');" || true' EXIT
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

API_LOG="${API_LOG:-api.log}"
# Paskutinis administratoriui „išsiųstas“ kodas (mail_debug laišką įrašo į serverio žurnalą).
last_code() { grep -a -oE 'prisijungimo kodas: [0-9]{6}' "$API_LOG" | tail -n1 | grep -oE '[0-9]{6}'; }
# Prijungia administratorių abiem žingsniais: slaptažodis ir kodas iš laiško.
admin_login() { # admin_login <el. paštas> <slaptažodis> <slapukų failas>
  local out
  out=$(api prisijungti.php "{\"email\":\"$1\",\"password\":\"$2\"}" "$3")
  grep -q '"codeRequired":true' <<<"$out" || fail "administratoriui neišsiųstas kodas: $out"
  out=$(api prisijungti-kodas.php "{\"code\":\"$(last_code)\"}" "$3")
  [ "$(status "$out")" = 200 ] || fail "administratoriaus kodas nepriimtas: $out"
}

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

echo "8b. neveiklumo terminas: po 2 val. atjungia, savaiminė patikra (?tyliai=1) jo nepratęsia"
# Paskutinio veiksmo laiką pakeičiame pačiame sesijos faile (PHP serveris veikia tame pačiame kompiuteryje).
SESSIONS="$(php -r 'echo session_save_path() ?: sys_get_temp_dir();')"
session_file() { echo "$SESSIONS/sess_$(awk '$6 == "voluntis" { print $7 }' "$JAR")"; }
idle_for() { sed -i -E "s/seen\|i:[0-9]+/seen|i:$(( $(date +%s) - $1 ))/" "$(session_file)"; }
seen() { grep -oE 'seen\|i:[0-9]+' "$(session_file)" | cut -d: -f2; }
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"senas-slaptazodis\"}")
[ "$(status "$out")" = 200 ] || fail "prisijungimas prieš neveiklumo testą: $out"
idle_for 7000
before=$(seen)
curl -sf -b "$JAR" "$BASE/vartotojas.php?tyliai=1" | grep -q '"firstName":"Ona"' || fail "atjungė per anksti"
[ "$(seen)" = "$before" ] || fail "savaiminė patikra pratęsė terminą"
whoami | grep -q '"firstName":"Ona"' || fail "atjungė per anksti"
[ "$(seen)" -gt "$before" ] || fail "vartotojo užklausa nepratęsė termino"
idle_for 7201
whoami | grep -q '"user":null' || fail "po 2 val. neveiklumo vis dar prisijungęs"

echo "9. po 5 nesėkmingų bandymų iš to paties tinklo -> 429 net su teisingu slaptažodžiu"
sql "DELETE FROM login_attempts WHERE email = '$EMAIL';"
for i in 1 2 3 4 5; do api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"blogas-$i-xx\"}" >/dev/null; done
out=$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"senas-slaptazodis\"}")
[ "$(status "$out")" = 429 ] || fail "tikėtasi 429: $out"

echo "9b. daug vienu metu išsiųstų spėjimų ribos neapeina: slaptažodis patikrinamas ne daugiau kaip 5 kartus"
sql "DELETE FROM login_attempts;"
PAR="$(mktemp -d)"
pids=()
for i in $(seq 1 15); do curl -s -c "$PAR/$i" "$BASE/csrf.php" >"$PAR/$i.json"; done
for i in $(seq 1 15); do
  curl -s -o /dev/null -w '%{http_code}\n' -b "$PAR/$i" -X POST -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $(sed -E 's/.*"token":"([0-9a-f]+)".*/\1/' "$PAR/$i.json")" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"spejimas-$i\"}" "$BASE/prisijungti.php" >"$PAR/$i.code" &
  pids+=($!)
done
wait "${pids[@]}"
checked=$(cat "$PAR"/*.code | grep -c 401)
[ "$checked" -le 5 ] || fail "vienu metu patikrinta slaptažodžių: $checked"
rm -rf "$PAR"
sql "DELETE FROM login_attempts;"

echo "9c. IPv6: visi to paties /64 bloko adresai skaičiuojami kaip vienas"
php -r 'require "public/api/_lib/auth.php";
  $ip = function (string $a) { $_SERVER["REMOTE_ADDR"] = $a; return client_ip(); };
  exit($ip("2001:db8:1:2:3::4") === $ip("2001:db8:1:2:ffff::9") && $ip("2001:db8:1:3::4") !== $ip("2001:db8:1:2::4")
    && $ip("10.0.0.1") !== $ip("10.0.0.2") && $ip("::ffff:10.0.0.1") !== $ip("::ffff:10.0.0.2") ? 0 : 1);' ||
  fail "client_ip() blogai apdoroja IPv6"

# Kiti tinklai: bandymus įrašome tiesiai į bazę, nes visos testo užklausos ateina iš to paties IP.
fails() { # fails <el. paštas> <kiek> <tinklo pradžia, pvz. 10.1.0.>: po vieną bandymą iš skirtingų IP
  sql "INSERT INTO login_attempts (email, ip) SELECT '$1', INET6_ATON(CONCAT('$3', seq)) FROM seq_1_to_$2;"
}
login() { status "$(api prisijungti.php "{\"email\":\"$EMAIL\",\"password\":\"$1\"}")"; }
alerts() {
  sql "SELECT COUNT(*) FROM email_queue q JOIN users u ON u.id = q.user_id
       WHERE u.email = '$EMAIL' AND q.dedupe_key LIKE 'login-guessing:%';"
}

echo "9d. svetimame tinkle užblokuota paskyra savininkui veikia, o jo prisijungimas svetimų bandymų neištrina"
sql "INSERT INTO login_attempts (email, ip) SELECT '$EMAIL', INET6_ATON('10.1.0.1') FROM seq_1_to_5;"
[ "$(login blogas-slaptazodis)" = 401 ] || fail "savininkas užblokuotas dėl kito tinklo"
[ "$(login senas-slaptazodis)" = 200 ] || fail "savininkas neprisijungė"
left=$(sql "SELECT COUNT(*) FROM login_attempts WHERE email = '$EMAIL';")
[ "$left" = 5 ] || fail "po prisijungimo liko bandymų: $left (tikėtasi 5 iš kito tinklo)"
[ "$(alerts)" = 0 ] || fail "įspėjimas išsiųstas per anksti"

echo "9e. spėliojama iš daug tinklų: lieka 2 bandymai tinklui, savininkas gauna vieną laišką"
sql "DELETE FROM login_attempts;"
fails "$EMAIL" 20 10.1.0.
[ "$(login blogas-1-xx)" = 401 ] || fail "pirmas bandymas neleistas"
[ "$(login blogas-2-xx)" = 401 ] || fail "antras bandymas neleistas"
[ "$(login senas-slaptazodis)" = 429 ] || fail "trečias bandymas leistas"
sleep 1 # laiškas įrašomas jau po atsakymo
[ "$(alerts)" = 1 ] || fail "įspėjimų savininkui: $(alerts) (tikėtasi 1)"
sql "DELETE FROM login_attempts;"
fails "$EMAIL" 20 10.1.0.
[ "$(login senas-slaptazodis)" = 200 ] || fail "savininkas neprisijungė, kol paskyra spėliojama"

echo "9f. kraštutinės ribos: 100 klaidų paskyrai, 60 klaidų iš vieno tinklo"
sql "DELETE FROM login_attempts;"
fails "$EMAIL" 100 10.1.0.
[ "$(login senas-slaptazodis)" = 429 ] || fail "paskyros riba neveikia"
sql "DELETE FROM login_attempts;"
# Testo IP (127.0.0.1 arba ::1) paimame iš tikro bandymo.
login blogas-slaptazodis >/dev/null
sql "INSERT INTO login_attempts (email, ip)
     SELECT CONCAT('kitas', seq, '@pvz.lt'), a.ip FROM seq_1_to_59, (SELECT ip FROM login_attempts LIMIT 1) a;"
[ "$(login senas-slaptazodis)" = 429 ] || fail "tinklo riba neveikia"
sql "DELETE FROM login_attempts;"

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
[ -f "$API_LOG" ] || fail "nėra serverio žurnalo $API_LOG (žr. šio failo pradžią)"
ADMIN_LOGIN="{\"email\":\"$ADMIN_EMAIL\",\"password\":\"admin-slaptazodis\"}"
out=$(api prisijungti.php "$ADMIN_LOGIN" "$JAR3")
grep -q '"codeRequired":true' <<<"$out" || fail "administratoriui neišsiųstas kodas: $out"
grep -q '"user"' <<<"$out" && fail "administratorius prijungtas be kodo: $out"
whoami "$JAR3" | grep -q '"user":null' || fail "administratorius prijungtas be kodo"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR3" "$BASE/admin/apzvalga.php")
[ "$code" = 401 ] || fail "admin apžvalga be kodo: $code"

echo "13-1. kodas: netinkamas -> 422, kitoje naršyklėje netinka, po 5 klaidų nebegalioja, tinka vieną kartą"
right=$(last_code)
wrong=$(printf '%06d' $(( (10#$right + 1) % 1000000 )))
out=$(api prisijungti-kodas.php '{"code":"12ab"}' "$JAR3")
[ "$(status "$out")" = 422 ] || fail "netinkamas kodas: $out"
JARK="$(mktemp)"
out=$(api prisijungti-kodas.php "{\"code\":\"$right\"}" "$JARK")
[ "$(status "$out")" = 401 ] || fail "kodas tiko kitoje naršyklėje: $out"
for i in 1 2 3 4 5; do
  out=$(api prisijungti-kodas.php "{\"code\":\"$wrong\"}" "$JAR3")
  grep -q 'login.errorCodeWrong' <<<"$out" || fail "neteisingas kodas $i: $out"
done
out=$(api prisijungti-kodas.php "{\"code\":\"$right\"}" "$JAR3")
grep -q 'login.errorCodeExpired' <<<"$out" || fail "kodas tiko po 5 klaidų: $out"
admin_login "$ADMIN_EMAIL" admin-slaptazodis "$JAR3"
out=$(api prisijungti-kodas.php "{\"code\":\"$(last_code)\"}" "$JAR3")
[ "$(status "$out")" = 401 ] || fail "kodas tiko antrą kartą: $out"

echo "13-2. pakeitus slaptažodį laukiantis kodas nebetinka; daugiau kaip 10 kodų per valandą nesiunčiame"
api prisijungti.php "$ADMIN_LOGIN" "$JARK" >/dev/null
sql "UPDATE users SET password_hash = CONCAT(password_hash, 'x') WHERE email = '$ADMIN_EMAIL';"
out=$(api prisijungti-kodas.php "{\"code\":\"$(last_code)\"}" "$JARK")
[ "$(status "$out")" = 401 ] || fail "kodas tiko pakeitus slaptažodį: $out"
sql "UPDATE users SET password_hash = '$hash' WHERE email = '$ADMIN_EMAIL';
     DELETE FROM rate_limits WHERE bucket LIKE 'admin-code:%';"
for i in $(seq 1 10); do
  out=$(api prisijungti.php "$ADMIN_LOGIN" "$JARK")
  [ "$(status "$out")" = 200 ] || fail "kodas $i: $out"
done
out=$(api prisijungti.php "$ADMIN_LOGIN" "$JARK")
[ "$(status "$out")" = 429 ] || fail "išsiųsta daugiau kaip 10 kodų: $out"
sql "DELETE FROM rate_limits WHERE bucket LIKE 'admin-code:%';"
rm -f "$JARK"
overview=$(curl -sf -b "$JAR3" "$BASE/admin/apzvalga.php") || fail "admin apžvalga nepasiekiama"
grep -q '"Bandymų organizacija"' <<<"$overview" && fail "rodomas prašymas be patvirtinto el. pašto"
grep -q '"004_slaptazodzio_atkurimas"' <<<"$overview" || fail "apžvalgoje nėra migracijų"
grep -q 'password' <<<"$overview" && fail "apžvalgoje neturi būti slaptažodžių"
echo "13a. admin būsena: tik administratoriui; cron, laiškų eilė ir klaidos be el. pašto adresų"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$BASE/admin/busena.php")
[ "$code" = 403 ] || fail "būsena kaip mokytojas: tikėtasi 403, gauta $code"
status_out=$(curl -sf -b "$JAR3" "$BASE/admin/busena.php") || fail "būsena nepasiekiama"
grep -q '"ok":true' <<<"$status_out" || fail "būsena: $status_out"
grep -q '"cron":{' <<<"$status_out" || fail "būsenoje nėra cron: $status_out"
grep -q '"mail":{' <<<"$status_out" || fail "būsenoje nėra laiškų eilės: $status_out"
grep -q '@' <<<"$status_out" && fail "būsenoje neturi būti el. pašto adresų: $status_out"
out=$(api admin/patvirtinti.php '{"type":"users","id":1,"approve":true}' "$JAR3")
[ "$(status "$out")" = 422 ] || fail "netinkamas tipas: $out"
out=$(api admin/patvirtinti.php "{\"type\":\"organization\",\"id\":$org_id,\"approve\":true}" "$JAR3")
[ "$(status "$out")" = 409 ] || fail "admin patvirtino organizaciją be patvirtinto el. pašto: $out"
sql "UPDATE users SET email_verified_at = NOW() WHERE email = '$ORG_EMAIL';"
overview=$(curl -sf -b "$JAR3" "$BASE/admin/apzvalga.php")
grep -q '"Bandymų organizacija"' <<<"$overview" || fail "apžvalgoje nėra organizacijos"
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

echo "14b. admin trina klausimą; trinti galima tik atmestą organizaciją"
out=$(api admin/trinti-klausima.php "{\"id\":$q_id}")
[ "$(status "$out")" = 403 ] || fail "mokytojas ištrynė klausimą: $out"
out=$(api admin/trinti-klausima.php "{\"id\":$q_id}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "klausimo trynimas: $out"
[ "$(sql "SELECT COUNT(*) FROM questions WHERE id = $q_id;")" = 0 ] || fail "klausimas neištrintas"
out=$(api admin/trinti-klausima.php "{\"id\":$q_id}" "$JAR3")
[ "$(status "$out")" = 404 ] || fail "antras klausimo trynimas: $out"
out=$(api admin/trinti-atmesta.php "{\"type\":\"organization\",\"id\":$org_id}" "$JAR3")
[ "$(status "$out")" = 409 ] || fail "ištrinta neatmesta organizacija: $out"
out=$(api admin/trinti-atmesta.php "{\"type\":\"users\",\"id\":$org_id}" "$JAR3")
[ "$(status "$out")" = 422 ] || fail "netinkamas tipas: $out"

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
echo "15a. kito administratoriaus ištrinti negali eilinis adminas, gali tik vyriausiasis"
ADMIN2_EMAIL='admin-antras@pvz.lt'
sql "DELETE FROM users WHERE email = '$ADMIN2_EMAIL';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
     VALUES ('$ADMIN2_EMAIL', '$hash', 'admin', 'Antanas', 'Admin');"
admin2_id=$(sql "SELECT id FROM users WHERE email = '$ADMIN2_EMAIL';")
JAR4="$(mktemp)"
admin_login "$ADMIN2_EMAIL" admin-slaptazodis "$JAR4"
curl -sf -b "$JAR4" "$BASE/admin/apzvalga.php" | grep -q '"canDeleteAdmins":false' ||
  fail "eiliniam adminui siūloma trinti administratorius"
out=$(api admin/trinti-vartotoja.php "{\"id\":$admin_id}" "$JAR4")
[ "$(status "$out")" = 403 ] || fail "eilinis adminas ištrynė kitą administratorių: $out"
[ "$(sql "SELECT COUNT(*) FROM users WHERE id = $admin_id;")" = 1 ] || fail "administratorius ištrintas"
rm -f "$JAR4"
# Vyriausiasis – tas, kurio el. paštas config.php 'super_admin_email' (CI: admin-testas@pvz.lt).
if curl -sf -b "$JAR3" "$BASE/admin/apzvalga.php" | grep -q '"canDeleteAdmins":true'; then
  out=$(api admin/trinti-vartotoja.php "{\"id\":$admin2_id}" "$JAR3")
  [ "$(status "$out")" = 200 ] || fail "vyriausiasis neištrynė administratoriaus: $out"
  [ "$(sql "SELECT COUNT(*) FROM users WHERE id = $admin2_id;")" = 0 ] || fail "administratorius neištrintas"
else
  echo "   (config.php nėra 'super_admin_email' => '$ADMIN_EMAIL', vyriausiojo patikra praleista)"
  sql "DELETE FROM users WHERE id = $admin2_id;"
fi
# Atmesta organizacija ištrinama kartu su paskyra.
sql "INSERT INTO users (email, password_hash, role, first_name, last_name)
     VALUES ('$ORG_EMAIL', '$hash', 'organization', 'Olga', 'Org');
     INSERT INTO organizations (user_id, name, legal_code, rejected_at, rejection_reason)
     SELECT id, 'Atmesta organizacija', '999999998', NOW(), 'Bandymas' FROM users WHERE email = '$ORG_EMAIL';"
org_id=$(sql "SELECT o.id FROM organizations o JOIN users u ON u.id = o.user_id WHERE u.email = '$ORG_EMAIL';")
out=$(api admin/trinti-atmesta.php "{\"type\":\"organization\",\"id\":$org_id}")
[ "$(status "$out")" = 403 ] || fail "mokytojas ištrynė atmestą organizaciją: $out"
out=$(api admin/trinti-atmesta.php "{\"type\":\"organization\",\"id\":$org_id}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "atmestos organizacijos trynimas: $out"
[ "$(sql "SELECT COUNT(*) FROM users WHERE email = '$ORG_EMAIL';")" = 0 ] || fail "atmestos organizacijos paskyra liko"
out=$(api admin/trinti-atmesta.php "{\"type\":\"organization\",\"id\":$org_id}" "$JAR3")
[ "$(status "$out")" = 404 ] || fail "antras atmestos trynimas: $out"
# Atmesta organizacija, susieta su admino paskyra: organizacija dingsta, admino paskyra lieka.
sql "INSERT INTO organizations (user_id, name, legal_code, rejected_at, rejection_reason)
     SELECT id, 'Admino bandymas', '999999997', NOW(), 'Bandymas' FROM users WHERE email = '$ADMIN_EMAIL';"
org_id=$(sql "SELECT id FROM organizations WHERE legal_code = '999999997';")
out=$(api admin/trinti-atmesta.php "{\"type\":\"organization\",\"id\":$org_id}" "$JAR3")
[ "$(status "$out")" = 200 ] || fail "admino atmestos organizacijos trynimas: $out"
[ "$(sql "SELECT COUNT(*) FROM organizations WHERE id = $org_id;")" = 0 ] || fail "admino atmesta organizacija liko"
[ "$(sql "SELECT COUNT(*) FROM users WHERE email = '$ADMIN_EMAIL';")" = 1 ] || fail "ištrinta admino paskyra"
rm -f "$JAR3"

echo "16. veiklos: organizacija kuria savo veiklas, viešai matomos tik patvirtintos organizacijos"
VEIKLA_EMAIL='veiklos-org@pvz.lt'
KITA_EMAIL='kita-org@pvz.lt'
JAR4="$(mktemp)"
JAR5="$(mktemp)"
hash=$(php -r 'echo password_hash("org-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$VEIKLA_EMAIL', '$KITA_EMAIL');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$VEIKLA_EMAIL', '$hash', 'organization', 'Ona', 'Organizatorė'),
       ('$KITA_EMAIL', '$hash', 'organization', 'Jonas', 'Kitas');
     INSERT INTO organizations (user_id, name, legal_code)
     SELECT id, IF(email = '$KITA_EMAIL', 'Kita NVO', 'Bandymų NVO'),
            IF(email = '$KITA_EMAIL', '987654322', '987654321')
     FROM users WHERE email IN ('$VEIKLA_EMAIL', '$KITA_EMAIL');"
out=$(api organizacija/veikla.php '{"action":"create"}' "$JAR5")
[ "$(status "$out")" = 401 ] || fail "neprisijungęs kūrė veiklą: $out"
out=$(api prisijungti.php "{\"email\":\"$VEIKLA_EMAIL\",\"password\":\"org-slaptazodis\"}" "$JAR4")
[ "$(status "$out")" = 200 ] || fail "organizacija neprisijungė: $out"
out=$(api organizacija/veikla.php '{"action":"create","title":"x","date":"2000-01-01"}' "$JAR4")
[ "$(status "$out")" = 422 ] || fail "netinkama veikla priimta: $out"
grep -q '"date":"orgs.errorDate"' <<<"$out" || fail "nėra datos klaidos: $out"
future=$(date -d '+30 days' +%F)
veikla='"title":"Šunų vedžiojimas","category":"animals","district":"antakalnis","address":"Antakalnio g. 1","date":"'$future'","time":"10:00","spots":8,"hours":2.5,"description":"Vedžiosime prieglaudos šunis parke."'
out=$(api organizacija/veikla.php "{\"action\":\"create\",\"draft\":false,$veikla}" "$JAR4")
[ "$(status "$out")" = 200 ] || fail "veikla nesukurta: $out"
veikla_id=$(head -n1 <<<"$out" | sed -E 's/.*"activity":\{"id":([0-9]+).*/\1/')
curl -sf "$BASE/organizacija/veiklos.php" -b "$JAR4" | grep -q "Šunų vedžiojimas" || fail "organizacija nemato savo veiklos"
curl -sf "$BASE/veiklos.php" | grep -q "Šunų vedžiojimas" && fail "nepatvirtintos organizacijos veikla matoma viešai"
sql "UPDATE organizations SET approved_at = NOW() WHERE name = 'Bandymų NVO';"
curl -sf "$BASE/veiklos.php" | grep -q '"organization":"Bandymų NVO"' || fail "patvirtintos organizacijos veiklos nėra viešai"
out=$(api organizacija/veikla.php "{\"action\":\"cancel\",\"id\":$veikla_id}" "$JAR4")
[ "$(status "$out")" = 200 ] || fail "atšaukimas: $out"
curl -sf "$BASE/veiklos.php" | grep -q "Šunų vedžiojimas" && fail "atšaukta veikla matoma viešai"
out=$(api organizacija/veikla.php "{\"action\":\"delete\",\"id\":$veikla_id}" "$JAR4")
[ "$(sql "SELECT COUNT(*) FROM activities WHERE id = $veikla_id;")" = 1 ] || fail "paskelbta veikla ištrinta"
# Kita organizacija svetimos veiklos nei mato, nei keičia (404).
api prisijungti.php "{\"email\":\"$KITA_EMAIL\",\"password\":\"org-slaptazodis\"}" "$JAR5" >/dev/null
curl -sf "$BASE/organizacija/veiklos.php" -b "$JAR5" | grep -q "Šunų vedžiojimas" && fail "kita organizacija mato svetimą veiklą"
out=$(api organizacija/veikla.php "{\"action\":\"restore\",\"id\":$veikla_id}" "$JAR5")
[ "$(status "$out")" = 404 ] || fail "kita organizacija keitė svetimą veiklą: $out"
sql "DELETE FROM users WHERE email IN ('$VEIKLA_EMAIL', '$KITA_EMAIL');"
[ "$(sql "SELECT COUNT(*) FROM activities WHERE id = $veikla_id;")" = 0 ] || fail "veikla liko be organizacijos"
rm -f "$JAR4" "$JAR5"

echo "17. valandos: tik patvirtinta organizacija tvirtina savo įvykusių veiklų dalyvius"
HOURS_EMAIL='valandos-org@pvz.lt'
SVETIMA_EMAIL='svetima-org@pvz.lt'
MOKINYS_EMAIL='valandos-mokinys@pvz.lt'
JAR6="$(mktemp)"
JAR7="$(mktemp)"
hash=$(php -r 'echo password_hash("org-slaptazodis", PASSWORD_DEFAULT);')
past=$(date -d '-3 days' +%F)
future=$(date -d '+10 days' +%F)
# Bandymų duomenys tik vietinėje / CI bazėje: organizacija, kita organizacija, mokinys ir dvi veiklos.
sql "DELETE FROM users WHERE email IN ('$HOURS_EMAIL', '$SVETIMA_EMAIL', '$MOKINYS_EMAIL');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$HOURS_EMAIL', '$hash', 'organization', 'Vida', 'Valandaitė'),
       ('$SVETIMA_EMAIL', '$hash', 'organization', 'Sigitas', 'Svetimas'),
       ('$MOKINYS_EMAIL', '$hash', 'student', 'Mokinė', 'Bandomoji');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
     SELECT id, IF(email = '$HOURS_EMAIL', 'Valandų NVO', 'Svetima NVO'),
            IF(email = '$HOURS_EMAIL', '987654331', '987654332'), NOW()
     FROM users WHERE email IN ('$HOURS_EMAIL', '$SVETIMA_EMAIL');
     INSERT INTO activities (organization_id, title, category, district, address, activity_date,
                             start_time, spots, hours, description, status)
     SELECT o.id, IF(d = '$past', 'Įvykusi veikla', 'Būsima veikla'), 'animals', 'antakalnis',
            'Antakalnio g. 1', d, '10:00', 5, 2.5, 'Bandymų veikla.', 'published'
     FROM organizations o JOIN users u ON u.id = o.user_id
     JOIN (SELECT '$past' AS d UNION SELECT '$future') dates
     WHERE u.email = '$HOURS_EMAIL';
     INSERT INTO activity_registrations (activity_id, student_id)
     SELECT a.id, u.id FROM activities a JOIN users u ON u.email = '$MOKINYS_EMAIL'
     WHERE a.title IN ('Įvykusi veikla', 'Būsima veikla');"
past_id=$(sql "SELECT id FROM activities WHERE title = 'Įvykusi veikla';")
past_reg=$(sql "SELECT r.id FROM activity_registrations r JOIN activities a ON a.id = r.activity_id WHERE a.title = 'Įvykusi veikla';")
future_reg=$(sql "SELECT r.id FROM activity_registrations r JOIN activities a ON a.id = r.activity_id WHERE a.title = 'Būsima veikla';")
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$past_reg}" "$JAR6")
[ "$(status "$out")" = 401 ] || fail "neprisijungęs tvirtino valandas: $out"
api prisijungti.php "{\"email\":\"$HOURS_EMAIL\",\"password\":\"org-slaptazodis\"}" "$JAR6" >/dev/null
list=$(curl -sf "$BASE/organizacija/valandos.php" -b "$JAR6") || fail "valandų sąrašas nepasiekiamas"
grep -q '"name":"Mokinė Bandomoji"' <<<"$list" || fail "nėra dalyvio: $list"
grep -q 'Būsima veikla' <<<"$list" && fail "sąraše būsima veikla: $list"
grep -q '@pvz.lt' <<<"$list" && fail "sąraše matyti el. paštai"
# Vienos veiklos puslapis: būsimos veiklos dalyviai matomi, bet tvirtinti dar negalima.
future_id=$(sql "SELECT id FROM activities WHERE title = 'Būsima veikla';")
people=$(curl -sf "$BASE/organizacija/dalyviai.php?id=$future_id" -b "$JAR6") || fail "veiklos dalyviai nepasiekiami"
grep -q '"name":"Mokinė Bandomoji"' <<<"$people" && grep -q '"canDecide":false' <<<"$people" || fail "būsimos veiklos dalyviai: $people"
grep -q '@pvz.lt\|student_id\|birth_year\|parent' <<<"$people" && fail "prie veiklos dalyvių matyti kontaktai: $people"
curl -sf "$BASE/organizacija/dalyviai.php?id=$past_id" -b "$JAR6" | grep -q '"canDecide":true' || fail "įvykusios veiklos tvirtinti negalima"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/organizacija/dalyviai.php?id=$past_id")" = 401 ] || fail "neprisijungęs mato veiklos dalyvius"
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$future_reg}" "$JAR6")
[ "$(status "$out")" = 409 ] && grep -q rulesRequired <<<"$out" || fail "tvirtina nesutikusi su taisyklėmis: $out"
out=$(api organizacija/valanda.php "{\"action\":\"confirmAll\",\"activityId\":$past_id}" "$JAR6")
[ "$(status "$out")" = 409 ] || fail "patvirtino visus nesutikusi su taisyklėmis: $out"
grep -q '"needsRules":true' <<<"$list" || fail "sąraše nėra needsRules: $list"
out=$(api organizacija/taisykles.php '{"accept":false}' "$JAR6")
[ "$(status "$out")" = 422 ] || fail "taisyklės priimtos be sutikimo: $out"
out=$(api organizacija/taisykles.php '{"accept":true}' "$JAR6")
[ "$(status "$out")" = 200 ] || fail "sutikimas su taisyklėmis neįrašytas: $out"
[ "$(sql "SELECT COUNT(*) FROM organizations WHERE rules_accepted_at IS NOT NULL AND name IN ('Valandų NVO', 'Svetima NVO');")" = 1 ] || fail "sutikimas įrašytas ne vienai organizacijai"
curl -sf "$BASE/organizacija/valandos.php" -b "$JAR6" | grep -q '"needsRules":false' || fail "po sutikimo vis dar prašoma taisyklių"
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$future_reg}" "$JAR6")
[ "$(status "$out")" = 404 ] || fail "patvirtintos būsimos veiklos valandos: $out"
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$past_reg}" "$JAR6")
[ "$(status "$out")" = 200 ] || fail "patvirtinimas: $out"
[ "$(sql "SELECT CONCAT(status, ' ', hours) FROM activity_registrations WHERE id = $past_reg;")" = "confirmed 2.5" ] || fail "valandos neįrašytos"
curl -sf "$BASE/organizacija/valandos.php" -b "$JAR6" | grep -q '"by":"Vida Valandaitė"' || fail "nematyti, kas patvirtino"
out=$(api organizacija/valanda.php "{\"action\":\"undo\",\"id\":$past_reg}" "$JAR6")
[ "$(sql "SELECT status FROM activity_registrations WHERE id = $past_reg;")" = registered ] || fail "atšaukimas: $out"
out=$(api organizacija/valanda.php "{\"action\":\"confirmAll\",\"activityId\":$past_id}" "$JAR6")
[ "$(sql "SELECT status FROM activity_registrations WHERE id = $past_reg;")" = confirmed ] || fail "patvirtinti visus: $out"
history=$(sql "SELECT GROUP_CONCAT(action ORDER BY id) FROM hours_history WHERE registration_id = $past_reg;")
[ "$history" = "confirmed,undone,confirmed" ] || fail "neteisinga valandų istorija: $history"
# Kol migracija 023 nepaleista, tvirtinti galima kaip anksčiau (be sutikimo ir istorijos).
sql "UPDATE organizations SET rules_accepted_at = NULL WHERE name = 'Valandų NVO';
     DELETE FROM migrations WHERE name = '023_tvirtinimo_taisykles';"
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$past_reg}" "$JAR6")
sql "INSERT INTO migrations (name) VALUES ('023_tvirtinimo_taisykles');"
[ "$(status "$out")" = 200 ] || fail "be migracijos 023 nepatvirtina: $out"
# Svetima organizacija negali keisti šių registracijų, nepatvirtinta organizacija – nieko.
api prisijungti.php "{\"email\":\"$SVETIMA_EMAIL\",\"password\":\"org-slaptazodis\"}" "$JAR7" >/dev/null
out=$(api organizacija/valanda.php "{\"action\":\"reject\",\"id\":$past_reg}" "$JAR7")
[ "$(status "$out")" = 404 ] || fail "svetima organizacija keitė valandas: $out"
curl -sf "$BASE/organizacija/valandos.php" -b "$JAR7" | grep -q 'Mokinė' && fail "svetima organizacija mato dalyvius"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/organizacija/dalyviai.php?id=$past_id" -b "$JAR7")" = 404 ] || fail "svetima organizacija mato veiklos dalyvius"

echo "17b. savanoriai: organizacija mato tik savo dalyvius per 12 mėn., be kontaktų"
# Sena (prieš 13 mėn.) veikla į sąrašą nepatenka.
sql "INSERT INTO activities (organization_id, title, category, district, address, activity_date,
                             start_time, spots, hours, description, status)
     SELECT organization_id, 'Sena veikla', 'animals', 'antakalnis', 'Antakalnio g. 1',
            '$(date -d '-13 months' +%F)', '10:00', 5, 2, 'Bandymų veikla.', 'published'
     FROM activities WHERE id = $past_id;
     INSERT INTO activity_registrations (activity_id, student_id)
     SELECT a.id, u.id FROM activities a JOIN users u ON u.email = '$MOKINYS_EMAIL'
     WHERE a.title = 'Sena veikla';"
vol=$(curl -sf "$BASE/organizacija/savanoriai.php" -b "$JAR6") || fail "savanorių sąrašas nepasiekiamas"
grep -q '"name":"Mokinė Bandomoji"' <<<"$vol" || fail "nėra savanorio: $vol"
grep -q '"state":"attended"' <<<"$vol" || fail "nėra patvirtinto dalyvavimo: $vol"
grep -q '"state":"upcoming"' <<<"$vol" || fail "nėra būsimos veiklos: $vol"
grep -q 'Sena veikla' <<<"$vol" && fail "sąraše senesnė nei 12 mėn. veikla: $vol"
grep -q '@pvz.lt' <<<"$vol" && fail "savanorių sąraše matyti el. paštai"
grep -q 'student_id\|birth_year\|parent' <<<"$vol" && fail "savanorių sąraše vidiniai duomenys: $vol"
old_id=$(sql "SELECT id FROM activities WHERE title = 'Sena veikla';")
curl -sf "$BASE/organizacija/valandos.php" -b "$JAR6" | grep -q 'Sena veikla' && fail "valandų puslapyje senesnė nei 12 mėn. veikla"
sql "UPDATE organizations SET rules_accepted_at = NOW() WHERE name = 'Valandų NVO';"
out=$(api organizacija/valanda.php "{\"action\":\"confirmAll\",\"activityId\":$old_id}" "$JAR6")
[ "$(status "$out")" = 404 ] || fail "patvirtintos senesnės nei 12 mėn. veiklos valandos: $out"
people=$(curl -sf "$BASE/organizacija/dalyviai.php?id=$old_id" -b "$JAR6")
grep -q '"hidden":"old"' <<<"$people" && ! grep -q 'Mokinė' <<<"$people" || fail "matomi senesnės nei 12 mėn. veiklos dalyviai: $people"
sql "UPDATE activities SET cancelled_at = NOW() WHERE id = $future_id;"
people=$(curl -sf "$BASE/organizacija/dalyviai.php?id=$future_id" -b "$JAR6")
grep -q '"hidden":"cancelled"' <<<"$people" && ! grep -q 'Mokinė' <<<"$people" || fail "matomi atšauktos veiklos dalyviai: $people"
curl -sf "$BASE/organizacija/savanoriai.php" -b "$JAR7" | grep -q 'Mokinė' && fail "svetima organizacija mato savanorius"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/organizacija/savanoriai.php")" = 401 ] || fail "neprisijungęs mato savanorius"

sql "UPDATE organizations SET approved_at = NULL WHERE name = 'Valandų NVO';"
out=$(api organizacija/valanda.php "{\"action\":\"reject\",\"id\":$past_reg}" "$JAR6")
[ "$(status "$out")" = 403 ] || fail "nepatvirtinta organizacija keitė valandas: $out"
curl -sf "$BASE/organizacija/valandos.php" -b "$JAR6" | grep -q 'Mokinė' && fail "atmesta organizacija mato dalyvius"
curl -sf "$BASE/organizacija/savanoriai.php" -b "$JAR6" | grep -q 'Mokinė' && fail "atmesta organizacija mato savanorius"
people=$(curl -sf "$BASE/organizacija/dalyviai.php?id=$past_id" -b "$JAR6")
grep -q '"hidden":"notApproved"' <<<"$people" && ! grep -q 'Mokinė' <<<"$people" || fail "atmesta organizacija mato veiklos dalyvius: $people"
sql "DELETE FROM users WHERE email IN ('$HOURS_EMAIL', '$SVETIMA_EMAIL', '$MOKINYS_EMAIL');"
rm -f "$JAR6" "$JAR7"

echo "18. mokinys užsirašo į veiklą: be tėvų sutikimo – ne, su sutikimu – taip, vietų ribos"
ORG18='registr-org@pvz.lt'
VYR='vyresnis@pvz.lt'
JAUN='jaunesnis@pvz.lt'
KITAS='kitas-mokinys@pvz.lt'
JAR8="$(mktemp)"
JAR9="$(mktemp)"
JAR10="$(mktemp)"
hash=$(php -r 'echo password_hash("mok-slaptazodis", PASSWORD_DEFAULT);')
future=$(date -d '+7 days' +%F)
consent_token=$(php -r 'echo bin2hex(random_bytes(32));')
consent_hash=$(php -r 'echo hash("sha256", $argv[1]);' "$consent_token")
TCH18='sutikimo-mokytoja@pvz.lt'
TCH18B='kita-sutikimo-mokytoja@pvz.lt'
JAR18T="$(mktemp)"
JAR18B="$(mktemp)"
sql "DELETE FROM users WHERE email IN ('$ORG18', '$VYR', '$JAUN', '$KITAS', '$TCH18', '$TCH18B');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$TCH18', '$hash', 'teacher', 'Ina', 'Mokytoja'), ('$TCH18B', '$hash', 'teacher', 'Ugnė', 'Kita'),
       ('$ORG18', '$hash', 'organization', 'Rasa', 'Registruotoja'),
       ('$VYR', '$hash', 'student', 'Vytas', 'Vyresnis'),
       ('$JAUN', '$hash', 'student', 'Jonukas', 'Jaunesnis'),
       ('$KITAS', '$hash', 'student', 'Kotryna', 'Kita');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
     SELECT id, 'Registracijų NVO', '987654341', NOW() FROM users WHERE email = '$ORG18';
     INSERT INTO students (user_id, school_name, grade, consent_by, consent_at)
     SELECT id, 'Bandymų gimnazija', 9, 'self', NOW() FROM users WHERE email IN ('$VYR', '$KITAS');
     INSERT INTO students (user_id, school_name, grade, consent_by, parent_email, consent_token_hash, consent_sent_at)
     SELECT id, 'Bandymų progimnazija', 6, 'parent', 'tevai@pvz.lt', '$consent_hash', NOW() - INTERVAL 1 HOUR
     FROM users WHERE email = '$JAUN';
     INSERT INTO activities (organization_id, title, category, district, address, activity_date,
                             start_time, spots, hours, description, status)
     SELECT o.id, 'Viena vieta', 'animals', 'antakalnis', 'Antakalnio g. 1', '$future', '10:00', 1, 2,
            'Bandymų veikla.', 'published'
     FROM organizations o WHERE o.name = 'Registracijų NVO';"
act=$(sql "SELECT id FROM activities WHERE title = 'Viena vieta';")
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR8")
[ "$(status "$out")" = 401 ] || fail "neprisijungęs užsirašė: $out"
# Jaunesnis be tėvų sutikimo: prisijungti gali, užsirašyti – ne.
api prisijungti.php "{\"email\":\"$JAUN\",\"password\":\"mok-slaptazodis\"}" "$JAR9" >/dev/null
whoami "$JAR9" | grep -q '"consent":"pending"' || fail "nėra laukiančio sutikimo"
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR9")
[ "$(status "$out")" = 403 ] || fail "užsirašė be tėvų sutikimo: $out"
# Laišką tėvams iš naujo – ne dažniau nei kas 10 min. (paskutinis siųstas prieš valandą – galima).
out=$(api mokinys/tevu-laiskas.php '{"parentEmail":"ne-pastas"}' "$JAR9")
[ "$(status "$out")" = 422 ] || fail "netinkamas tėvų el. paštas: $out"
# Tėvų nuoroda: neteisinga -> 404, teisinga -> vardas ir sutikimas.
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/tevu-sutikimas.php?token=$(printf 'a%.0s' {1..64})")
[ "$code" = 404 ] || fail "neteisinga tėvų nuoroda priimta: $code"
curl -sf "$BASE/tevu-sutikimas.php?token=$consent_token" | grep -q '"firstName":"Jonukas"' || fail "tėvai nemato vaiko vardo"
out=$(api tevu-sutikimas.php "{\"token\":\"$consent_token\",\"answer\":\"yes\"}" "$JAR10")
[ "$(status "$out")" = 200 ] || fail "tėvų sutikimas: $out"
out=$(api tevu-sutikimas.php "{\"token\":\"$consent_token\",\"answer\":\"no\"}" "$JAR10")
[ "$(status "$out")" = 404 ] || fail "nuoroda veikė antrą kartą: $out"
# Jaunesnis nei 14 m.: be patvirtinto mokytojo klasės užsirašyti dar negali (antra sutikimo patikra).
whoami "$JAR9" | grep -q '"consent":"needsClass"' || fail "nėra needsClass būsenos"
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR9")
[ "$(status "$out")" = 403 ] && grep -q '"error":"signup.needsClass"' <<<"$out" || fail "užsirašė be klasės: $out"
# Klasė, kurios mokytojas nepatvirtintas, netinka; patvirtinto – tinka.
sql "INSERT INTO teachers (user_id, school_name) SELECT id, 'Bandymų progimnazija' FROM users WHERE email IN ('$TCH18', '$TCH18B');
     INSERT INTO classes (teacher_id, name, join_code) SELECT id, '6a', 'STAAA2' FROM users WHERE email = '$TCH18';
     UPDATE students s JOIN users u ON u.id = s.user_id
       SET s.class_id = (SELECT id FROM classes WHERE join_code = 'STAAA2') WHERE u.email = '$JAUN';"
whoami "$JAR9" | grep -q '"consent":"needsClass"' || fail "nepatvirtinto mokytojo klasė tiko"
sql "UPDATE teachers t JOIN users u ON u.id = t.user_id SET t.approved_at = NOW() WHERE u.email IN ('$TCH18', '$TCH18B');"
whoami "$JAR9" | grep -q '"consent":"ok"' || fail "sutikimas neįrašytas"
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR9")
[ "$(status "$out")" = 200 ] || fail "su sutikimu neužsirašė: $out"
grep -q '"spotsLeft":0' <<<"$out" || fail "vietų skaičius: $out"
curl -sf "$BASE/veiklos.php" | grep -q '"spotsLeft":0' || fail "viešai nerodoma, kad vietų nebėra"
# Kitas mokinys: vietų nebėra (409). Pirmasis atsisako – vieta atsilaisvina.
api prisijungti.php "{\"email\":\"$VYR\",\"password\":\"mok-slaptazodis\"}" "$JAR8" >/dev/null
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR8")
[ "$(status "$out")" = 409 ] || fail "užsirašė į pilną veiklą: $out"
curl -sf "$BASE/mokinys/veiklos.php" -b "$JAR9" | grep -q '"title":"Viena vieta"' || fail "mokinys nemato savo veiklos"
curl -sf "$BASE/mokinys/veiklos.php" -b "$JAR8" | grep -q 'Viena vieta' && fail "mokinys mato svetimą registraciją"
out=$(api mokinys/registracija.php "{\"action\":\"cancel\",\"activityId\":$act}" "$JAR9")
[ "$(status "$out")" = 200 ] || fail "atsisakymas: $out"
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JAR8")
[ "$(status "$out")" = 200 ] || fail "atsilaisvinusi vieta neužimta: $out"
# Organizacija mato užsirašiusįjį savo skydelyje (tik vardą, be el. pašto).
[ "$(sql "SELECT COUNT(*) FROM activity_registrations WHERE activity_id = $act;")" = 1 ] || fail "registracijų skaičius"
# Mokytojas mato tėvų adresą ir gali panaikinti sutikimą; kitas mokytojas – ne.
jaun_id=$(sql "SELECT id FROM users WHERE email = '$JAUN';")
api prisijungti.php "{\"email\":\"$TCH18\",\"password\":\"mok-slaptazodis\"}" "$JAR18T" >/dev/null
api prisijungti.php "{\"email\":\"$TCH18B\",\"password\":\"mok-slaptazodis\"}" "$JAR18B" >/dev/null
curl -sf -b "$JAR18T" "$BASE/mokytojas/klases.php" | grep -q '"parentEmail":"tevai@pvz.lt"' || fail "mokytojas nemato tėvų adreso"
curl -sf -b "$JAR18T" "$BASE/mokytojas/klases.php" | grep -q '"name":"Vytas' && fail "mokytojas mato ne savo mokinį"
out=$(api mokytojas/mokinys.php "{\"action\":\"revokeConsent\",\"studentId\":$jaun_id}" "$JAR18B")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas panaikino sutikimą: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"revokeConsent\",\"studentId\":$jaun_id}" "$JAR18T")
[ "$(status "$out")" = 200 ] || fail "mokytojas nepanaikino sutikimo: $out"
whoami "$JAR9" | grep -q '"consent":"pending"' || fail "panaikinus sutikimą mokinys vis dar gali užsirašyti"
# Senoji tėvų nuoroda nebegalioja, o naują laišką galima siųsti iš karto (nereikia laukti 10 min.).
curl -s -o /dev/null -w '%{http_code}' "$BASE/tevu-sutikimas.php?token=$consent_token" | grep -q 404 || fail "senoji nuoroda veikia"
[ "$(sql "SELECT consent_sent_at < NOW() - INTERVAL 9 MINUTE FROM students WHERE user_id = $jaun_id;")" = 1 ] ||
  fail "po panaikinimo reikia laukti 10 min."
# Tėvai nesutinka – paskyra ištrinama.
sql "UPDATE students s JOIN users u ON u.id = s.user_id SET s.consent_at = NULL, s.consent_token_hash = '$consent_hash', s.consent_sent_at = NOW() WHERE u.email = '$JAUN';"
out=$(api tevu-sutikimas.php "{\"token\":\"$consent_token\",\"answer\":\"no\"}" "$JAR10")
[ "$(status "$out")" = 200 ] || fail "tėvų nesutikimas: $out"
[ "$(sql "SELECT COUNT(*) FROM users WHERE email = '$JAUN';")" = 0 ] || fail "paskyra neištrinta"
sql "DELETE FROM users WHERE email IN ('$ORG18', '$VYR', '$JAUN', '$KITAS', '$TCH18', '$TCH18B');"
rm -f "$JAR8" "$JAR9" "$JAR10" "$JAR18T" "$JAR18B"

echo "19. klasės: mokytojas kuria klasę su kodu, mokinys prisijungia, kitas mokytojas jos nemato"
MOK1='klases-mokytoja@pvz.lt'
MOK2='kitas-mokytojas@pvz.lt'
MOKINYS='klases-mokinys@pvz.lt'
JAR11="$(mktemp)"
JAR12="$(mktemp)"
JAR13="$(mktemp)"
hash=$(php -r 'echo password_hash("klase-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$MOK1', '$MOK2', '$MOKINYS');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$MOK1', '$hash', 'teacher', 'Rūta', 'Mokytoja'),
       ('$MOK2', '$hash', 'teacher', 'Petras', 'Kitas'),
       ('$MOKINYS', '$hash', 'student', 'Lukas', 'Klasiokas');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO teachers (user_id, school_name, approved_at)
     SELECT id, 'Bandymų gimnazija', NOW() FROM users WHERE email IN ('$MOK1', '$MOK2');
     INSERT INTO students (user_id, school_name, grade, birth_year, consent_by, consent_at)
     SELECT id, 'Bandymų gimnazija', 7, 2013, 'self', NOW() FROM users WHERE email = '$MOKINYS';"
for pair in "$MOK1:$JAR11" "$MOK2:$JAR12" "$MOKINYS:$JAR13"; do
  api prisijungti.php "{\"email\":\"${pair%%:*}\",\"password\":\"klase-slaptazodis\"}" "${pair#*:}" >/dev/null
done
out=$(api mokytojas/klase.php '{"action":"create","name":""}' "$JAR11")
[ "$(status "$out")" = 422 ] || fail "klasė be pavadinimo: $out"
out=$(api mokytojas/klase.php '{"action":"create","name":"7b"}' "$JAR13")
[ "$(status "$out")" = 403 ] || fail "mokinys sukūrė klasę: $out"
out=$(api mokytojas/klase.php '{"action":"create","name":"7b"}' "$JAR11")
[ "$(status "$out")" = 200 ] || fail "klasės kūrimas: $out"
code=$(sed -nE 's/.*"joinCode":"([A-Z0-9]{6})".*/\1/p' <<<"$out")
class_id=$(sed -nE 's/.*"id":([0-9]+).*/\1/p' <<<"$out" | head -n1)
[ -n "$code" ] || fail "nėra kodo: $out"
out=$(api mokytojas/klase.php "{\"action\":\"update\",\"id\":$class_id,\"name\":\"7c\",\"requiredHours\":12.5,\"description\":\"Labas\"}" "$JAR12")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas pakeitė klasę: $out"
out=$(api mokytojas/klase.php "{\"action\":\"update\",\"id\":$class_id,\"name\":\"7c\",\"requiredHours\":12.5,\"description\":\"Labas\"}" "$JAR11")
grep -q '"requiredHours":12.5' <<<"$out" || fail "klasės keitimas: $out"
out=$(api mokinys/klase.php '{"code":"ZZZZZZ"}' "$JAR13")
grep -q '"code":"join.error.notFound"' <<<"$out" || fail "neegzistuojantis kodas: $out"
lower=$(tr 'A-Z' 'a-z' <<<"$code")
out=$(api mokinys/klase.php "{\"code\":\"${lower:0:3} ${lower:3}\"}" "$JAR13")
[ "$(status "$out")" = 200 ] || fail "mokinys neprisijungė prie klasės: $out"
grep -q '"teacher":"Rūta Mokytoja"' <<<"$out" || fail "nėra mokytojo vardo: $out"
# Kodas tik nusiunčia prašymą (migracija 012): kol mokytojas nepriėmė, mokinys klasėje nėra.
grep -q '"class":null' <<<"$out" || fail "mokinys pateko į klasę be mokytojo: $out"
grep -q '"request":{"id":'"$class_id"',"name":"7c"' <<<"$out" || fail "nėra prašymo: $out"
student_id=$(sql "SELECT id FROM users WHERE email = '$MOKINYS';")
out=$(curl -sf -b "$JAR11" "$BASE/mokytojas/klases.php")
grep -q '"requests":\[{"id":'"$student_id"',"name":"Lukas Klasiokas"' <<<"$out" ||
  fail "mokytojas nemato prašymo: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"approve\",\"studentId\":$student_id}" "$JAR12")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas priėmė svetimą prašymą: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"approve\",\"studentId\":$student_id}" "$JAR13")
[ "$(status "$out")" = 403 ] || fail "mokinys pats priėmė prašymą: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"approve\",\"studentId\":$student_id}" "$JAR11")
[ "$(status "$out")" = 200 ] || fail "mokytojas nepriėmė prašymo: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"approve\",\"studentId\":$student_id}" "$JAR11")
[ "$(status "$out")" = 404 ] || fail "prašymas priimtas antrą kartą: $out"
out=$(curl -sf -b "$JAR13" "$BASE/mokinys/klase.php")
grep -q '"class":{"id":'"$class_id"',"name":"7c"' <<<"$out" || fail "mokinys nemato savo klasės: $out"
grep -q '"request":null' <<<"$out" || fail "prašymas liko po priėmimo: $out"
out=$(curl -sf -b "$JAR11" "$BASE/mokytojas/klases.php")
grep -q '"name":"Lukas Klasiokas"' <<<"$out" || fail "mokytojas nemato mokinio: $out"
grep -q '"birthYear":2013' <<<"$out" || fail "nėra gimimo metų: $out"
curl -sf -b "$JAR12" "$BASE/mokytojas/klases.php" | grep -q 'Klasiokas' && fail "kitas mokytojas mato svetimą mokinį"
# Skelbimai klasei (migracija 014): rašo tik klasės mokytojas, skaito tik tos klasės mokinys.
out=$(api mokytojas/skelbimai.php "{\"action\":\"create\",\"classId\":$class_id,\"text\":\"   \"}" "$JAR11")
[ "$(status "$out")" = 422 ] || fail "tuščias skelbimas: $out"
out=$(api mokytojas/skelbimai.php "{\"action\":\"create\",\"classId\":$class_id,\"text\":\"Svetimas\"}" "$JAR12")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas paskelbė svetimai klasei: $out"
out=$(api mokytojas/skelbimai.php "{\"action\":\"create\",\"classId\":$class_id,\"text\":\"Svetimas\"}" "$JAR13")
[ "$(status "$out")" = 403 ] || fail "mokinys paskelbė skelbimą: $out"
out=$(api mokytojas/skelbimai.php "{\"action\":\"create\",\"classId\":$class_id,\"text\":\" Penktadienį talka <b>14.00</b> \"}" "$JAR11")
[ "$(status "$out")" = 200 ] || fail "skelbimo kūrimas: $out"
grep -q '"text":"Penktadienį talka <b>14.00<\\/b>"' <<<"$out" || fail "skelbimo tekstas: $out"
news_id=$(sed -nE 's/.*"announcement":\{"id":([0-9]+).*/\1/p' <<<"$out")
curl -sf -b "$JAR13" "$BASE/mokinys/skelbimai.php" | grep -q 'Penktadienį talka' || fail "mokinys nemato skelbimo"
curl -sf -b "$JAR11" "$BASE/mokytojas/skelbimai.php" | grep -q 'Penktadienį talka' || fail "mokytojas nemato skelbimo"
curl -sf -b "$JAR12" "$BASE/mokytojas/skelbimai.php" | grep -q 'Penktadienį talka' && fail "kitas mokytojas mato svetimą skelbimą"
out=$(api mokytojas/skelbimai.php "{\"action\":\"delete\",\"id\":$news_id}" "$JAR12")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas ištrynė svetimą skelbimą: $out"
out=$(api mokytojas/skelbimai.php "{\"action\":\"delete\",\"id\":$news_id}" "$JAR11")
[ "$(status "$out")" = 200 ] || fail "skelbimo trynimas: $out"
curl -sf -b "$JAR13" "$BASE/mokinys/skelbimai.php" | grep -q '"announcements":\[\]' || fail "ištrintas skelbimas liko"
# Spėliojimo ribojimas: po 10 neteisingų kodų – 429.
for i in $(seq 1 10); do api mokinys/klase.php '{"code":"ZZZZZZ"}' "$JAR13" >/dev/null; done
out=$(api mokinys/klase.php "{\"code\":\"$code\"}" "$JAR13")
[ "$(status "$out")" = 429 ] || fail "kodų spėliojimas neribojamas: $out"

echo "20. suvestinė: mokytojas mato tik organizacijos patvirtintas savo klasės mokinių valandas"
SUV_ORG='suvestine-org@pvz.lt'
JAR14="$(mktemp)"
past=$(date -d '-2 days' +%F)
# Mokinys užsiregistravo į dvi įvykusias veiklas: vieną organizacija patvirtins, kitos – ne.
sql "DELETE FROM users WHERE email = '$SUV_ORG';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
       VALUES ('$SUV_ORG', '$hash', 'organization', 'Ona', 'Organizatorė');
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
       SELECT id, 'Suvestinės NVO', '987654333', NOW() FROM users WHERE email = '$SUV_ORG';
     INSERT INTO activities (organization_id, title, category, district, address, activity_date,
                             start_time, spots, hours, description, status)
     SELECT o.id, t.title, 'animals', 'antakalnis', 'Antakalnio g. 1', '$past', '10:00', 5, 1.5,
            'Bandymų veikla.', 'published'
     FROM organizations o JOIN users u ON u.id = o.user_id
     JOIN (SELECT 'Patvirtinta veikla' AS title UNION SELECT 'Nepatvirtinta veikla') t
     WHERE u.email = '$SUV_ORG';
     INSERT INTO activity_registrations (activity_id, student_id)
     SELECT a.id, u.id FROM activities a JOIN users u ON u.email = '$MOKINYS'
     WHERE a.title IN ('Patvirtinta veikla', 'Nepatvirtinta veikla');"
reg=$(sql "SELECT r.id FROM activity_registrations r JOIN activities a ON a.id = r.activity_id WHERE a.title = 'Patvirtinta veikla';")
api prisijungti.php "{\"email\":\"$SUV_ORG\",\"password\":\"klase-slaptazodis\"}" "$JAR14" >/dev/null
api organizacija/taisykles.php '{"accept":true}' "$JAR14" >/dev/null
out=$(api organizacija/valanda.php "{\"action\":\"confirm\",\"id\":$reg}" "$JAR14")
[ "$(status "$out")" = 200 ] || fail "organizacija nepatvirtino: $out"
out=$(curl -sf -b "$JAR11" "$BASE/mokytojas/klases.php")
grep -q '"activity":{"lt":"Patvirtinta veikla"' <<<"$out" || fail "mokytojas nemato patvirtintų valandų: $out"
grep -q '"hours":1.5' <<<"$out" || fail "neteisingos valandos: $out"
grep -q 'Nepatvirtinta veikla' <<<"$out" && fail "mokytojas mato nepatvirtintą veiklą: $out"
curl -sf -b "$JAR12" "$BASE/mokytojas/klases.php" | grep -q 'Patvirtinta veikla' &&
  fail "kitas mokytojas mato svetimo mokinio valandas"
# Mokinio šalinimas iš klasės: kitas mokytojas negali, savas – gali; paskyra lieka be klasės.
out=$(api mokytojas/mokinys.php "{\"action\":\"remove\",\"studentId\":$student_id}" "$JAR12")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas pašalino svetimą mokinį: $out"
out=$(api mokytojas/mokinys.php "{\"action\":\"remove\",\"studentId\":$student_id}" "$JAR11")
[ "$(status "$out")" = 200 ] || fail "mokytojas nepašalino mokinio: $out"
curl -sf -b "$JAR13" "$BASE/mokinys/klase.php" | grep -q '"class":null' ||
  fail "pašalintas mokinys vis dar klasėje"
curl -sf -b "$JAR11" "$BASE/mokytojas/klases.php" | grep -q 'Klasiokas' &&
  fail "mokytojas mato pašalintą mokinį"
sql "DELETE FROM users WHERE email IN ('$MOK1', '$MOK2', '$MOKINYS', '$SUV_ORG');"
rm -f "$JAR11" "$JAR12" "$JAR13" "$JAR14"

echo "21. mokyklos veiklos: mokytojas kuria, mokinys užsirašo, mokytojas patvirtina valandas"
T1='mv-mokytoja@pvz.lt'
T2='mv-kitas@pvz.lt'
S1='mv-mokinys@pvz.lt'
S2='mv-svetimas@pvz.lt'
JT1="$(mktemp)"; JT2="$(mktemp)"; JS1="$(mktemp)"; JS2="$(mktemp)"
hash=$(php -r 'echo password_hash("mv-slaptazodis", PASSWORD_DEFAULT);')
today=$(date +%F)
yesterday=$(date -d '-1 day' +%F)
sql "DELETE FROM users WHERE email IN ('$T1', '$T2', '$S1', '$S2');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$T1', '$hash', 'teacher', 'Asta', 'Mokytoja'), ('$T2', '$hash', 'teacher', 'Jonas', 'Kitas'),
       ('$S1', '$hash', 'student', 'Ema', 'Mokinė'), ('$S2', '$hash', 'student', 'Tomas', 'Svetimas');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO teachers (user_id, school_name, approved_at)
       SELECT id, 'Gimnazija', NOW() FROM users WHERE email IN ('$T1', '$T2');
     INSERT INTO classes (teacher_id, name, join_code)
       SELECT id, IF(email = '$T1', '6a', '6b'), IF(email = '$T1', 'MVAAA2', 'MVBBB2')
       FROM users WHERE email IN ('$T1', '$T2');
     INSERT INTO students (user_id, school_name, grade, birth_year, consent_by, consent_at, class_id)
       SELECT u.id, 'Gimnazija', 6, 2012, 'self', NOW(),
              (SELECT id FROM classes WHERE join_code = IF(u.email = '$S1', 'MVAAA2', 'MVBBB2'))
       FROM users u WHERE u.email IN ('$S1', '$S2');"
c1=$(sql "SELECT id FROM classes WHERE join_code = 'MVAAA2';")
c2=$(sql "SELECT id FROM classes WHERE join_code = 'MVBBB2';")
for pair in "$T1:$JT1" "$T2:$JT2" "$S1:$JS1" "$S2:$JS2"; do
  api prisijungti.php "{\"email\":\"${pair%%:*}\",\"password\":\"mv-slaptazodis\"}" "${pair#*:}" >/dev/null
done
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Kiemo talka\",\"date\":\"$today\",\"time\":\"14:30\",\"hours\":\"1,5\",\"spots\":1,\"classIds\":[$c2]}" "$JT1")
grep -q '"classIds":"tch.errorClasses"' <<<"$out" || fail "mokytojas skyrė veiklą svetimai klasei: $out"
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Kiemo talka\",\"date\":\"$today\",\"time\":\"14:30\",\"hours\":\"1,5\",\"spots\":1,\"classIds\":[$c1]}" "$JS1")
[ "$(status "$out")" = 403 ] || fail "mokinys sukūrė mokyklos veiklą: $out"
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Kiemo talka\",\"date\":\"$today\",\"time\":\"23:59\",\"hours\":\"1,5\",\"spots\":1,\"classIds\":[$c1]}" "$JT1")
[ "$(status "$out")" = 200 ] || fail "mokyklos veiklos kūrimas: $out"
grep -q '"time":"23:59"' <<<"$out" || fail "mokyklos veiklos laikas neišsaugotas: $out"
act=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"cancel\",\"id\":$act}" "$JT2")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas atšaukė svetimą veiklą: $out"
curl -sf -b "$JT2" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q 'Kiemo talka' && fail "kitas mokytojas mato svetimą veiklą"
curl -sf -b "$JS2" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Kiemo talka' && fail "kitos klasės mokinys mato veiklą"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JS2")
[ "$(status "$out")" = 404 ] || fail "kitos klasės mokinys užsirašė: $out"
curl -sf -b "$JS1" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q '"spotsLeft":1,"registered":false' || fail "mokinys nemato savo klasės veiklos"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$act}" "$JS1")
grep -q '"spotsLeft":0' <<<"$out" || fail "mokinio registracija: $out"
curl -sf -b "$JT1" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"registered":1' || fail "mokytojas nemato užsirašiusio"
curl -sf -b "$JS1" "$BASE/mokinys/veiklos.php" | grep -q '"source":"school"' || fail "mokinio veiklose nėra mokyklos veiklos"
# Veikla vyksta šiandien – mokytojas jau gali tvirtinti. Kitas mokytojas – ne.
out=$(curl -sf -b "$JT1" "$BASE/mokytojas/klases.php")
reg=$(sed -nE 's/.*"pending":\[\{"id":([0-9]+).*/\1/p' <<<"$out")
[ -n "$reg" ] || fail "mokytojas nemato laukiančio patvirtinimo: $out"
out=$(api mokytojas/mokyklos-valanda.php "{\"action\":\"confirm\",\"id\":$reg}" "$JT2")
[ "$(status "$out")" = 404 ] || fail "kitas mokytojas patvirtino valandas: $out"
out=$(api mokytojas/mokyklos-valanda.php "{\"action\":\"confirm\",\"id\":$reg}" "$JT1")
[ "$(status "$out")" = 200 ] || fail "patvirtinimas: $out"
out=$(api mokytojas/mokyklos-valanda.php "{\"action\":\"reject\",\"id\":$reg}" "$JT1")
[ "$(status "$out")" = 404 ] || fail "jau patvirtintos valandos pakeistos: $out"
out=$(curl -sf -b "$JT1" "$BASE/mokytojas/klases.php")
grep -q '"source":"school","activity":{"lt":"Kiemo talka"' <<<"$out" || fail "patvirtintos valandos nerodomos: $out"
grep -q '"hours":1.5' <<<"$out" || fail "neteisingos valandos: $out"
grep -q '"pending":\[\]' <<<"$out" || fail "patvirtinta liko laukiančiose: $out"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"cancel\",\"activityId\":$act}" "$JS1")
[ "$(sql "SELECT status FROM school_activity_registrations WHERE id = $reg;")" = confirmed ] || fail "patvirtinta registracija atšaukta"
grep -q '"error":"signup.alreadyDecided"' <<<"$out" || fail "atsisakius patvirtintos veiklos nepasakyta, kad nebegalima: $out"
# Šiandien jau prasidėjusi veikla (00:00): mokinys jos nemato ir užsirašyti nebegali.
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Rytinė talka\",\"date\":\"$today\",\"time\":\"00:00\",\"hours\":1,\"spots\":5,\"classIds\":[$c1]}" "$JT1")
started=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
[ -n "$started" ] || fail "rytinės veiklos kūrimas: $out"
curl -sf -b "$JS1" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Rytinė talka' && fail "mokinys mato jau prasidėjusią veiklą"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$started}" "$JS1")
grep -q '"error":"signup.closed"' <<<"$out" || fail "mokinys užsirašė į prasidėjusią veiklą: $out"
# Būsimos veiklos valandų dar tvirtinti negalima; praėjusios datos veiklos sukurti negalima.
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Vakar buvusi\",\"date\":\"$yesterday\",\"time\":\"14:30\",\"hours\":1,\"spots\":5,\"classIds\":[$c1]}" "$JT1")
grep -q '"date":"orgs.errorDate"' <<<"$out" || fail "sukurta praeities veikla: $out"
sql "DELETE FROM users WHERE email IN ('$T1', '$T2', '$S1', '$S2');"
rm -f "$JT1" "$JT2" "$JS1" "$JS2"

echo "22. mokyklos erdvė: mokykla klasių nekuria, patvirtinta kuria veiklą tik savo mokiniams"
SCH='mokykla@pvz.lt'
SCH_T='mokykla-mokytojas@pvz.lt'
SCH_S='mokykla-mokinys@pvz.lt'
SCH_X='mokykla-svetimas@pvz.lt'
JM="$(mktemp)"; JMT="$(mktemp)"; JMS="$(mktemp)"; JMX="$(mktemp)"
hash=$(php -r 'echo password_hash("mokykla-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$SCH', '$SCH_T', '$SCH_S', '$SCH_X');
     DELETE FROM schools WHERE legal_code = '190000022';
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('$SCH', '$hash', 'school', 'Vida', 'Pavaduotoja'), ('$SCH_T', '$hash', 'teacher', 'Ona', 'Mokytoja'),
       ('$SCH_S', '$hash', 'student', 'Ieva', 'Mokinė'), ('$SCH_X', '$hash', 'student', 'Rokas', 'Svetimas');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO schools (user_id, name, legal_code) SELECT id, 'Bandymų progimnazija', '190000022' FROM users WHERE email = '$SCH';
     INSERT INTO students (user_id, school_name, grade, birth_year, consent_by, consent_at)
       SELECT id, 'Gimnazija', 8, 2010, 'self', NOW() FROM users WHERE email IN ('$SCH_S', '$SCH_X');"
for pair in "$SCH:$JM" "$SCH_T:$JMT" "$SCH_S:$JMS" "$SCH_X:$JMX"; do
  api prisijungti.php "{\"email\":\"${pair%%:*}\",\"password\":\"mokykla-slaptazodis\"}" "${pair#*:}" >/dev/null
done
curl -sf -b "$JM" "$BASE/vartotojas.php" | grep -q '"schoolApproved":false' || fail "mokykla nemato, kad nepatvirtinta"
curl -sf -b "$JM" "$BASE/mokytojas/klases.php" | grep -q '"classes":\[\]' || fail "mokykla negauna (tuščio) klasių sąrašo"
out=$(api mokytojas/klase.php '{"action":"create","name":"8a"}' "$JM")
[ "$(status "$out")" = 403 ] && grep -q '"error":"sch.notApproved"' <<<"$out" || fail "nepatvirtinta mokykla sukūrė klasę: $out"
sql "UPDATE schools SET approved_at = NOW() WHERE legal_code = '190000022';"
curl -sf -b "$JM" "$BASE/vartotojas.php" | grep -q '"schoolName":"Bandymų progimnazija","schoolApproved":true' ||
  fail "mokyklos duomenys viršuje"
# Klases kuria tik mokytojai: net patvirtinta mokykla naujos klasės nesukuria.
out=$(api mokytojas/klase.php '{"action":"create","name":"8a"}' "$JM")
[ "$(status "$out")" = 403 ] && grep -q '"error":"classes.teacherOnly"' <<<"$out" || fail "mokykla sukūrė klasę: $out"
# Anksčiau sukurta mokyklos klasė (iki šio pakeitimo) toliau veikia.
code='MKPAA8'
sql "INSERT INTO classes (teacher_id, name, join_code) SELECT id, '8a', '$code' FROM users WHERE email = '$SCH';"
sch_class=$(sql "SELECT id FROM classes WHERE join_code = '$code';")
curl -sf -b "$JMT" "$BASE/mokytojas/klases.php" | grep -q '8a' && fail "mokytojas mato mokyklos klasę"
# Mokinys prisijungia su kodu, mokykla priima – mokinys mato mokyklos pavadinimą, ne atstovo vardą.
out=$(api mokinys/klase.php "{\"code\":\"$code\"}" "$JMS")
grep -q '"teacher":"Bandymų progimnazija"' <<<"$out" || fail "mokinys nemato mokyklos pavadinimo: $out"
sch_student=$(sql "SELECT id FROM users WHERE email = '$SCH_S';")
out=$(api mokytojas/mokinys.php "{\"action\":\"approve\",\"studentId\":$sch_student}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla nepriėmė mokinio: $out"
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Mokyklos talka\",\"date\":\"$(date +%F)\",\"time\":\"23:59\",\"hours\":2,\"spots\":30,\"classIds\":[$sch_class]}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla nesukūrė veiklos: $out"
curl -sf -b "$JMS" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Mokyklos talka' || fail "mokyklos mokinys nemato veiklos"
curl -sf -b "$JMX" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Mokyklos talka' && fail "svetimas mokinys mato mokyklos veiklą"
curl -sf "$BASE/veiklos.php" | grep -q 'Mokyklos talka' && fail "mokyklos veikla matoma viešai"

echo "23. mokyklos mokytojai: mokykla patvirtina mokytoją ir tik tada mato jo klases"
# Ona Mokytoja (SCH_T) nurodė šią mokyklą, Rokas Svetimas – mokytojas kitoje mokykloje.
SCH_T2='kitos-mokyklos-mokytojas@pvz.lt'
JMT2="$(mktemp)"
sql "DELETE FROM users WHERE email = '$SCH_T2';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
       VALUES ('$SCH_T2', '$hash', 'teacher', 'Jonas', 'Kitas');
     INSERT INTO teachers (user_id, school_name, approved_at)
       SELECT id, ' bandymų PROGIMNAZIJA ' , NOW() FROM users WHERE email = '$SCH_T'
       UNION ALL SELECT id, 'Kita gimnazija', NULL FROM users WHERE email = '$SCH_T2';"
api prisijungti.php "{\"email\":\"$SCH_T2\",\"password\":\"mokykla-slaptazodis\"}" "$JMT2" >/dev/null
sch_teacher=$(sql "SELECT id FROM users WHERE email = '$SCH_T';")
other_teacher=$(sql "SELECT id FROM users WHERE email = '$SCH_T2';")
# Mokytojas susikuria klasę, į ją priimamas mokinys su patvirtintomis mokyklos veiklos valandomis.
out=$(api mokytojas/klase.php '{"action":"create","name":"6c"}' "$JMT")
t_class=$(sed -nE 's/.*"id":([0-9]+).*/\1/p' <<<"$out" | head -n1)
sql "UPDATE students SET class_id = $t_class WHERE user_id = (SELECT id FROM users WHERE email = '$SCH_X');"
curl -sf -b "$JM" "$BASE/mokykla/mokytojai.php" | grep -q '"teachers":\[\]' || fail "mokykla mato mokytoją be patvirtinto el. pašto"
sql "UPDATE users SET email_verified_at = NOW() WHERE id = $sch_teacher;"
out=$(curl -sf -b "$JM" "$BASE/mokykla/mokytojai.php")
grep -q '"id":'"$sch_teacher"',"name":"Ona Mokytoja","email":"'"$SCH_T"'","status":"waiting","classes":\[\]' <<<"$out" ||
  fail "mokykla nemato laukiančio mokytojo: $out"
grep -q 'Svetimas' <<<"$out" && fail "mokykla mato nepatvirtinto mokytojo mokinius: $out"
grep -q 'Jonas' <<<"$out" && fail "mokykla mato kitos mokyklos mokytoją: $out"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JMT" "$BASE/mokykla/mokytojai.php")
[ "$code" = 403 ] || fail "mokytojas atidarė mokyklos mokytojų sąrašą: $code"
out=$(api mokykla/mokytojas.php "{\"action\":\"confirm\",\"teacherId\":$other_teacher}" "$JM")
[ "$(status "$out")" = 404 ] || fail "mokykla patvirtino kitos mokyklos mokytoją: $out"
out=$(api mokykla/mokytojas.php "{\"action\":\"confirm\",\"teacherId\":$sch_teacher}" "$JMT")
[ "$(status "$out")" = 403 ] || fail "mokytojas pats save patvirtino: $out"
sql "UPDATE users SET email_verified_at = NULL WHERE id = $sch_teacher;"
out=$(api mokykla/mokytojas.php "{\"action\":\"confirm\",\"teacherId\":$sch_teacher}" "$JM")
[ "$(status "$out")" = 404 ] || fail "mokykla patvirtino mokytoją be patvirtinto el. pašto: $out"
sql "UPDATE users SET email_verified_at = NOW() WHERE id = $sch_teacher;"
out=$(api mokykla/mokytojas.php "{\"action\":\"confirm\",\"teacherId\":$sch_teacher}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla nepatvirtino mokytojo: $out"
out=$(curl -sf -b "$JM" "$BASE/mokykla/mokytojai.php")
grep -q '"status":"confirmed","classes":\[{"id":'"$t_class"',"name":"6c"' <<<"$out" ||
  fail "mokykla nemato patvirtinto mokytojo klasės: $out"
grep -q '"name":"Rokas Svetimas","grade":8,"hours":0' <<<"$out" || fail "nėra mokinio valandų: $out"
grep -q 'birthYear\|joinCode' <<<"$out" && fail "mokyklai rodoma per daug duomenų: $out"
curl -sf -b "$JMT" "$BASE/vartotojas.php" | grep -q '"schoolConfirmed":true' || fail "mokytojas nemato, kad mokykla patvirtino"
# Komandai atšaukus mokyklą, jos patvirtintas mokytojas ir pati mokykla mokinių nebemato.
sql "UPDATE teachers SET approved_at = NULL WHERE user_id = $sch_teacher;"
curl -sf -b "$JMT" "$BASE/mokytojas/klases.php" | grep -q 'Rokas' || fail "mokyklos patvirtintas mokytojas nemato mokinių"
school_row=$(sql "SELECT school_id FROM teachers WHERE user_id = $sch_teacher;")
sql "UPDATE schools SET approved_at = NULL WHERE id = $school_row;"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JMT" "$BASE/mokytojas/klases.php")
[ "$code" = 403 ] || fail "atšaukus mokyklą mokytojas vis dar mato klases: $code"
curl -sf -b "$JM" "$BASE/mokytojas/klases.php" | grep -q '"classes":\[\]' || fail "atšaukta mokykla vis dar mato savo klases"
curl -sf -b "$JM" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"6c"' && fail "atšaukta mokykla mato mokytojo klasę"
sql "UPDATE schools SET approved_at = NOW() WHERE id = $school_row;
     UPDATE teachers SET approved_at = NOW() WHERE user_id = $sch_teacher;"
# Veiklos formoje mokytojas ir mokykla mato visas mokyklos klases (ir kitų mokytojų), kita mokykla – ne.
out=$(curl -sf -b "$JMT" "$BASE/mokytojas/mokyklos-veiklos.php")
grep -q '"id":'"$t_class"',"name":"6c"' <<<"$out" || fail "mokytojas nemato savo klasės formoje: $out"
grep -q '"id":'"$sch_class"',"name":"8a","initials":null' <<<"$out" || fail "mokytojas nemato mokyklos klasės: $out"
out=$(curl -sf -b "$JM" "$BASE/mokytojas/mokyklos-veiklos.php")
grep -q '"id":'"$t_class"',"name":"6c","initials":"O M"' <<<"$out" || fail "mokykla nemato mokytojo klasės formoje: $out"
curl -sf -b "$JMT2" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"6c"\|"8a"' && fail "kitos mokyklos mokytojas mato klases"
grep -q 'Ona\|Mokytoja' <<<"$out" && fail "formoje rodomi mokytojų vardai: $out"
# Veikla visai mokyklai (migracija 022): be klasių, ją mato ir mokyklos, ir jos patvirtinto mokytojo klasės mokinys.
wide() { printf '{"action":"create","title":"%s","date":"%s","time":"23:59","hours":1,"spots":30,"classIds":[],"schoolWide":%s}' "$1" "$(date +%F)" "$2"; }
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Visos mokyklos mugė' true)" "$JM")
[ "$(status "$out")" = 200 ] && grep -q '"schoolWide":true' <<<"$out" || fail "mokykla nesukūrė veiklos visai mokyklai: $out"
whole=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Be klasių' false)" "$JM")
grep -q '"classIds":"tch.errorClasses"' <<<"$out" || fail "priimta veikla be klasių ir be jungiklio: $out"
# Kitos mokyklos mokytojas, kurio mokykla nepatvirtino, jungiklio nemato ir visai mokyklai veiklos neskiria.
curl -sf -b "$JMT2" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"canSchoolWide":false' || fail "nepatvirtintam mokytojui rodomas jungiklis"
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Svetima veikla' true)" "$JMT2")
[ "$(status "$out")" != 200 ] || fail "nepatvirtintas mokytojas skyrė veiklą visai mokyklai: $out"
# Mokyklos patvirtintas mokytojas – gali: ją mato ir kitos tos pačios mokyklos klasės mokinys.
curl -sf -b "$JMT" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"canSchoolWide":true' || fail "mokytojui nerodomas jungiklis"
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Mokytojo mugė' true)" "$JMT")
[ "$(status "$out")" = 200 ] || fail "mokytojas nesukūrė veiklos visai mokyklai: $out"
sees_teacher() { curl -sf -b "$1" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Mokytojo mugė'; }
sees_teacher "$JMS" || fail "mokyklos mokinys nemato mokytojo veiklos visai mokyklai"
sees_teacher "$JMX" || fail "mokytojo klasės mokinys nemato mokytojo veiklos"
# Mokyklai mokytojo nebepatvirtinus – kitos klasės nebemato, o jo paties klasė mato.
sql "UPDATE teachers SET school_status = NULL WHERE user_id = $sch_teacher;"
sees_teacher "$JMS" && fail "mokykla nebepatvirtino mokytojo, bet jos mokinys vis dar mato veiklą"
sees_teacher "$JMX" || fail "mokytojo klasės mokinys nebemato savo mokytojo veiklos"
sql "UPDATE teachers SET school_status = 'confirmed' WHERE user_id = $sch_teacher;
     DELETE FROM school_activities WHERE title = 'Mokytojo mugė';"
sees() { curl -sf -b "$1" "$BASE/mokinys/mokyklos-veiklos.php" | grep -q 'Visos mokyklos mugė'; }
sees "$JMS" || fail "mokyklos klasės mokinys nemato visos mokyklos veiklos"
sees "$JMX" || fail "mokytojo klasės mokinys nemato visos mokyklos veiklos"
# Mokytojas nebe šios mokyklos (ar mokykla atšaukta) – jo klasės mokinys veiklos nemato ir užsirašyti negali.
for change in "teachers SET school_status = NULL WHERE user_id = $sch_teacher" "schools SET approved_at = NULL WHERE id = $school_row"; do
  sql "UPDATE $change;"
  sees "$JMX" && fail "kitos mokyklos mokinys mato visos mokyklos veiklą"
  out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$whole}" "$JMX")
  [ "$(status "$out")" != 200 ] || fail "kitos mokyklos mokinys užsirašė: $out"
  sql "UPDATE teachers SET school_status = 'confirmed' WHERE user_id = $sch_teacher;
       UPDATE schools SET approved_at = NOW() WHERE id = $school_row;"
done
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$whole}" "$JMX")
grep -q '"spotsLeft":29' <<<"$out" || fail "mokinys neužsirašė į visos mokyklos veiklą: $out"
sql "DELETE FROM school_activities WHERE id = $whole;"
# Kol migracija 022 nepaleista, jungiklis irgi veikia: veikla įrašoma visoms dabartinėms mokyklos klasėms.
sql "DELETE FROM migrations WHERE name = '022_veikla_visai_mokyklai';"
curl -sf -b "$JMT" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"canSchoolWide":true' || fail "be migracijos 022 nerodomas jungiklis"
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Visos mokyklos mugė' true)" "$JMT")
[ "$(status "$out")" = 200 ] && grep -q '"schoolWide":true' <<<"$out" || fail "be migracijos 022 nesukurta veikla visai mokyklai: $out"
sees "$JMS" || fail "be migracijos 022 mokyklos mokinys nemato veiklos"
sees "$JMX" || fail "be migracijos 022 mokytojo klasės mokinys nemato veiklos"
classes=$(sql "SELECT GROUP_CONCAT(class_id ORDER BY class_id) FROM school_activity_classes ac
               JOIN school_activities a ON a.id = ac.activity_id WHERE a.title = 'Visos mokyklos mugė';")
[ "$classes" = "$(printf '%s\n' "$sch_class" "$t_class" | sort -n | paste -sd,)" ] || fail "veikla skirta ne tik šios mokyklos klasėms: $classes"
out=$(api mokytojas/mokyklos-veikla.php "$(wide 'Svetima veikla' true)" "$JMT2")
[ "$(status "$out")" != 200 ] || fail "be migracijos 022 nepatvirtintas mokytojas skyrė veiklą visai mokyklai: $out"
sql "DELETE FROM school_activities WHERE title = 'Visos mokyklos mugė';
     INSERT INTO migrations (name) VALUES ('022_veikla_visai_mokyklai');"
# Mokykla skiria veiklą visoms klasėms; valandas tvirtina mokinio klasės mokytojas, ne veiklos kūrėjas.
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Bendra talka\",\"date\":\"$(date +%F)\",\"time\":\"23:59\",\"hours\":1,\"spots\":30,\"classIds\":[$sch_class,$t_class]}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla neskyrė veiklos mokytojo klasei: $out"
shared=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$shared}" "$JMX")
grep -q '"spotsLeft":29' <<<"$out" || fail "mokytojo klasės mokinys neužsirašė: $out"
reg=$(sql "SELECT id FROM school_activity_registrations WHERE activity_id = $shared;")
out=$(api mokytojas/mokyklos-valanda.php "{\"action\":\"confirm\",\"id\":$reg}" "$JM")
[ "$(status "$out")" = 404 ] || fail "ne klasės mokytojas patvirtino valandas: $out"
curl -sf -b "$JMT" "$BASE/mokytojas/klases.php" | grep -q '"pending":\[{"id":'"$reg"',' || fail "klasės mokytojas nemato laukiančių valandų"
out=$(api mokytojas/mokyklos-valanda.php "{\"action\":\"confirm\",\"id\":$reg}" "$JMT")
[ "$(status "$out")" = 200 ] || fail "klasės mokytojas nepatvirtino valandų: $out"
# Mokytojo sukurtą mokyklos veiklą mokykla mato (tik peržiūrai, su mokytojo vardu), mokytojas – kaip savo.
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",\"title\":\"Mokytojos talka\",\"date\":\"$(date +%F)\",\"time\":\"23:59\",\"hours\":1,\"spots\":10,\"classIds\":[$t_class]}" "$JMT")
[ "$(status "$out")" = 200 ] || fail "mokytojas nesukūrė veiklos: $out"
out=$(curl -sf -b "$JM" "$BASE/mokytojas/mokyklos-veiklos.php")
grep -q '"teacherActivities":\[{"id":[0-9]*,"title":"Mokytojos talka".*"teacher":"Ona Mokytoja"' <<<"$out" ||
  fail "mokykla nemato savo mokytojo veiklos: $out"
curl -sf -b "$JMT2" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q 'Mokytojos talka' && fail "kitos mokyklos mokytojas mato veiklą"
curl -sf -b "$JMT" "$BASE/mokytojas/mokyklos-veiklos.php" | grep -q '"teacherActivities":\[\]' || fail "mokytojas gauna mokyklos sąrašą"
# Mokykla gali ištrinti savo ir patvirtinto savo mokytojo klasę, bet ne kitos mokyklos mokytojo.
sql "INSERT INTO classes (teacher_id, name, join_code) SELECT id, '9z', 'TRAAA3' FROM users WHERE email = '$SCH_T2';"
foreign_class=$(sql "SELECT id FROM classes WHERE join_code = 'TRAAA3';")
out=$(api mokykla/klase-trinti.php "{\"classId\":$foreign_class}" "$JM")
[ "$(status "$out")" = 404 ] || fail "mokykla ištrynė kitos mokyklos mokytojo klasę: $out"
out=$(api mokykla/klase-trinti.php "{\"classId\":$t_class}" "$JMT")
[ "$(status "$out")" = 403 ] || fail "mokytojas pasiekė mokyklos trynimą: $out"
out=$(api mokykla/klase-trinti.php "{\"classId\":$t_class}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla neištrynė mokytojo klasės: $out"
[ "$(sql "SELECT COUNT(*) FROM classes WHERE id = $t_class;")" = 0 ] || fail "mokytojo klasė neištrinta"
# Mokinys lieka be klasės, bet su paskyra ir patvirtintomis valandomis.
[ "$(sql "SELECT COUNT(*) FROM school_activity_registrations WHERE id = $reg;")" = 1 ] || fail "dingo mokinio valandos"
[ "$(sql "SELECT class_id IS NULL FROM students s JOIN users u ON u.id = s.user_id WHERE u.email = '$SCH_X';")" = 1 ] ||
  fail "mokinys vis dar ištrintoje klasėje"
out=$(api mokykla/klase-trinti.php "{\"classId\":$sch_class}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla neištrynė savo klasės: $out"
sql "DELETE FROM classes WHERE id = $foreign_class;"
# Atšaukus mokykla nebemato klasių ir mokytojas nebeatsiranda laukiančiųjų sąraše.
out=$(api mokykla/mokytojas.php "{\"action\":\"reject\",\"teacherId\":$sch_teacher}" "$JM")
[ "$(status "$out")" = 200 ] || fail "mokykla neatšaukė mokytojo: $out"
curl -sf -b "$JM" "$BASE/mokykla/mokytojai.php" | grep -q '"teachers":\[\]' || fail "atmestas mokytojas vis dar matomas"

echo "23b. mokykla kviečia mokytoją laišku: tik patvirtinta mokykla, su ribomis"
invite() { api mokykla/pakviesti.php "{\"email\":\"$1\"}" "${2:-$JM}"; }
out=$(invite 'naujas@pvz.lt' "$JMT")
[ "$(status "$out")" = 403 ] || fail "mokytojas išsiuntė kvietimą: $out"
out=$(invite 'naujas@pvz.lt' "$(mktemp)")
[ "$(status "$out")" = 401 ] || fail "neprisijungęs išsiuntė kvietimą: $out"
sql "UPDATE schools SET approved_at = NULL WHERE id = $school_row;"
out=$(invite 'naujas@pvz.lt')
[ "$(status "$out")" = 403 ] || fail "nepatvirtinta mokykla išsiuntė kvietimą: $out"
sql "UPDATE schools SET approved_at = NOW() WHERE id = $school_row;"
out=$(invite 'ne-pastas')
[ "$(status "$out")" = 422 ] || fail "kvietimas netinkamu adresu: $out"
sql "UPDATE teachers SET school_status = 'confirmed' WHERE user_id = $sch_teacher;"
out=$(invite "$SCH_T")
grep -q '"email":"sch.inviteAlready"' <<<"$out" || fail "pakviestas jau esantis mokytojas: $out"
sql "UPDATE teachers SET school_status = 'rejected' WHERE user_id = $sch_teacher;"
for address in naujas@pvz.lt NAUJAS@pvz.lt; do
  out=$(invite "$address")
  [ "$(status "$out")" = 200 ] || fail "kvietimas neišsiųstas: $out"
done
out=$(invite 'naujas@pvz.lt')
[ "$(status "$out")" = 429 ] && grep -q 'sch.inviteWait' <<<"$out" || fail "trečias kvietimas tuo pačiu adresu: $out"
sql "INSERT INTO rate_limits (bucket) SELECT CONCAT('invite:user:', (SELECT id FROM users WHERE email = '$SCH')) FROM seq_1_to_50;"
out=$(invite 'kitas@pvz.lt')
[ "$(status "$out")" = 429 ] && grep -q 'sch.inviteLimit' <<<"$out" || fail "mokykla viršijo kvietimų ribą: $out"
sql "DELETE FROM rate_limits WHERE bucket LIKE 'invite:%';"

echo "24. nepatvirtintas mokytojas nekuria klasių ir nemato mokinių; mokinys negali prisijungti prie jo klasės"
# Jonas Kitas (SCH_T2) – mokytojas, kurio nepatvirtino nei mokykla, nei komanda.
curl -sf -b "$JMT2" "$BASE/vartotojas.php" | grep -q '"teacherApproved":false' || fail "mokytojas nemato, kad nepatvirtintas"
out=$(api mokytojas/klase.php '{"action":"create","name":"5a"}' "$JMT2")
[ "$(status "$out")" = 403 ] && grep -q '"error":"tch.notApproved"' <<<"$out" || fail "nepatvirtintas mokytojas sukūrė klasę: $out"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JMT2" "$BASE/mokytojas/klases.php")
[ "$code" = 403 ] || fail "nepatvirtintas mokytojas mato klases: $code"
# Klasė, sukurta anksčiau (pvz., prieš šį pataisymą), mokiniui „neegzistuoja“.
sql "INSERT INTO classes (teacher_id, name, join_code) SELECT id, '5a', 'NPAAA2' FROM users WHERE email = '$SCH_T2';"
out=$(api mokinys/klase.php '{"code":"NPAAA2"}' "$JMS")
grep -q '"code":"join.error.notFound"' <<<"$out" || fail "mokinys prisijungė prie nepatvirtinto mokytojo klasės: $out"
# Komanda (admin) patvirtina mokytoją – tada jis gali dirbti, o mokinys prisijungti.
sql "DELETE FROM users WHERE email = 'admin-mokytoju@pvz.lt';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
       VALUES ('admin-mokytoju@pvz.lt', '$hash', 'admin', 'Adminas', 'Testas');"
JA="$(mktemp)"
admin_login admin-mokytoju@pvz.lt mokykla-slaptazodis "$JA"
curl -sf -b "$JA" "$BASE/admin/apzvalga.php" | grep -q '"name":"Jonas Kitas","school"' && fail "admin mato mokytojo prašymą be patvirtinto el. pašto"
out=$(api admin/patvirtinti.php "{\"type\":\"teacher\",\"id\":$other_teacher,\"approve\":true}" "$JMT2")
[ "$(status "$out")" = 403 ] || fail "mokytojas pats save patvirtino: $out"
out=$(api admin/patvirtinti.php "{\"type\":\"teacher\",\"id\":$other_teacher,\"approve\":true}" "$JA")
[ "$(status "$out")" = 409 ] || fail "admin patvirtino mokytoją be patvirtinto el. pašto: $out"
# Mokytojas patvirtina el. paštą nuoroda iš laiško; svetima ar neprisijungusi paskyra to padaryti negali.
curl -sf -b "$JMT2" "$BASE/vartotojas.php" | grep -q '"emailVerified":false' || fail "mokytojas nemato prašymo patvirtinti paštą"
verify=$(php -r 'echo bin2hex(random_bytes(32));')
sql "INSERT INTO email_verifications (user_id, token_hash, expires_at)
     VALUES ($other_teacher, SHA2('$verify', 256), NOW() + INTERVAL 1 DAY);
     UPDATE users SET email_verified_at = NULL WHERE id = $sch_teacher;"
confirm="{\"action\":\"confirm\",\"token\":\"$verify\"}"
[ "$(status "$(api el-pastas.php "$confirm" "$(mktemp)")")" = 401 ] || fail "neprisijungęs patvirtino paštą"
[ "$(status "$(api el-pastas.php "$confirm" "$JMT")")" = 403 ] || fail "svetima paskyra patvirtino paštą"
[ "$(status "$(api el-pastas.php '{"action":"confirm","token":"blogas"}' "$JMT2")")" = 404 ] || fail "bloga nuoroda tiko"
[ "$(status "$(api el-pastas.php "$confirm" "$JMT2")")" = 200 ] || fail "nuoroda nepatvirtino pašto"
[ "$(sql "SELECT COUNT(*) FROM email_verifications WHERE user_id = $other_teacher;")" = 0 ] || fail "panaudota nuoroda liko"
for i in 1 2 3; do [ "$(status "$(api el-pastas.php '{"action":"send"}' "$JMT")")" = 200 ] || fail "laiškas $i neišsiųstas"; done
[ "$(status "$(api el-pastas.php '{"action":"send"}' "$JMT")")" = 429 ] || fail "laiškų siuntimas neribojamas"
out=$(api admin/patvirtinti.php "{\"type\":\"teacher\",\"id\":$other_teacher,\"approve\":true}" "$JA")
[ "$(status "$out")" = 200 ] || fail "admin nepatvirtino mokytojo: $out"
curl -sf -b "$JA" "$BASE/admin/apzvalga.php" | grep -q '"name":"Jonas Kitas","school":"Kita gimnazija"' || fail "admin nemato mokytojų"
out=$(api mokytojas/klase.php '{"action":"create","name":"5b"}' "$JMT2")
[ "$(status "$out")" = 200 ] || fail "patvirtintas mokytojas nesukūrė klasės: $out"
out=$(api mokinys/klase.php '{"code":"NPAAA2"}' "$JMS")
[ "$(status "$out")" = 200 ] || fail "mokinys neprisijungė prie patvirtinto mokytojo klasės: $out"

echo "25. bandymų ribojimas duomenų bazėje: klasės kodų spėliojimas neapeinamas nauja sesija"
sql "DELETE FROM rate_limits;"
for i in $(seq 1 10); do api mokinys/klase.php '{"code":"ZZZZZZ"}' "$JMX" >/dev/null; done
# Nauja sesija (prisijungiama iš naujo) – ribojimas vis tiek galioja, nes jis susietas su mokiniu.
JMX2="$(mktemp)"
api prisijungti.php "{\"email\":\"$SCH_X\",\"password\":\"mokykla-slaptazodis\"}" "$JMX2" >/dev/null
out=$(api mokinys/klase.php '{"code":"ZZZZZZ"}' "$JMX2")
[ "$(status "$out")" = 429 ] || fail "spėliojimo ribojimas apeinamas nauja sesija: $out"
sql "DELETE FROM rate_limits;"

echo "25b. mokinio el. paštas: kol nepatvirtintas, naujo mokinio paskyra neveikia; ankstesnio tik paprašoma"
# Bandomajame režime registracija neišsaugoma, todėl mokinį įrašome tiesiai. SCH_X jau turi mokinio duomenis.
mail_student=$(sql "SELECT id FROM users WHERE email = '$SCH_X';")
sql "UPDATE users SET email_verified_at = NULL, created_at = '2026-12-27 00:00:00' WHERE id = $mail_student;"
links() { sql "SELECT COUNT(*) FROM email_verifications WHERE user_id = $mail_student;"; }
login_student() { api prisijungti.php "{\"email\":\"$SCH_X\",\"password\":\"mokykla-slaptazodis\"}" "$JMX" >/dev/null; }
login_student
[ "$(links)" = 1 ] || fail "prisijungus neišsiųsta patvirtinimo nuoroda"
hours=$(sql "SELECT ROUND(TIMESTAMPDIFF(MINUTE, NOW(), expires_at) / 60) FROM email_verifications WHERE user_id = $mail_student;")
[ "$hours" = 24 ] || fail "nuoroda galioja $hours val., o ne 24"
login_student
[ "$(links)" = 1 ] || fail "galiojant nuorodai prisijungus išsiųsta dar viena"
whoami "$JMX" | grep -q '"emailBlocked":true,"emailVerified":false' || fail "mokinys nemato prašymo patvirtinti paštą"
for path in veiklos klase skelbimai mokyklos-veiklos; do
  curl -s -b "$JMX" "$BASE/mokinys/$path.php" | grep -q '"error":"signup.needsEmail"' || fail "$path veikia be patvirtinto pašto"
done
for path in registracija mokyklos-registracija klase tevu-laiskas; do
  out=$(api "mokinys/$path.php" '{"action":"register","activityId":1,"code":"NPAAA2"}' "$JMX")
  [ "$(status "$out")" = 403 ] && grep -q '"error":"signup.needsEmail"' <<<"$out" || fail "$path veikia be patvirtinto pašto: $out"
done
# Anksčiau užsiregistravęs mokinys paprašomas patvirtinti, bet paskyra veikia.
sql "UPDATE users SET created_at = '2026-12-26 23:59:59' WHERE id = $mail_student;"
whoami "$JMX" | grep -q '"emailBlocked":false,"emailVerified":false' || fail "ankstesnis mokinys užblokuotas arba nepaprašytas"
curl -sf -b "$JMX" "$BASE/mokinys/veiklos.php" | grep -q '"ok":true' || fail "ankstesnio mokinio paskyra neveikia"
# Pasibaigusi nuoroda netinka, galiojanti – patvirtina ir antrą kartą nebeegzistuoja.
sql "UPDATE users SET created_at = '2026-12-27 00:00:00' WHERE id = $mail_student;"
verify=$(php -r 'echo bin2hex(random_bytes(32));')
confirm="{\"action\":\"confirm\",\"token\":\"$verify\"}"
sql "INSERT INTO email_verifications (user_id, token_hash, expires_at)
     VALUES ($mail_student, SHA2('$verify', 256), NOW() - INTERVAL 1 MINUTE);"
[ "$(status "$(api el-pastas.php "$confirm" "$JMX")")" = 404 ] || fail "pasibaigusi nuoroda tiko"
sql "UPDATE email_verifications SET expires_at = NOW() + INTERVAL 1 HOUR WHERE user_id = $mail_student;"
[ "$(status "$(api el-pastas.php "$confirm" "$JMX")")" = 200 ] || fail "mokinys nepatvirtino pašto"
[ "$(links)" = 0 ] || fail "panaudota nuoroda liko"
curl -sf -b "$JMX" "$BASE/mokinys/veiklos.php" | grep -q '"ok":true' || fail "patvirtinus paštą paskyra neveikia"

sql "DELETE FROM users WHERE email IN ('$SCH', '$SCH_T', '$SCH_T2', '$SCH_S', '$SCH_X', 'admin-mokytoju@pvz.lt');"
rm -f "$JM" "$JMT" "$JMT2" "$JMS" "$JMX" "$JMX2" "$JA"

echo "26. laiškai: cron įrašo priminimą mokiniui ir organizacijai, antrą kartą nekartoja; per naršyklę cron nepasiekiamas"
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/cron/laiskai.php")
[ "$code" = 404 ] || [ "$code" = 403 ] || fail "cron pasiekiamas per naršyklę: $code"
hash=$(php -r 'echo password_hash("laiskai-slaptazodis", PASSWORD_DEFAULT);')
soon_date=$(TZ=Europe/Vilnius date -d '+3 hours' +%F)
soon_time=$(TZ=Europe/Vilnius date -d '+3 hours' +%H:%M:00)
past=$(TZ=Europe/Vilnius date -d '-2 days' +%F)
sql "DELETE FROM users WHERE email IN ('laiskai-org@pvz.lt', 'laiskai-mokinys@pvz.lt');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('laiskai-org@pvz.lt', '$hash', 'organization', 'Ona', 'Laiškienė'),
       ('laiskai-mokinys@pvz.lt', '$hash', 'student', 'Tomas', 'Laiškas');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
       SELECT id, 'Laiškų NVO', '555555555', NOW() FROM users WHERE email = 'laiskai-org@pvz.lt';
     INSERT INTO activities (organization_id, title, category, district, address, activity_date, start_time,
                             spots, hours, description, status)
       SELECT o.id, t.title, 'animals', 'antakalnis', 'Antakalnio g. 1', t.d, t.tm, 5, 2, 'Bandymas', 'published'
       FROM organizations o
       JOIN (SELECT 'Greitai' AS title, '$soon_date' AS d, '$soon_time' AS tm
             UNION SELECT 'Jau įvyko', '$past', '10:00:00') t
       WHERE o.legal_code = '555555555';
     INSERT INTO activity_registrations (activity_id, student_id, created_at)
       SELECT a.id, u.id, NOW() - INTERVAL 3 DAY FROM activities a
       JOIN organizations o ON o.id = a.organization_id AND o.legal_code = '555555555'
       JOIN users u ON u.email = 'laiskai-mokinys@pvz.lt';"
php public/api/cron/laiskai.php >/dev/null || fail "cron nepasileido"
php public/api/cron/laiskai.php >/dev/null || fail "cron nepasileido antrą kartą"
runs=$(sql "SELECT COUNT(*) FROM cron_runs WHERE job = 'laiskai' AND ok = 1 AND finished_at IS NOT NULL;")
[ "$runs" -ge 2 ] || fail "cron paleidimai neįrašyti į cron_runs: $runs"
student_mail=$(sql "SELECT COUNT(*) FROM email_queue q JOIN users u ON u.id = q.user_id
                    WHERE u.email = 'laiskai-mokinys@pvz.lt' AND q.dedupe_key LIKE 'remind:a%';")
[ "$student_mail" = 1 ] || fail "mokinys gavo priminimų: $student_mail (tikėtasi 1)"
# Valandų priminimas siunčiamas nuo 10 val. Vilniaus laiku – anksčiau jo dar neturi būti.
org_mail=$(sql "SELECT COUNT(*) FROM email_queue q JOIN users u ON u.id = q.user_id
                WHERE u.email = 'laiskai-org@pvz.lt' AND q.dedupe_key LIKE 'remind-hours:a%';")
if [ "$(TZ=Europe/Vilnius date +%-H)" -ge 10 ]; then
  [ "$org_mail" = 1 ] || fail "organizacija gavo valandų priminimų: $org_mail (tikėtasi 1)"
else
  [ "$org_mail" = 0 ] || fail "valandų priminimas išsiųstas per anksti"
fi
# Pasisveikinimo laiškas gali nueiti svetimu adresu, todėl formoje įvesto teksto jame neturi būti.
php -r 'require "public/api/_lib/mail_templates.php";
  foreach (MAIL_TEMPLATES as $name => $texts) {
    if (str_starts_with($name, "welcome_") && str_contains($texts["lt"][1] . $texts["en"][1], "{place}")) exit(1);
  }' || fail "pasisveikinimo laiške yra formos tekstas"
sql "DELETE FROM users WHERE email IN ('laiskai-org@pvz.lt', 'laiskai-mokinys@pvz.lt');"
echo "27. įspėjimai prieš vasaros atostogas: mokytojui ir mokyklai vienas laiškas, ne įspėjimo laikotarpiu – nieko"
YEAR=$(date +%Y)
sql "DELETE FROM users WHERE email IN ('atsilieka-mokykla@pvz.lt', 'atsilieka-mokytojas@pvz.lt',
                                       'atsilieka-1@pvz.lt', 'atsilieka-2@pvz.lt');
     INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES
       ('atsilieka-mokykla@pvz.lt', '$hash', 'school', 'Rūta', 'Mokyklienė'),
       ('atsilieka-mokytojas@pvz.lt', '$hash', 'teacher', 'Jonas', 'Mokytojas'),
       ('atsilieka-1@pvz.lt', '$hash', 'student', 'Ada', 'Pirmoji'),
       ('atsilieka-2@pvz.lt', '$hash', 'student', 'Bea', 'Antroji');
     UPDATE users SET email_verified_at = NOW() WHERE role = 'student';
     INSERT INTO schools (user_id, name, legal_code, approved_at)
       SELECT id, 'Atsiliekančių gimnazija', '777777777', NOW() FROM users WHERE email = 'atsilieka-mokykla@pvz.lt';
     INSERT INTO teachers (user_id, school_name, school_id, school_status, approved_at)
       SELECT u.id, s.name, s.id, 'confirmed', NOW() FROM users u
       JOIN schools s ON s.legal_code = '777777777' WHERE u.email = 'atsilieka-mokytojas@pvz.lt';
     INSERT INTO classes (teacher_id, name, join_code, required_hours)
       SELECT id, '8z', 'ZZZ8ZZ', 10 FROM users WHERE email = 'atsilieka-mokytojas@pvz.lt';
     INSERT INTO students (user_id, school_name, grade, consent_by, consent_at, class_id)
       SELECT u.id, 'Atsiliekančių gimnazija', 8, 'self', NOW(), c.id FROM users u
       JOIN classes c ON c.join_code = 'ZZZ8ZZ' WHERE u.email IN ('atsilieka-1@pvz.lt', 'atsilieka-2@pvz.lt');"
# Valandos tik už einamuosius mokslo metus: Ada turi 12 val. praėjusiais mokslo metais (neįskaitoma),
# Bea – 10 val. šiais (norma įvykdyta).
YEAR_START=$(php -r 'require "public/api/_lib/school_year.php"; echo school_year_start();')
sql "INSERT INTO school_activities (teacher_id, title, activity_date, hours, spots)
       SELECT id, t.title, t.d, t.h, 5 FROM users
       JOIN (SELECT 'Pernai' AS title, '$YEAR_START' - INTERVAL 10 DAY AS d, 12 AS h
             UNION SELECT 'Šiemet', '$YEAR_START', 10) t
       WHERE email = 'atsilieka-mokytojas@pvz.lt';
     INSERT INTO school_activity_registrations (activity_id, student_id, status, hours)
       SELECT a.id, u.id, 'confirmed', a.hours FROM school_activities a
       JOIN users m ON m.id = a.teacher_id AND m.email = 'atsilieka-mokytojas@pvz.lt'
       JOIN users u ON u.email = IF(a.title = 'Pernai', 'atsilieka-1@pvz.lt', 'atsilieka-2@pvz.lt');"
lagging() {
  php -r 'require "public/api/_lib/mail_reminders.php";
          queue_lagging_reminders(new DateTimeImmutable($argv[1], new DateTimeZone("Europe/Vilnius")));' "$1"
}
lagging_mail() {
  sql "SELECT COUNT(*) FROM email_queue q JOIN users u ON u.id = q.user_id
       WHERE u.email = '$1' AND q.dedupe_key LIKE 'lagging:%';"
}
lagging "$YEAR-03-01 12:00" # daugiau nei 2 mėn. iki birželio 19 d. – dar per anksti
[ "$(lagging_mail atsilieka-mokytojas@pvz.lt)" = 0 ] || fail "įspėjimas išsiųstas per anksti"
lagging "$YEAR-05-02 12:00"
lagging "$YEAR-05-03 12:00" # antrą kartą tais pačiais metais nekartojame
[ "$(lagging_mail atsilieka-mokytojas@pvz.lt)" = 1 ] || fail "mokytojas negavo vieno įspėjimo"
[ "$(lagging_mail atsilieka-mokykla@pvz.lt)" = 1 ] || fail "mokykla negavo vieno įspėjimo"
body=$(sql "SELECT q.body FROM email_queue q JOIN users u ON u.id = q.user_id
            WHERE u.email = 'atsilieka-mokykla@pvz.lt' AND q.dedupe_key LIKE 'lagging:%';")
grep -q '8z (Jonas Mokytojas): 1 / 2, 0 h – 1' <<<"$body" || fail "mokyklos laiške nėra klasės eilutės: $body"
grep -q 'Ada\|Bea' <<<"$body" && fail "mokyklos laiške yra mokinių vardai"
sql "DELETE FROM users WHERE email IN ('atsilieka-mokykla@pvz.lt', 'atsilieka-mokytojas@pvz.lt',
                                       'atsilieka-1@pvz.lt', 'atsilieka-2@pvz.lt');"

echo "28. perkelta, atšaukta ir atkurta veikla: laiškai užsirašiusiems; be klasės likęs mokinys gali atsisakyti"
MOVE_ORG='perkelta-org@pvz.lt'
MOVE_TCH='perkelta-mokytojas@pvz.lt'
MOVE_ST='perkelta-mokinys@pvz.lt'
JO="$(mktemp)"
JT="$(mktemp)"
JS="$(mktemp)"
hash=$(php -r 'echo password_hash("perkelta-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$MOVE_ORG', '$MOVE_TCH', '$MOVE_ST');
     INSERT INTO users (email, password_hash, role, first_name, last_name, email_verified_at) VALUES
       ('$MOVE_ORG', '$hash', 'organization', 'Ona', 'Perkelianti', NOW()),
       ('$MOVE_TCH', '$hash', 'teacher', 'Tomas', 'Perkeliantis', NOW()),
       ('$MOVE_ST', '$hash', 'student', 'Ieva', 'Užsirašiusi', NOW());
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
       SELECT id, 'Perkelianti NVO', '987654399', NOW() FROM users WHERE email = '$MOVE_ORG';
     INSERT INTO teachers (user_id, school_name, approved_at)
       SELECT id, 'Perkėlimų gimnazija', NOW() FROM users WHERE email = '$MOVE_TCH';
     INSERT INTO classes (teacher_id, name, join_code) SELECT id, '6p', 'PERKA2' FROM users WHERE email = '$MOVE_TCH';
     INSERT INTO students (user_id, school_name, grade, consent_by, parent_email, consent_at, class_id)
       SELECT id, 'Perkėlimų gimnazija', 6, 'parent', 'tevai@pvz.lt', NOW(),
              (SELECT id FROM classes WHERE join_code = 'PERKA2') FROM users WHERE email = '$MOVE_ST';"
for pair in "$MOVE_ORG:$JO" "$MOVE_TCH:$JT" "$MOVE_ST:$JS"; do
  api prisijungti.php "{\"email\":\"${pair%%:*}\",\"password\":\"perkelta-slaptazodis\"}" "${pair#*:}" >/dev/null
done
# Kiek mokinys gavo tokių laiškų, pvz. move_mail changed:a
move_mail() {
  sql "SELECT COUNT(*) FROM email_queue q JOIN users u ON u.id = q.user_id
       WHERE u.email = '$MOVE_ST' AND q.dedupe_key LIKE '$1%';"
}
move_form() { # $1 – data, $2 – laikas, $3 – adresas
  echo "\"title\":\"Perkeliama veikla\",\"category\":\"animals\",\"district\":\"antakalnis\",\"address\":\"$3\",\"date\":\"$1\",\"time\":\"$2\",\"spots\":5,\"hours\":2,\"description\":\"Vedžiosime prieglaudos šunis parke.\""
}
day1=$(date -d '+20 days' +%F)
day2=$(date -d '+21 days' +%F)
out=$(api organizacija/veikla.php "{\"action\":\"create\",\"draft\":false,$(move_form "$day1" 10:00 'Senoji g. 1')}" "$JO")
org_act=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
[ -n "$org_act" ] || fail "perkeliamos veiklos kūrimas: $out"
out=$(api mokinys/registracija.php "{\"action\":\"register\",\"activityId\":$org_act}" "$JS")
[ "$(status "$out")" = 200 ] || fail "mokinys neužsirašė: $out"
api organizacija/veikla.php "{\"action\":\"update\",\"id\":$org_act,$(move_form "$day1" 10:00 'Senoji g. 1')}" "$JO" >/dev/null
[ "$(move_mail changed:a)" = 0 ] || fail "laiškas išsiųstas, nors laikas ir vieta nepasikeitė"
api organizacija/veikla.php "{\"action\":\"update\",\"id\":$org_act,$(move_form "$day2" 17:00 'Naujoji g. 2')}" "$JO" >/dev/null
[ "$(move_mail changed:a)" = 1 ] || fail "perkėlus veiklą mokinys laiško negavo"
body=$(sql "SELECT q.body FROM email_queue q JOIN users u ON u.id = q.user_id
            WHERE u.email = '$MOVE_ST' AND q.dedupe_key LIKE 'changed:a%';")
grep -q "$day2 17:00" <<<"$body" && grep -q 'Naujoji g. 2' <<<"$body" || fail "laiške nėra naujo laiko ar vietos: $body"
# Atšaukta, atkurta ir vėl atšaukta: laiškas kiekvieną kartą, bet pakartotas veiksmas jo nesiunčia.
for action in cancel cancel restore restore cancel restore; do
  api organizacija/veikla.php "{\"action\":\"$action\",\"id\":$org_act}" "$JO" >/dev/null
  sleep 1 # laiško raktas – sekundės tikslumu
done
[ "$(move_mail cancelled:a)" = 2 ] || fail "atšaukimo laiškų: $(move_mail cancelled:a) (tikėtasi 2)"
[ "$(move_mail restored:a)" = 2 ] || fail "atkūrimo laiškų: $(move_mail restored:a) (tikėtasi 2)"
# Mokyklos veikla: mokinys mato laiką, o perkėlus gauna laišką.
move_class=$(sql "SELECT id FROM classes WHERE join_code = 'PERKA2';")
move_school() { echo "\"title\":\"Perkeliama talka\",\"date\":\"$1\",\"time\":\"$2\",\"hours\":1,\"spots\":5,\"classIds\":[$move_class]"; }
out=$(api mokytojas/mokyklos-veikla.php "{\"action\":\"create\",$(move_school "$day1" 14:30)}" "$JT")
sch_act=$(sed -nE 's/.*"activity":\{"id":([0-9]+).*/\1/p' <<<"$out")
[ -n "$sch_act" ] || fail "perkeliamos talkos kūrimas: $out"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"register\",\"activityId\":$sch_act}" "$JS")
[ "$(status "$out")" = 200 ] || fail "mokinys neužsirašė į talką: $out"
curl -sf -b "$JS" "$BASE/mokinys/veiklos.php" | grep -q '"time":"14:30"' || fail "mokinys nemato mokyklos veiklos laiko"
body=$(sql "SELECT q.body FROM email_queue q JOIN users u ON u.id = q.user_id
            WHERE u.email = '$MOVE_ST' AND q.dedupe_key LIKE 'signup:s%';")
grep -q "$day1 14:30" <<<"$body" || fail "užsirašymo laiške nėra laiko: $body"
api mokytojas/mokyklos-veikla.php "{\"action\":\"update\",\"id\":$sch_act,$(move_school "$day1" 16:00)}" "$JT" >/dev/null
[ "$(move_mail changed:s)" = 1 ] || fail "perkėlus mokyklos veiklą mokinys laiško negavo"
for action in cancel cancel restore; do
  api mokytojas/mokyklos-veikla.php "{\"action\":\"$action\",\"id\":$sch_act}" "$JT" >/dev/null
done
[ "$(move_mail cancelled:s)" = 1 ] && [ "$(move_mail restored:s)" = 1 ] || fail "mokyklos veiklos atšaukimo ar atkūrimo laiškai"
# Laikas – Vilniaus, kad ir kokia būtų serverio laiko juosta: prieš pusvalandį prasidėjusi veikla jau uždaryta.
zone=$(php -d date.timezone=UTC -r 'require "public/api/_lib/config.php"; echo date_default_timezone_get();')
[ "$zone" = 'Europe/Vilnius' ] || fail "PHP laiko juosta: $zone"
curl -sf "$BASE/veiklos.php" | grep -q 'Perkeliama veikla' || fail "būsimos veiklos nėra viešai"
sql "UPDATE activities SET activity_date = '$(date -d '-30 minutes' +%F)', start_time = '$(date -d '-30 minutes' +%H:%M:00)' WHERE id = $org_act;"
curl -sf "$BASE/veiklos.php" | grep -q 'Perkeliama veikla' && fail "prasidėjusi veikla dar rodoma viešai"
out=$(api mokinys/registracija.php "{\"action\":\"cancel\",\"activityId\":$org_act}" "$JS")
[ "$(status "$out")" != 200 ] || fail "atsisakyta jau prasidėjusios veiklos: $out"
sql "UPDATE activities SET activity_date = '$day2', start_time = '17:00:00' WHERE id = $org_act;"
# Iš klasės pašalintas mokinys iki 14 m. naujai užsirašyti negali, bet atsisakyti – gali.
sql "UPDATE students s JOIN users u ON u.id = s.user_id SET s.class_id = NULL WHERE u.email = '$MOVE_ST';"
for path in registracija:$org_act mokyklos-registracija:$sch_act; do
  out=$(api "mokinys/${path%%:*}.php" "{\"action\":\"register\",\"activityId\":${path#*:}}" "$JS")
  grep -q '"error":"signup.needsClass"' <<<"$out" || fail "užsirašė be klasės: $out"
  out=$(api "mokinys/${path%%:*}.php" "{\"action\":\"cancel\",\"activityId\":${path#*:}}" "$JS")
  [ "$(status "$out")" = 200 ] || fail "be klasės neleista atsisakyti: $out"
done
left=$(sql "SELECT (SELECT COUNT(*) FROM activity_registrations WHERE activity_id = $org_act)
                 + (SELECT COUNT(*) FROM school_activity_registrations WHERE activity_id = $sch_act);")
[ "$left" = 0 ] || fail "atsisakius registracija liko"
out=$(api mokinys/mokyklos-registracija.php "{\"action\":\"cancel\",\"activityId\":$sch_act}" "$JS")
[ "$(status "$out")" = 404 ] || fail "atsisakyta svetimos veiklos: $out"
sql "DELETE FROM users WHERE email IN ('$MOVE_ORG', '$MOVE_TCH', '$MOVE_ST');"
rm -f "$JO" "$JT" "$JS"

echo "29. „Pranešk man“: adresas įrašomas tik patvirtinus, apie naujas veiklas – vienas laiškas per dieną"
# Migracija nepaleista – forma sąžiningai atsako klaida, ne sėkme.
SUB='{"action":"subscribe","email":"Pranesk@pvz.lt","ageOk":true,"lang":"lt"}'
sql "DELETE FROM rate_limits; DELETE FROM activity_subscribers;
     UPDATE migrations SET name = '024_laikinai' WHERE name = '024_veiklu_pranesimai';"
out=$(api pranesimai.php "$SUB")
sql "UPDATE migrations SET name = '024_veiklu_pranesimai' WHERE name = '024_laikinai';"
[ "$(status "$out")" = 503 ] || fail "be migracijos 024: $out"
out=$(api pranesimai.php '{"action":"subscribe","email":"pranesk@pvz.lt"}')
grep -q '"ageOk":"acts.errorAge"' <<<"$out" || fail "priimta be amžiaus: $out"
for i in 1 2 3; do
  out=$(api pranesimai.php "$SUB")
  [ "$(status "$out")" = 200 ] || fail "pranešimai $i: $out"
done
out=$(api pranesimai.php "$SUB")
[ "$(status "$out")" = 429 ] || fail "ketvirtas laiškas tam pačiam adresui: $out"
[ "$(sql "SELECT COUNT(*) FROM activity_subscribers WHERE email = 'pranesk@pvz.lt' AND confirmed_at IS NULL;")" = 1 ] \
  || fail "adresas neįrašytas vieną kartą"

sql "DELETE FROM users WHERE email = 'pranesk-org@pvz.lt';
     INSERT INTO users (email, password_hash, role, first_name, last_name)
       VALUES ('pranesk-org@pvz.lt', '$hash', 'organization', 'Ona', 'Pranešėja');
     INSERT INTO organizations (user_id, name, legal_code, approved_at)
       SELECT id, 'Pranešimų NVO', '888888888', NOW() FROM users WHERE email = 'pranesk-org@pvz.lt';"
add_activity() { # add_activity <pavadinimas> <status>
  sql "INSERT INTO activities (organization_id, title, category, district, address, activity_date, start_time,
                               spots, hours, description, status)
       SELECT id, '$1', 'animals', 'antakalnis', 'Antakalnio g. 1', CURDATE() + INTERVAL 20 DAY, '10:00', 5, 2,
              'Bandymas', '$2' FROM organizations WHERE legal_code = '888888888';"
}
announce() {
  php -r 'require "public/api/_lib/mail_reminders.php";
          announce_new_activities(new DateTimeImmutable($argv[1], new DateTimeZone("Europe/Vilnius")));' "$1"
}
new_mail() { sql "SELECT COUNT(*) FROM email_queue WHERE dedupe_key LIKE 'new-activities:%';"; }
day() { date -d "+$1 days" +%F; }

add_activity 'Pirma nauja' published
add_activity 'Slaptas juodraštis' draft
sql "UPDATE activities SET announced_at = NULL;"
announce "$(day 1) 17:00"
[ "$(new_mail)" = 0 ] || fail "laiškas išsiųstas nepatvirtintam adresui"

confirm=$(php -r 'echo bin2hex(random_bytes(32));')
sql "UPDATE activity_subscribers SET confirm_token_hash = SHA2('$confirm', 256);
     UPDATE activities SET announced_at = NULL;"
out=$(api pranesimai.php '{"action":"confirm","token":"neteisingas"}')
[ "$(status "$out")" = 404 ] || fail "neteisinga nuoroda: $out"
out=$(api pranesimai.php '{"action":"confirm","token":"'"$confirm"'"}')
[ "$(status "$out")" = 200 ] || fail "patvirtinimas: $out"

announce "$(day 2) 15:59" # dar per anksti
[ "$(new_mail)" = 0 ] || fail "laiškas išsiųstas anksčiau nei 16 val."
announce "$(day 2) 16:10"
add_activity 'Antra nauja' published
announce "$(day 2) 17:10" # tą pačią dieną antro laiško nėra, veikla laukia rytojaus
[ "$(new_mail)" = 1 ] || fail "tikėtasi vieno laiško per dieną: $(new_mail)"
body=$(sql "SELECT body FROM email_queue WHERE dedupe_key LIKE 'new-activities:%';")
grep -q 'Pirma nauja' <<<"$body" || fail "laiške nėra naujos veiklos: $body"
grep -q 'Slaptas juodraštis' <<<"$body" && fail "laiške yra juodraštis"
announce "$(day 3) 16:10"
announce "$(day 4) 16:10" # naujų nėra – laiško nėra
[ "$(new_mail)" = 2 ] || fail "antra veikla: tikėtasi 2 laiškų, yra $(new_mail)"

# Atsisakius dingsta ir adresas, ir jo laiškai. Antras paspaudimas – ne klaida.
unsubscribe=$(sql "SELECT unsubscribe_token FROM activity_subscribers;")
grep -q "atsisakyti=$unsubscribe" <<<"$body" || fail "laiške nėra atsisakymo nuorodos"
for i in 1 2; do
  out=$(api pranesimai.php '{"action":"unsubscribe","token":"'"$unsubscribe"'"}')
  [ "$(status "$out")" = 200 ] || fail "atsisakymas $i: $out"
done
[ "$(sql "SELECT COUNT(*) FROM activity_subscribers;")$(new_mail)" = 00 ] || fail "atsisakius liko duomenų"

# Saugojimo terminai: nepatvirtintas – 48 val., patvirtintas – 12 mėn.
sql "INSERT INTO activity_subscribers (email, confirm_token_hash, confirm_expires_at, confirmed_at, unsubscribe_token) VALUES
       ('laukia@pvz.lt', 'a', NOW() + INTERVAL 1 HOUR, NULL, 'a'), ('pasibaige@pvz.lt', 'b', NOW() - INTERVAL 1 HOUR, NULL, 'b'),
       ('galioja@pvz.lt', 'c', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 364 DAY, 'c'),
       ('senas@pvz.lt', 'd', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 366 DAY, 'd');"
php -r 'require "public/api/_lib/activity_subscriptions.php"; purge_subscribers();'
left=$(sql "SELECT GROUP_CONCAT(email ORDER BY email) FROM activity_subscribers;")
[ "$left" = "galioja@pvz.lt,laukia@pvz.lt" ] || fail "saugojimo terminai: liko $left"
sql "DELETE FROM activity_subscribers; DELETE FROM users WHERE email = 'pranesk-org@pvz.lt'; DELETE FROM rate_limits;"

echo "30. mokinio paskyra: mokykla ir klasė, slaptažodis, trynimas; tėvams pranešame tik apie iki 14 m. mokinį"
OWN='savo-paskyra@pvz.lt'
OWN_JR='savo-jaunesnis@pvz.lt'
OWN_TCH='savo-mokytojas@pvz.lt'
JO="$(mktemp)"
JO2="$(mktemp)"
JR="$(mktemp)"
JT="$(mktemp)"
hash=$(php -r 'echo password_hash("savo-slaptazodis", PASSWORD_DEFAULT);')
sql "DELETE FROM users WHERE email IN ('$OWN', '$OWN_JR', '$OWN_TCH');
     INSERT INTO users (email, password_hash, role, first_name, last_name, email_verified_at) VALUES
       ('$OWN', '$hash', 'student', 'Saulė', 'Savarankė', NOW()), ('$OWN_JR', '$hash', 'student', 'Jonė', 'Mažoji', NOW()),
       ('$OWN_TCH', '$hash', 'teacher', 'Tadas', 'Mokantis', NOW());
     INSERT INTO teachers (user_id, school_name, approved_at)
       SELECT id, 'Sena gimnazija', NOW() FROM users WHERE email = '$OWN_TCH';
     INSERT INTO classes (teacher_id, name, join_code) SELECT id, '9s', 'SAVAA2' FROM users WHERE email = '$OWN_TCH';
     INSERT INTO students (user_id, school_name, grade, birth_year, consent_by, parent_email, consent_at, class_id)
       SELECT id, 'Sena gimnazija', 9, YEAR(NOW()) - 16, 'parent', 'vyresnio-tevai@pvz.lt', NOW(),
              (SELECT id FROM classes WHERE join_code = 'SAVAA2') FROM users WHERE email = '$OWN'
       UNION SELECT id, 'Sena gimnazija', 6, YEAR(NOW()) - 12, 'parent', 'jaunesnio-tevai@pvz.lt', NOW(), NULL
       FROM users WHERE email = '$OWN_JR';"
own_login() { api prisijungti.php "{\"email\":\"$1\",\"password\":\"$2\"}" "$3"; } # <el. paštas> <slaptažodis> <slapukai>
for pair in "$OWN:$JO" "$OWN:$JO2" "$OWN_JR:$JR" "$OWN_TCH:$JT"; do
  [ "$(status "$(own_login "${pair%%:*}" savo-slaptazodis "${pair#*:}")")" = 200 ] || fail "neprisijungė ${pair%%:*}"
done
for path in profilis slaptazodis trinti-paskyra; do
  [ "$(status "$(api "mokinys/$path.php" '{}' "$(mktemp)")")" = 401 ] || fail "$path veikia neprisijungus"
  [ "$(status "$(api "mokinys/$path.php" '{"password":"savo-slaptazodis"}' "$JT")")" = 403 ] || fail "$path veikia mokytojui"
  code=$(curl -s -o /dev/null -w '%{http_code}' -b "$JO" -X POST -d '{}' "$BASE/mokinys/$path.php")
  [ "$code" = 403 ] || fail "$path veikia be CSRF: $code"
done

# Mokykla ir klasė: keičiama tik savo, o mokytojo klasė lieka.
out=$(api mokinys/profilis.php '{"placeName":"A","grade":13}' "$JO")
grep -q '"placeName":"register.errorPlaceName","grade":"register.errorGrade"' <<<"$out" || fail "priimti blogi duomenys: $out"
out=$(api mokinys/profilis.php '{"placeName":"Nauja gimnazija","grade":"10"}' "$JO")
[ "$(status "$out")" = 200 ] || fail "mokykla nepakeista: $out"
whoami "$JO" | grep -q '"schoolName":"Nauja gimnazija","grade":10' || fail "nauja mokykla nerodoma"
[ "$(sql "SELECT COUNT(*) FROM students WHERE school_name = 'Nauja gimnazija';")" = 1 ] || fail "pakeisti ir kiti mokiniai"
curl -s -b "$JO" "$BASE/mokinys/klase.php" | grep -q '"name":"9s"' || fail "pakeitus mokyklą dingo mokytojo klasė"

# Slaptažodis: reikia dabartinio, kiti įrenginiai atjungiami, šis lieka.
out=$(api mokinys/slaptazodis.php '{"currentPassword":"blogas-spejimas","password":"naujas-savo-9"}' "$JO")
grep -q '"currentPassword":"account.errorPassword"' <<<"$out" || fail "pakeista be dabartinio slaptažodžio: $out"
out=$(api mokinys/slaptazodis.php '{"currentPassword":"savo-slaptazodis","password":"password123"}' "$JO")
grep -q '"password":"register.errorPasswordWeak"' <<<"$out" || fail "priimtas silpnas slaptažodis: $out"
out=$(api mokinys/slaptazodis.php '{"currentPassword":"savo-slaptazodis","password":"naujas-savo-9"}' "$JO")
[ "$(status "$out")" = 200 ] || fail "slaptažodis nepakeistas: $out"
whoami "$JO" | grep -q 'Saulė' || fail "pakeitus slaptažodį atjungtas tas pats įrenginys"
whoami "$JO2" | grep -q '"user":null' || fail "kitas įrenginys liko prijungtas"
[ "$(status "$(own_login "$OWN" savo-slaptazodis "$JO2")")" = 401 ] || fail "senas slaptažodis vis dar tinka"

# Trynimas: spėjimai ribojami, ištrinama tik sava paskyra, laiškas – tik jaunesnio tėvams.
sql "DELETE FROM login_attempts;"
for i in 1 2 3 4 5; do
  [ "$(status "$(api mokinys/trinti-paskyra.php '{"password":"spejimas"}' "$JO")")" = 422 ] || fail "spėjimas $i"
done
out=$(api mokinys/trinti-paskyra.php '{"password":"naujas-savo-9"}' "$JO")
[ "$(status "$out")" = 429 ] || fail "slaptažodžio spėjimai neribojami: $out"
sql "DELETE FROM login_attempts;"
[ "$(status "$(api mokinys/trinti-paskyra.php '{"password":"naujas-savo-9"}' "$JO")")" = 200 ] || fail "paskyra neištrinta"
whoami "$JO" | grep -q '"user":null' || fail "ištrynus paskyrą liko prijungtas"
[ "$(sql "SELECT COUNT(*) FROM users WHERE email IN ('$OWN', '$OWN_JR');")" = 1 ] || fail "ištrinta ne ta paskyra"
[ "$(status "$(api mokinys/trinti-paskyra.php '{"password":"savo-slaptazodis"}' "$JR")")" = 200 ] || fail "jaunesnis neištrynė paskyros"
[ "$(sql "SELECT COUNT(*) FROM students WHERE school_name IN ('Sena gimnazija', 'Nauja gimnazija');")" = 0 ] || fail "liko mokinio duomenų"
grep -a -q 'jaunesnio-tevai@pvz.lt' "$API_LOG" || fail "tėvams nepranešta apie ištrintą paskyrą"
grep -a -q 'vyresnio-tevai@pvz.lt' "$API_LOG" && fail "pranešta vyresnio nei 14 m. mokinio tėvams"
sql "DELETE FROM users WHERE email = '$OWN_TCH'; DELETE FROM login_attempts;"
rm -f "$JO" "$JO2" "$JR" "$JT"

echo "Viskas gerai."
