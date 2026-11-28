# 0001 — Monorepo TypeScript com pnpm workspaces

**Status:** aceita (2026-11-28)

## Contexto

Duas frentes (webhook do WhatsApp/API e painel web) compartilham o mesmo modelo e os mesmos contratos.
O time é pequeno, trabalha com agentes de IA diferentes e precisa de uma base simples de configurar.

## Decisão

Um monorepo pnpm com `packages/` (dominio, aplicacao, contratos) e `apps/` (api, painel), tudo em
TypeScript estrito. API em Fastify, painel em React + Vite, testes em Vitest. Pacotes internos são
consumidos direto do código-fonte (sem build intermediário). TypeScript fixado em ^6 porque as
ferramentas de lint e de arquitetura ainda não suportam o 7.0.

## Consequências

Uma linguagem e um comando (`pnpm verificar`) para o time todo; contratos compartilhados por tipo.
Se um adaptador precisar de outra linguagem (ex.: processamento de áudio em Python), ele vira um serviço
separado atrás de uma porta, com novo ADR.
