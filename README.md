# Produdoc

Ficha única da família agricultora para a **prontidão documental para o crédito rural**:
o agricultor é atendido pelo **WhatsApp** (texto e áudio, um passo por vez) e o intermediário
(técnico, consultor de banco, cooperativa, órgão público, ONG) trabalha num **painel**.

- Pesquisa que fundamenta o projeto: [desafio3-hackathon-impacthub](https://github.com/fahgundin/desafio3-hackathon-impacthub)
- Escopo do produto e do MVP: [PROJETO.md](PROJETO.md)
- **Regras de colaboração (humanos e agentes de IA): [AGENTS.md](AGENTS.md)**
- Arquitetura: [docs/arquitetura](docs/arquitetura/README.md) · Contratos: [docs/contratos](docs/contratos/README.md) · Decisões: [docs/adr](docs/adr/) e [DECISOES.md](DECISOES.md)

## Começando

Requisitos: Node 24+ e pnpm 11 (`corepack enable`).

```bash
git clone git@github.com:fahgundin/produdoc.git
cd produdoc
pnpm install
cp .env.exemplo .env
pnpm dev          # API em http://localhost:3333 · painel em http://localhost:5173
pnpm verificar    # tudo o que o CI roda
```

A API sobe com três famílias **fictícias** de MT. As mensagens que iriam para o WhatsApp aparecem no log.

Simular uma mensagem de WhatsApp chegando:

```bash
curl -X POST localhost:3333/webhooks/whatsapp -H 'content-type: application/json' -d '{
  "object":"whatsapp_business_account",
  "entry":[{"changes":[{"value":{
    "contacts":[{"wa_id":"5565999990077","profile":{"name":"Seu Zé"}}],
    "messages":[{"from":"5565999990077","id":"w1","timestamp":"1","type":"text","text":{"body":"oi"}}]
  }}]}]}'
```

## Como contribuir

Toda mudança segue **issue → branch → pull request** (a `main` é protegida). Leia o [AGENTS.md](AGENTS.md),
e peça ao seu agente (Claude Code, Codex, Cursor, Copilot, Gemini) para lê-lo antes de qualquer tarefa.

## Estrutura

```
packages/dominio      núcleo: ficha da família, documentos, regras (sem dependências)
packages/aplicacao    casos de uso + portas (interfaces) + dublês de teste
packages/contratos    schemas Zod da API → docs/contratos/openapi.json
apps/api              adaptadores (HTTP do painel, webhook WhatsApp, saídas) + composição
apps/painel           painel do intermediário (React + Vite)
docs/                 arquitetura, contratos, ADRs
```
