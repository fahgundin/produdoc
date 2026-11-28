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
- 2026-11-28 — Extração de dados do relato do agricultor: porta `ExtratorDeDados`, adaptador por regras como padrão e Claude (`claude-opus-5-5`, prompt versionado, limites de custo, sem CPF/telefone ao provedor) opcional com ANTHROPIC_API_KEY; campos de confiança baixa marcados `precisaRevisao` (ADR 0008, contrato 2.1.0) — fahgundin
- 2026-11-28 — Webhook do WhatsApp sempre responde 200 e isola a falha por mensagem, para a Meta não reenviar o lote e duplicar atendimentos; RISCO aceito: uma falha de infraestrutura (ex.: queda do banco) perde a mensagem, sem nova tentativa. O log registra `{ falhas, total }` por lote. Nova tentativa, fila e idempotência ficam para depois (#36) — fahgundin
- 2026-11-28 — Debug (#36, revisão do PR #34): liga só com `NODE_ENV` em `development`/`test`; com `DATABASE_URL` exige `DEBUG_PERMITIR_BANCO=sim`; só toca em fichas fictícias (`demo-*` e telefones `5565999990900..999`); acesso local confere `Host`, recusa proxy sem `DEBUG_TOKEN` e exige cabeçalho `x-produdoc-debug` nas mudanças. Complementa a ADR 0007, que não foi editada — fahgundin
- 2026-11-28 — Webhook da Evolution substitui o da Cloud API (contrato 2.0.0), com segredo em cabeçalho, fila em memória e envio com espera variável (ADR 0009); a fila e a idempotência (em memória) citadas como pendentes na #36 entram aqui, e o log por lote vira um aviso por mensagem perdida — Cuasare
- 2026-11-28 — Checagem de embargo do Ibama desligada por padrão (`EMBARGOS_CHECAGEM=sim` liga só para demonstração, só com ficha fictícia); quando o consentimento (#9) entrar, a checagem passa a exigir o consentimento do agricultor, inclusive `executarAutomatica` na trilha de acesso (#45) — fahgundin
- 2026-11-28 — Transcrição com o modelo `medium` na própria máquina (ADR 0010); áudio bruto apagado após 7 dias — Cuasare
- 2026-11-28 — Antes do consentimento, o áudio recebido pode ser transcrito na própria máquina só para entender SIM ou NÃO; nada é guardado e o arquivo é apagado em seguida (#9) — Cuasare
