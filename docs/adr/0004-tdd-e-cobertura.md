# 0004 — TDD com dublês e cobertura mínima por camada

**Status:** aceita (2026-11-28)

## Contexto

A regra de negócio (ordem dos documentos, prioridade da fila, quando avisar o agricultor) afeta
diretamente a vida de quem pede crédito. Agentes de IA geram código rápido; testes são a rede de segurança.

## Decisão

Teste primeiro. Núcleo testado com dublês das portas (`@produdoc/aplicacao/testes`), sem mocks de
biblioteca. API testada por testes de contrato (`app.inject` + schema). Cobertura mínima no CI: domínio
95% das linhas, aplicação 90%, total 80%.

## Consequências

Toda feature chega com teste; bug corrigido chega com teste que o reproduz. Cobertura não substitui
revisão: teste sem asserção relevante deve ser recusado no PR.
