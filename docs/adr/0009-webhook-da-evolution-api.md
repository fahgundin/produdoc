# 0009 — Webhook e envio pela Evolution API (contrato 2.0.0)

**Status:** aceita (2026-11-28)

## Contexto

O canal passou a ser a Evolution API v2.3.8 (DECISOES.md; [docs/integracoes/whatsapp.md](../integracoes/whatsapp.md)).
O webhook da Cloud API deixa de ter uso. A Evolution não assina o corpo, reenvia em caso de erro e o
número usado pode ser bloqueado se se comportar como robô de disparo.

## Decisão

- **Contrato incompatível, 2.0.0:** `POST /webhooks/whatsapp` passa a receber o formato `messages.upsert`;
  `GET /webhooks/whatsapp` (verificação da Meta) e `WHATSAPP_VERIFY_TOKEN` deixam de existir.
- **Segredo em cabeçalho** (`x-webhook-secret`, `EVOLUTION_WEBHOOK_SECRET`), configurado no webhook da
  instância. Sem segredo configurado, tudo é recusado com 401.
- **200 antes de atender.** Fila de entrada (uma mensagem por vez, na ordem) e ids já vistos (`key.id`,
  últimos 5.000) ficam em memória, no adaptador de entrada.
- **Envio** (`MensageiroEvolution`): uma mensagem por vez, no máximo 20 por minuto, `delay` variável de
  cerca de 1 a 8 s conforme o texto, sem reenvio.
- **Nono dígito:** `Telefone` guarda a forma recebida e a busca por telefone reconhece as duas.

## Consequências

- Reiniciar a API perde as mensagens aceitas e ainda não atendidas, e esquece os ids vistos. Falha no
  atendimento também perde a mensagem, porque já respondemos 200. Suficiente para a demonstração; um
  piloto precisa de fila persistente.
- A espera do envio vale também para o aviso disparado pelo painel: a resposta ao intermediário demora
  alguns segundos a mais.
- Ficha criada pelo painel com o nono dígito recebe avisos nessa forma, que pode não ser o identificador
  do WhatsApp. Falta confirmar com a instância.
- O segredo trafega sem TLS entre Evolution e API: as duas devem ficar na mesma máquina ou rede privada.
