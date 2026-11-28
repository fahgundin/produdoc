# 0010 — Debug em porta própria, só em loopback

**Status:** aceita (2026-11-28). Complementa a [ADR 0007](0007-painel-de-debug.md), que não foi editada.

## Contexto

A revisão do PR #40 (issue #46) reproduziu que o debug ainda era alcançável pelo proxy do painel do
intermediário: com `Host: localhost`, `/api/debug/*` respondia 200 e, com `vite --host`, isso valia para
qualquer máquina da rede. Detectar proxy por `x-forwarded-*` não resolve (o proxy do Vite não os envia) e o
`Host` é controlado por quem pede. Além disso, com `DEBUG_TOKEN` o proxy do app de debug injetava o token em
toda requisição, o que dispensava a defesa contra CSRF.

## Decisão

- As rotas `/debug/*` **saem da API principal** e passam a ser servidas por um **segundo listener Fastify**,
  no mesmo processo, só em `127.0.0.1`, na porta `DEBUG_PORTA` (padrão 3334). A raiz de composição
  (`montarApp`) devolve `appDebug` e o `servidor.ts` o põe para escutar. Mesmas dependências, mesmos casos de
  uso e mesmo rastreador: nada de regra duplicada.
- O proxy do `apps/debug` aponta para a `DEBUG_PORTA`. O proxy do `apps/painel` continua na 3333 e, por isso,
  não alcança mais o debug (nenhuma alteração no painel).
- A API principal responde 404 em `/debug/*`; o listener de debug recusa `Host` não local, IP não local e
  repasse por proxy (defesa em profundidade).
- A regra de CSRF (`x-produdoc-debug: 1` ou `Origin` do app de debug em POST/PUT) vale também com
  `DEBUG_TOKEN`. O token não abre o debug pela rede: o listener é sempre loopback.
- Contrato 2.1.0 (compatível): OpenAPI descreve o 403 `DEBUG_SO_FICTICIO` e o cabeçalho `x-produdoc-debug`.

## Consequências

- Isolamento por rede, não por cabeçalho: o painel do intermediário (e o `vite --host` dele) não chega ao debug.
- Acesso remoto ao debug (ambiente compartilhado) passa a exigir túnel ou encaminhamento de porta; o
  `DEBUG_TOKEN` sozinho não basta.
- Quem sobe o app de debug com `--host` expõe a porta 3334 por ele; a documentação proíbe isso.
- Mais uma porta em uso em desenvolvimento (3334).
