#!/usr/bin/env bash
# Simula uma mensagem de texto da WhatsApp Cloud API chegando ao webhook local.
# Assina o corpo com WHATSAPP_APP_SECRET, como a Meta faz (X-Hub-Signature-256).
#
# Uso (a partir da pasta backend):
#   ./simular-whatsapp.sh                      # telefone falso, texto "oi"
#   ./simular-whatsapp.sh 5500000000000 "oi"
#   ./simular-whatsapp.sh 5500000000000 "quero a segunda via do boleto"
#
# Variáveis opcionais: URL (padrão http://localhost:8080), ENV_FILE (padrão ./.env)

set -euo pipefail

TELEFONE="${1:-5500000000000}"
TEXTO="${2:-oi}"
URL="${URL:-http://localhost:8080}"
ENV_FILE="${ENV_FILE:-.env}"

if [[ ! -f "$ENV_FILE" ]]; then
	echo "Arquivo $ENV_FILE não encontrado. Rode este script de dentro da pasta backend." >&2
	exit 1
fi

# Lê um valor do .env sem usar 'source' (o arquivo não é um script shell).
ler_env() {
	grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
}

SECRET="$(ler_env WHATSAPP_APP_SECRET)"
PHONE_ID="$(ler_env WHATSAPP_PHONE_NUMBER_ID)"

if [[ -z "$SECRET" ]]; then
	echo "WHATSAPP_APP_SECRET está vazio no $ENV_FILE." >&2
	exit 1
fi
# O backend ignora eventos de outro número; sem ID configurado ele aceita qualquer um.
PHONE_ID="${PHONE_ID:-123456789012345}"

# Escapa aspas e barras para o texto caber dentro do JSON.
TEXTO_JSON="$(printf '%s' "$TEXTO" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"

# O id muda a cada execução: o backend descarta mensagens com id repetido.
MSG_ID="wamid.SIMULADO.$(date +%s%N)"
AGORA="$(date +%s)"

CORPO=$(printf '{"object":"whatsapp_business_account","entry":[{"id":"0","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15551947758","phone_number_id":"%s"},"contacts":[{"profile":{"name":"Cliente Simulado"},"wa_id":"%s"}],"messages":[{"from":"%s","id":"%s","timestamp":"%s","type":"text","text":{"body":"%s"}}]}}]}]}' \
	"$PHONE_ID" "$TELEFONE" "$TELEFONE" "$MSG_ID" "$AGORA" "$TEXTO_JSON")

ASSINATURA="sha256=$(printf '%s' "$CORPO" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')"

echo "Enviando para $URL/api/webhooks/whatsapp (telefone $TELEFONE, texto: $TEXTO)"
STATUS=$(curl -s -o /tmp/simulacao-resposta.txt -w '%{http_code}' \
	-X POST "$URL/api/webhooks/whatsapp" \
	-H 'Content-Type: application/json' \
	-H "X-Hub-Signature-256: $ASSINATURA" \
	--data-binary "$CORPO")

echo "Status: $STATUS  Resposta: $(cat /tmp/simulacao-resposta.txt)"
case "$STATUS" in
	200) echo "OK. Veja a conversa em $URL/api/fila ou no painel do frontend." ;;
	403) echo "403: assinatura recusada. O WHATSAPP_APP_SECRET do .env difere do usado pelo backend (reinicie-o após editar o .env)." ;;
	503) echo "503: faltam variáveis no backend. Confira WHATSAPP_APP_SECRET e reinicie." ;;
	*)   echo "Status inesperado. Veja o log do backend." ;;
esac
