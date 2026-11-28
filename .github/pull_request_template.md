<!-- Título do PR no padrão Conventional Commits: feat(api): descrição curta -->

Closes #<!-- número da issue (obrigatório; o CI confere) -->

## O que muda

-

## Como testar

-

## Checklist (AGENTS.md)

- [ ] A mudança está no escopo do `PROJETO.md` e da issue (nada além disso)
- [ ] Testes escritos primeiro / bug reproduzido em teste; `pnpm verificar` passa localmente
- [ ] Regra de negócio no domínio ou em caso de uso; dependência externa atrás de porta
- [ ] Contrato alterado? `pnpm contratos:gerar` rodado e `openapi.json` no PR (incompatível → ADR + label `contrato-incompativel`)
- [ ] Docs atualizadas (`docs/`, `PROJETO.md`, ADR, `DECISOES.md`) quando aplicável
- [ ] Nenhum dado pessoal real, segredo ou `.env` no diff
- [ ] Textos para o agricultor alterados? Fonte citada e revisão humana pedida

## Agente usado

<!-- ex.: claude-code, codex, cursor, copilot, gemini, humano -->
