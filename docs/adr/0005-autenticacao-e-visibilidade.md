# 0005 — Login do intermediário, visibilidade por instituição e trilha de acesso

**Status:** aceita (2026-11-28)

## Contexto

O login tinha saído do MVP, mas o time decidiu trazê-lo de volta (#16): a plataforma reúne CPF,
situação do CAR, renda e relatos da família, e instituições diferentes (cooperativa, banco, Empaer)
não podem ver as fichas umas das outras. A análise crítica da pesquisa (fricção 5) já apontava esse
conflito de interesses.

## Decisão

- **Usuário** no domínio (`acesso/usuario.ts`), com papel `intermediario` ou
  `administrador-da-instituicao`. A senha só chega ao domínio já cifrada.
- **Portas** `RepositorioDeUsuarios`, `CifradorDeSenha`, `Sessoes` e `TrilhaDeAuditoria`.
  Adaptadores: scrypt com sal aleatório; sessão sem estado com token HMAC-SHA256 e validade de 8 h
  (`SESSAO_SEGREDO`); usuários e trilha em memória até a #15.
- **Ator** em todo caso de uso do painel. A regra de visibilidade (`podeVerFicha`) mora na aplicação:
  ficha de instituição → só ela; ficha sem instituição → todos, mas só depois de virar lead.
  Ficha invisível responde como inexistente (404).
- **Trilha de acesso** em toda leitura e escrita de ficha, consultável só pelo administrador.
- **Contrato 1.0.0** (incompatível): as rotas do painel exigem `Bearer`, e `autor` e `instituicaoId`
  saem do corpo de etapa e atribuição, porque vêm da sessão.
- **Logins de demonstração** fictícios em `dados-ficticios.ts`, documentados no README e desligáveis
  com `DADOS_FICTICIOS=nao`.

## Consequências

O painel precisa de login (tela nova). Sem revogação individual de sessão: desativar o usuário já a
derruba, porque cada requisição confere `ativo`. Ficam para depois: limite de tentativas de login,
troca e recuperação de senha, cadastro de usuários pela plataforma e persistência real (#15).
