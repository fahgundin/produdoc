# 0002 — Arquitetura hexagonal verificada por ferramenta

**Status:** aceita (2026-11-28)

## Contexto

O MVP começa com repositório em memória, mensagens no console e sem transcrição. Tudo isso vai ser
trocado (PostgreSQL, WhatsApp Cloud API, serviço de voz, cadastros oficiais) sem que as regras mudem.
Várias pessoas e agentes vão mexer no código ao mesmo tempo, e regra de arquitetura só no papel se perde.

## Decisão

Portas e adaptadores: domínio puro → casos de uso com portas → adaptadores em `apps/api`, ligados só em
`composicao.ts`. O painel fala com a API apenas pelos contratos. As regras de dependência estão em
`.dependency-cruiser.cjs` e rodam no CI (`pnpm arquitetura`).

## Consequências

Trocar infraestrutura = escrever um adaptador novo. O núcleo é testável sem rede. Um pouco mais de
código de mapeamento (domínio ↔ contrato) em troca de independência entre as camadas.
