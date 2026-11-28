# 0003 — Contratos em Zod, OpenAPI gerado e versionado

**Status:** aceita (2026-11-28)

## Contexto

API e painel evoluem em PRs diferentes, feitos por pessoas diferentes. A API também recebe payloads da
Meta, que mudam sem aviso. Precisamos de um contrato que valide em tempo de execução, gere tipos e gere
documentação legível.

## Decisão

Schemas Zod em `packages/contratos` são a fonte da verdade. Deles saem: tipos TypeScript (painel e API),
validação de entrada e saída, e `docs/contratos/openapi.json` (OpenAPI 3.1, gerado e versionado; o CI
falha se estiver desatualizado). Os enums do contrato duplicam os do domínio de propósito, e um teste
garante a sincronia. Payloads da Meta são validados com objetos "soltos" (campos extras ignorados).

## Consequências

Mudança de contrato fica visível no diff do PR. Mudança incompatível exige versão major e ADR.
