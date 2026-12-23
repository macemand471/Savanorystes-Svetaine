#!/usr/bin/env bash
# Įkelia dist/ į Hostinger šifruotu ryšiu (rsync per SSH). Paleidžia .github/workflows/deploy-hostinger.yml.
#   scripts/ikelti.sh --bandymas   tik parodo, ką pakeistų, serveryje nieko nekeičia
#   scripts/ikelti.sh              įkelia
# Reikia: SSH_HOST, SSH_PORT, SSH_USER, SSH_KEY (privatus raktas), REMOTE_DIR (svetainės aplankas serveryje).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
known_hosts="${KNOWN_HOSTS:-$root/scripts/hostinger_known_hosts}"

for name in SSH_HOST SSH_PORT SSH_USER SSH_KEY REMOTE_DIR; do
  if [ -z "${!name:-}" ]; then
    echo "KLAIDA: nenurodyta $name (GitHub -> Settings -> Secrets and variables -> Actions)" >&2
    exit 1
  fi
done

# Serverio tapatybė: raktas įrašytas saugykloje, kad apsimetėlis negautų mūsų failų. Kol jo nėra, parodome, ką
# įrašyti (tai viešas raktas, ne paslaptis), ir sustojame.
if ! grep -q '^hostinger ' "$known_hosts" 2>/dev/null; then
  echo "Serverio raktas dar neįrašytas. Į scripts/hostinger_known_hosts įrašykite:"
  ssh-keyscan -T 15 -p "$SSH_PORT" -t ed25519,ecdsa,rsa "$SSH_HOST" 2>/dev/null | awk '!/^#/ { print "hostinger", $2, $3 }'
  exit 1
fi

key_file="$(mktemp)" # mktemp failą sukuria tik savininkui skaitomą
trap 'rm -f "$key_file"' EXIT
printf '%s\n' "$SSH_KEY" | tr -d '\r' > "$key_file"

ssh_command="ssh -i $key_file -p $SSH_PORT -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20
  -o HostKeyAlias=hostinger -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$known_hosts"
ssh_command="${ssh_command//$'\n'/ }"
target="$SSH_USER@$SSH_HOST"

# Prieš keisdami įsitikiname, kad tai tikrai svetainės aplankas, o ne kitas dėl rašybos klaidos.
if ! $ssh_command "$target" "test -f '$REMOTE_DIR/api/busena.php'"; then
  echo "KLAIDA: neprisijungta arba aplanke $REMOTE_DIR nėra svetainės" >&2
  exit 1
fi

options=(--recursive --links --perms --chmod=D755,F644 --checksum --compress --itemize-changes --stats)
# Pašalintus failus (pvz., seną PHP) ištriname ir serveryje, bet tik savo aplankuose. Aukščiausio lygio failų ir
# svetimų aplankų neliečiame. Žemėlapio irgi: jei jo sukurti nepavyko, serveryje lieka ankstesnis.
options+=(--delete-after --filter='protect /*' --filter='protect /zemelapis/**')
if [ "${1:-}" = '--bandymas' ]; then
  echo "BANDYMAS: serveryje nieko nekeičiame"
  options+=(--dry-run)
fi

rsync "${options[@]}" --rsh="$ssh_command" "$root/dist/" "$target:$REMOTE_DIR/"
