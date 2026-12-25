#!/usr/bin/env bash
# Skapar ett eget rotcertifikat (en gång) och ett servercertifikat för spelet.
# Kör igen för att förnya servercertifikatet. Rotcertifikatet på datorerna behöver då inte bytas.
set -euo pipefail
cd "$(dirname "$0")"
las() { [ -f .env ] && sed -n "s/^$1=//p" .env | tail -1 | tr -d "\r\"'" || true; }
NAME="$(las SERVER_NAME)"; NAME="${NAME:-docker.home.arpa}"
IP="$(las SERVER_IP)"; IP="${IP:-192.168.50.12}"
umask 077
mkdir -p secrets/ca secrets/server
if [ ! -f secrets/ca/rot.key ]; then
  # Rotcertifikatet får bara intyga det här namnet och den här adressen. Även om nyckeln
  # skulle läcka går den alltså inte att använda för att låtsas vara en annan webbplats.
  openssl ecparam -name prime256v1 -genkey -noout -out secrets/ca/rot.key
  openssl req -x509 -new -key secrets/ca/rot.key -sha256 -days 3650 -out secrets/ca/snospurten-rot.crt \
    -subj "/CN=Snospurten hemma" -config <(printf '%s\n' '[req]' 'distinguished_name=dn' 'x509_extensions=ca' '[dn]' '[ca]' \
      'basicConstraints=critical,CA:TRUE,pathlen:0' 'keyUsage=critical,keyCertSign,cRLSign' 'subjectKeyIdentifier=hash' \
      "nameConstraints=critical,permitted;DNS:$NAME,permitted;IP:$IP/255.255.255.255")
fi
openssl ecparam -name prime256v1 -genkey -noout -out secrets/server/server.key.ny
openssl req -new -key secrets/server/server.key.ny -subj "/CN=$NAME" -out secrets/ca/server.csr
openssl x509 -req -in secrets/ca/server.csr -CA secrets/ca/snospurten-rot.crt -CAkey secrets/ca/rot.key -CAcreateserial -sha256 -days 820 \
  -out secrets/server/server.crt.ny -extfile <(printf '%s\n' "subjectAltName=DNS:$NAME,IP:$IP" 'basicConstraints=critical,CA:FALSE' \
    'keyUsage=critical,digitalSignature' 'extendedKeyUsage=serverAuth' 'authorityKeyIdentifier=keyid') 2>/dev/null
if ! openssl verify -CAfile secrets/ca/snospurten-rot.crt secrets/server/server.crt.ny >/dev/null; then
  rm -f secrets/server/*.ny
  echo "Namnet eller IP-adressen har ändrats sedan rotcertifikatet skapades." >&2
  echo "Flytta undan mappen secrets/ca, kör igen och installera det nya rotcertifikatet på datorerna." >&2
  exit 1
fi
mv secrets/server/server.key.ny secrets/server/server.key
mv secrets/server/server.crt.ny secrets/server/server.crt
chmod 644 secrets/ca/snospurten-rot.crt
echo "Klart: certifikat för $NAME och $IP, giltigt till $(openssl x509 -in secrets/server/server.crt -noout -enddate | cut -d= -f2)."
echo "Installera secrets/ca/snospurten-rot.crt på datorerna ni spelar på."
