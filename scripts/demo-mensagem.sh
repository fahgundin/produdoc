#!/usr/bin/env bash
# Faz uma mensagem de um agricultor FICTÍCIO chegar à API da demonstração (docs/demo.md).
#
#   ./scripts/demo-mensagem.sh "Oi"
#
# Variáveis: DEMO_PORTA_API (3333), DEMO_TELEFONE (5565999990901, da faixa fictícia 0900..0999).
set -euo pipefail

[[ $# -eq 1 ]] || { echo 'Uso: ./scripts/demo-mensagem.sh "texto da mensagem"' >&2; exit 2; }
telefone=${DEMO_TELEFONE:-5565999990901}
[[ $telefone =~ ^55659999909[0-9]{2}$ ]] || { echo 'DEMO_TELEFONE deve ser fictício (55659999909xx).' >&2; exit 2; }

texto=${1//\\/\\\\}
texto=${texto//\"/\\\"}

curl -sS --fail-with-body -X POST "http://127.0.0.1:${DEMO_PORTA_API:-3333}/webhooks/whatsapp" \
  -H 'content-type: application/json' -H 'x-webhook-secret: segredo-da-demo' \
  -d '{"event":"messages.upsert","instance":"produdoc","data":{"key":{"remoteJid":"'"$telefone"'@s.whatsapp.net","fromMe":false,"id":"demo-'"$(date +%s%N)"'"},"pushName":"Produtor de Demonstração","message":{"conversation":"'"$texto"'"}}}'
echo 'Mensagem entregue. A resposta do bot aparece na linha do tempo da ficha, no painel.'
