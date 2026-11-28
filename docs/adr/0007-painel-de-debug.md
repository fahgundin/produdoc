# 0007 — Painel de debug só para desenvolvimento

**Status:** aceita (2026-11-28)

## Contexto

A #32 pede uma ferramenta para os desenvolvedores testarem a ligação entre o WhatsApp, a API, a ficha e o
painel do intermediário, sem mensagens reais. Ela não pode virar uma porta dos fundos em produção, nem
duplicar regra de negócio.

## Decisão

- **App separado `apps/debug`** (React + Vite, só `vite dev`, escutando em `127.0.0.1:5174`), que fala com
  a API apenas pelos contratos. Assim ele nunca entra no build do painel. Nova regra na arquitetura:
  `debug-so-fala-por-contrato`.
- **Rotas `/debug/*` registradas só por `configDoDebug`:** `DEBUG_PAINEL=sim`, fora de produção e com
  dados fictícios. Acesso só pela máquina local ou com `DEBUG_TOKEN`; o login de intermediário não vale aqui.
- **Mesmo processamento:** o webhook passou a usar `processarWebhook`, que o debug também usa. As ações do
  intermediário passam pelos mesmos casos de uso.
- **Adaptadores de desenvolvimento** (mensageiro que só captura, transcritor com o texto informado) e
  **rastreamento** das portas por proxy com `AsyncLocalStorage`, ligados só na raiz de composição. O
  estado compartilhado do debug fica em `apps/api/src/desenvolvimento/`. Nova regra
  `desenvolvimento-nao-vaza`: só a composição, o servidor e as rotas de debug usam esse código.
- **Contrato v1.1.0** (compatível): rotas `/debug/*` com esquema de segurança próprio (`x-debug-token`).

## Consequências

- O webhook agora isola falhas por mensagem e sempre responde 200, para evitar reenvio em lote pela Meta.
- Cada funcionalidade nova (áudio real, fotos, extração, validação) precisa ganhar o seu lugar no debug e
  no rastreamento ao ser entregue.
- Conversas e execuções do debug ficam só em memória.
