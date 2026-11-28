# Registro de decisões

Append-only. Formato: `- AAAA-MM-DD — decisão — quem decidiu`. Decisões de arquitetura têm ADR em `docs/adr/`.

- 2026-11-28 — Repositório de código do projeto separado do repositório de pesquisa; escopo do MVP em `PROJETO.md` (MT, camadas 1 a 4, WhatsApp + painel) — fahgundin
- 2026-11-28 — Monorepo TypeScript (pnpm workspaces), arquitetura hexagonal, TDD e contratos Zod → OpenAPI (ADRs 0001 a 0004) — fahgundin
- 2026-11-28 — Toda mudança via issue → branch `<tipo>/<n>-<descricao>` → PR; `main` protegida, sem aprovação mínima obrigatória por enquanto — fahgundin
- 2026-11-28 — Nomes do domínio e dos casos de uso em português (linguagem ubíqua do problema); termos técnicos de biblioteca seguem em inglês — fahgundin
- 2026-11-28 — Login do intermediário volta ao MVP (#16), com visibilidade por instituição, trilha de acesso e logins de demonstração fictícios documentados no README (ADR 0005) — fahgundin
- 2026-11-28 — Persistência em PostgreSQL com `pg` e SQL à mão; ficha guardada como documento JSONB; mesma bateria de testes para memória e PostgreSQL, obrigatória no CI (ADR 0006) — fahgundin
- 2026-11-28 — WhatsApp pela Evolution API v2.3.8 (não oficial) no lugar da Cloud API; chip exclusivo e dados fictícios na demonstração — Cuasare
- 2026-11-28 — Painel de debug só para desenvolvimento (#32, pedido de simoisPRIME): app separado `apps/debug`, rotas `/debug` desligadas por padrão e inexistentes em produção, webhook com processamento compartilhado `processarWebhook` (ADR 0007) — fahgundin
- 2026-11-28 — Checagem de embargo do Ibama sobre base aberta carregada por comando e guardada em arquivo indexado (sem nome de pessoa), não no PostgreSQL; até o consentimento (#9) só roda acionada pelo intermediário, sem checagem automática ou em lote — fahgundin
- 2026-11-28 — Webhook do WhatsApp sempre responde 200 e isola a falha por mensagem, para a Meta não reenviar o lote e duplicar atendimentos; RISCO aceito: uma falha de infraestrutura (ex.: queda do banco) perde a mensagem, sem nova tentativa. O log registra `{ falhas, total }` por lote. Nova tentativa, fila e idempotência ficam para depois (#36) — fahgundin
- 2026-11-28 — Debug (#36, revisão do PR #34): liga só com `NODE_ENV` em `development`/`test`; com `DATABASE_URL` exige `DEBUG_PERMITIR_BANCO=sim`; só toca em fichas fictícias (`demo-*` e telefones `5565999990900..999`); acesso local confere `Host`, recusa proxy sem `DEBUG_TOKEN` e exige cabeçalho `x-produdoc-debug` nas mudanças. Complementa a ADR 0007, que não foi editada — fahgundin
- 2026-11-28 — Webhook da Evolution substitui o da Cloud API (contrato 2.0.0), com segredo em cabeçalho, fila em memória e envio com espera variável (ADR 0009); a fila e a idempotência (em memória) citadas como pendentes na #36 entram aqui, e o log por lote vira um aviso por mensagem perdida — Cuasare
- 2026-11-28 — Retorno do Sicredi incorporado ao escopo (#3): leads e dados cadastrais organizados para o intermediário, WhatsApp focado em áudio com devolutiva ao agricultor e plataforma de fichas familiares com checklist de pendências — fahgundin
- 2026-11-28 — Regulamentações e modelos de checklist são cadastrados na plataforma, e o checklist é próprio de cada ficha (#5, #25) — fahgundin
- 2026-11-28 — Agente de IA validador antes de o lead chegar ao intermediário: só valida e aponta, não altera dados nem orienta (#26). Exceção explícita à regra de "assistente de IA com resposta livre" fora do escopo, que foi reescrita em `PROJETO.md`; `AGENTS.md` (seção 1, item 4) passa a exigir IA só atrás de porta e com saída revisada por humano (transcrição e extração geram só rascunho) — fahgundin
- 2026-11-28 — Roteamento do lead (#27): depois da validação, vai direto para a instituição (ou intermediário) pela ordem convite (link ou QR code), intermediário citado pelo agricultor e localização (áudio, texto ou WhatsApp); sem nenhum, fica na fila geral — fahgundin
- 2026-11-28 — O MVP roda só com dados fictícios; login e visibilidade por instituição (#16) permanecem no MVP, conforme a linha anterior e o ADR 0005 — fahgundin
