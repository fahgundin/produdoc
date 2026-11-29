# Produdoc

Ficha única da família agricultora para a **prontidão documental para o crédito rural**:
o agricultor é atendido pelo **WhatsApp** (texto e áudio, um passo por vez) e o intermediário
(técnico, consultor de banco, cooperativa, órgão público, ONG) trabalha num **painel**.

- Pesquisa que fundamenta o projeto: [desafio3-hackathon-impacthub](https://github.com/fahgundin/desafio3-hackathon-impacthub)
- Escopo do produto e do MVP: [PROJETO.md](PROJETO.md)
- Identidade visual: [Design System ProduDoc](docs/identidade-visual/ProduDoc_Design_System_AI.md) · [Logo transparente](docs/identidade-visual/logo-produdoc.png)
- **Regras de colaboração (humanos e agentes de IA): [AGENTS.md](AGENTS.md)**
- Arquitetura: [docs/arquitetura](docs/arquitetura/README.md) · Contratos: [docs/contratos](docs/contratos/README.md) · Persistência: [docs/persistencia.md](docs/persistencia.md) · Decisões: [docs/adr](docs/adr/) e [DECISOES.md](DECISOES.md)

## Demonstração

Com Docker, `docker compose up --build` sobe API, painel e PostgreSQL com dados fictícios de MT, sem
enviar WhatsApp. Roteiro em [docs/demo.md](docs/demo.md).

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

Sem `DATABASE_URL`, os dados ficam em memória; para guardar no PostgreSQL, veja
[docs/persistencia.md](docs/persistencia.md).

Para reiniciar tudo já com os dados salvos (precisa de Docker): `./scripts/reiniciar.sh`
(`--help` mostra as opções).

A API sobe com três famílias **fictícias** de MT e com os logins de demonstração abaixo. As mensagens que
iriam para o WhatsApp aparecem no log.

Para testar as frentes de ponta a ponta (conversa simulada, ficha, diagnóstico dos adaptadores), há um
**painel de debug só para desenvolvimento**: `DEBUG_PAINEL=sim` no `.env` e <http://127.0.0.1:5174> (a API de debug fica em outra porta, 127.0.0.1:3334).
Ver [docs/debug.md](docs/debug.md).

## Logins de demonstração

Contas **fictícias**, só para desenvolvimento e apresentação. Senha de todas: **`demo-produdoc`**.

| E-mail                            | Papel                        | Instituição           | O que vê                                                                     |
| --------------------------------- | ---------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| `tecnica@cooperativa-exemplo.org` | intermediário                | `cooperativa-exemplo` | fichas da cooperativa + leads da fila geral                                  |
| `gestora@cooperativa-exemplo.org` | administrador da instituição | `cooperativa-exemplo` | o mesmo, e ainda distribui fichas entre colegas e vê quem acessou cada ficha |
| `tecnico@empaer-exemplo.org`      | intermediário                | `empaer-exemplo`      | fichas da Empaer + leads da fila geral (não vê as da cooperativa)            |

- Definidas em [`apps/api/src/dados-ficticios.ts`](apps/api/src/dados-ficticios.ts). Em desenvolvimento, a tela de
  entrada do painel mostra atalhos para esses e-mails.
- **Nunca use essas contas com dados reais.** Fora da demonstração, suba com `DADOS_FICTICIOS=nao` e defina um
  `SESSAO_SEGREDO` próprio (ver `.env.exemplo`).

Entrar pela API:

```bash
curl -X POST localhost:3333/sessoes -H 'content-type: application/json' \
  -d '{"email":"tecnica@cooperativa-exemplo.org","senha":"demo-produdoc"}'
# use o "token" devolvido em: -H "authorization: Bearer <token>"
```

Simular uma mensagem de WhatsApp chegando (o segredo é o `EVOLUTION_WEBHOOK_SECRET` do `.env`):

```bash
curl -X POST localhost:3333/webhooks/whatsapp -H 'content-type: application/json' \
  -H 'x-webhook-secret: troque-me' -d '{
  "event":"messages.upsert","instance":"produdoc",
  "data":{"key":{"remoteJid":"556599990077@s.whatsapp.net","fromMe":false,"id":"w1"},
    "pushName":"Seu Zé","message":{"conversation":"oi"}}}'
```

O canal de WhatsApp usa a [Evolution API](https://github.com/evolution-foundation/evolution-api), que não é
a API oficial da Meta ([riscos e configuração](docs/integracoes/whatsapp.md)).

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
apps/debug            painel de debug, SÓ desenvolvimento (docs/debug.md)
docs/                 arquitetura, contratos, ADRs
```

## Landing page institucional

O site de apresentação está em [`landing-page/`](landing-page/README.md). Abra `landing-page/index.html`
no navegador ou execute `python3 -m http.server 4173 --directory landing-page`. O formulário de interesse
é externo e a demonstração usa dados fictícios.
