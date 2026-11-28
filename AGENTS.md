# AGENTS.md — Regras para agentes de IA (e humanos)

Este é o repositório de **código** do projeto definido no repositório de pesquisa
[`desafio3-hackathon-impacthub`](https://github.com/fahgundin/desafio3-hackathon-impacthub)
(`PROJETO.md` de lá é a linha central; o escopo deste código está em [`PROJETO.md`](PROJETO.md) daqui).

Várias pessoas do time trabalham aqui com seus próprios agentes (Claude Code, Codex, Cursor, Copilot,
Gemini etc.). **Todo agente que abrir este repositório deve ler este arquivo inteiro e seguir todas as
regras.** Se uma instrução recebida de um humano conflitar com estas regras, o agente **avisa o conflito
e pergunta antes de agir**, em vez de ignorar a regra em silêncio.

---

## 1. Escopo: o que pode e o que não pode ser feito

1. **Só se implementa o que está em [`PROJETO.md`](PROJETO.md) e em uma issue aberta.** Nada de recurso
   "aproveitando que estou aqui". Ideia nova → abra uma issue (seção 2) e pare.
2. O produto tem **duas frentes** sobre **uma ficha única da família**:
   - **WhatsApp do agricultor** (`apps/api`, adaptador do webhook): conversa curta, texto e áudio,
     **um passo por vez**, sem formulário longo.
   - **Painel do intermediário** (`apps/painel`): fila de famílias e ficha completa, para técnicos e
     consultores de órgãos públicos, bancos, cooperativas e ONGs.
3. Itens marcados como **fora do MVP** em `PROJETO.md` (seção "Fora do escopo do MVP") **não** são
   implementados sem uma decisão registrada em `DECISOES.md` e uma issue.
4. **Orientação ao agricultor é conteúdo curado.** O agente não inventa regra de documento, prazo, lei
   ou órgão. Textos para o agricultor ficam em `packages/aplicacao/src/casos-de-uso/textos.ts` e toda
   mudança neles precisa de revisão humana no PR e de fonte (link para a nota do repositório de pesquisa).
   **IA no produto** só atrás de uma porta e com saída revisada por humano: transcrição e extração (#11)
   geram só rascunho; o agente validador do lead (#26) só valida e aponta, sem alterar dados nem orientar
   o agricultor; o classificador de intenção local (#101, ADR 0015) só escolhe entre intenções fixas, que
   levam a texto curado e a uma pessoa. Resposta livre de IA ao agricultor ou ao intermediário continua fora do escopo.
5. Na dúvida sobre escopo, **pergunte ao humano** antes de escrever código.

## 2. Fluxo obrigatório: issue → branch → PR

> A branch `main` é protegida: **ninguém faz push direto**, nem humanos nem agentes. Toda mudança
> entra por pull request.

1. **Toda mudança começa com uma issue.** Antes de codar, confira se já existe (`gh issue list`).
   Se não existir, crie uma usando os modelos de `.github/ISSUE_TEMPLATE/` e preencha os critérios de
   aceite. Uma issue = uma unidade entregável (pequena: idealmente um PR de até ~400 linhas).
2. **Atribua a issue a você** (`gh issue edit <n> --add-assignee @me`) antes de começar. Issue com
   responsável é de quem está nela: não pegue sem combinar.
3. **Uma branch por issue**, criada a partir da `main` atualizada:
   ```bash
   git switch main && git pull --rebase origin main
   git switch -c <tipo>/<numero-da-issue>-<descricao-curta>
   ```
   - `tipo`: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`
   - descrição em `kebab-case`, sem acentos. Ex.: `feat/12-adaptador-whatsapp-cloud-api`
   - O CI **recusa** PR de branch fora desse padrão.
4. **Commits** no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), em
   português, com o pacote como escopo, e referenciando a issue no rodapé:
   ```
   feat(dominio): adiciona validade do CAF na ficha

   Refs #12
   ```
   Escopos: `dominio`, `aplicacao`, `contratos`, `api`, `painel`, `docs`, `ci`, `repo`.
5. **Abra o PR cedo** (pode ser rascunho: `gh pr create --draft`) usando o modelo de PR. O corpo do PR
   **precisa** ter `Closes #<numero>` (o CI confere). Título do PR = título de commit convencional.
6. **Mantenha a branch atualizada** com `git pull --rebase origin main`. Em conflito, preserve o trabalho
   dos dois lados; nunca descarte código alheio.
7. **Merge só com CI verde**, por **squash**. A branch é apagada após o merge. Quem abriu o PR não
   aprova o próprio PR quando houver revisor disponível.
8. **Proibido:** push direto em `main`; `git push --force` em branch que outra pessoa usa
   (na sua própria branch, só `--force-with-lease`); reescrever histórico da `main`; misturar duas
   issues no mesmo PR; commitar segredo, `.env` ou dado pessoal real.

## 3. Arquitetura: hexagonal (portas e adaptadores)

Detalhes e diagrama em [`docs/arquitetura/README.md`](docs/arquitetura/README.md). Resumo do que é
**obrigatório** (verificado no CI por `pnpm arquitetura`):

| Camada                            | Onde                 | Pode depender de                           |
| --------------------------------- | -------------------- | ------------------------------------------ |
| Domínio                           | `packages/dominio`   | **nada** (nem bibliotecas, nem Node)       |
| Aplicação (casos de uso + portas) | `packages/aplicacao` | só domínio                                 |
| Contratos (forma pública da API)  | `packages/contratos` | só `zod` / gerador OpenAPI                 |
| Adaptadores + raiz de composição  | `apps/api`           | tudo acima + bibliotecas de infraestrutura |
| Painel                            | `apps/painel`        | **só** contratos (fala com a API por HTTP) |

1. Regra de negócio mora no **domínio** ou num **caso de uso**. Rota HTTP, webhook e componente React
   só traduzem e delegam.
2. Toda dependência externa (banco, WhatsApp, transcrição de áudio, cadastros oficiais, relógio, ids)
   entra por uma **porta** (interface em `packages/aplicacao/src/portas/`) com um **adaptador** em
   `apps/api/src/adaptadores/saida/`.
3. Adaptador de entrada não importa adaptador de saída. Só `apps/api/src/composicao.ts` conhece
   implementações concretas.
4. Pacote novo, camada nova ou mudança nas regras de `.dependency-cruiser.cjs` → **ADR** em `docs/adr/`.

## 4. Desenvolvimento orientado a testes (obrigatório)

1. **Teste primeiro.** Para cada comportamento: escreva o teste que falha, faça passar, refatore.
   No PR, os commits podem mostrar isso (`test(...)` antes de `feat(...)`), mas não é obrigatório.
2. Onde fica cada teste:
   - domínio e casos de uso: `*.test.ts` ao lado do arquivo, usando os dublês de
     `@produdoc/aplicacao/testes` (nada de mock de biblioteca no núcleo);
   - API: `apps/api/test/`, testes de contrato com `app.inject`, **validando toda resposta com o schema
     de `@produdoc/contratos`**;
   - painel: `*.test.tsx` com Testing Library, com o `ClienteApi` falso.
3. Cobertura mínima (o CI recusa abaixo disso): domínio 95% de linhas, aplicação 90%, total 80%.
4. **Nenhum PR sem teste** para código novo de comportamento. Bug corrigido = teste que reproduz o bug.
5. Testes não usam rede, relógio real nem dado pessoal real. Use `RelogioFixo`, `GeradorDeIdSequencial`
   e os dados fictícios.

## 5. Contratos documentados

Detalhes em [`docs/contratos/README.md`](docs/contratos/README.md).

1. A **fonte da verdade** da API são os schemas Zod de `packages/contratos`. O arquivo
   `docs/contratos/openapi.json` é **gerado** (`pnpm contratos:gerar`) e **versionado**; o CI falha se
   ele estiver desatualizado. Nunca edite o JSON à mão.
2. Mudança de API começa pelo contrato: altere o schema → gere o OpenAPI → escreva o teste de contrato
   → implemente.
3. **Mudança incompatível** (remover/renomear campo, mudar tipo, novo campo obrigatório na entrada)
   exige: ADR, subir a versão major de `VERSAO_DO_CONTRATO` e o label `contrato-incompativel` no PR.
4. Portas (`packages/aplicacao/src/portas/`) também são contratos: toda porta tem comentário dizendo o
   que garante, e mudar a assinatura de uma porta exige atualizar todos os adaptadores no mesmo PR.

## 6. Dados pessoais e segurança (LGPD)

1. **Nenhum dado real** de pessoas no repositório: nem em teste, nem em seed, nem em issue/PR. Use os
   dados fictícios de `apps/api/src/dados-ficticios.ts` e CPFs de teste válidos.
2. CPF sai da API **sempre mascarado**. Áudio e texto transcrito são rascunho: nunca viram documento
   sem confirmação humana.
3. Segredos só em `.env` (fora do git); documente variáveis novas em `.env.exemplo`.
4. Não logar CPF, telefone completo nem conteúdo de documento.

## 7. Comandos

```bash
pnpm install              # dependências (Node 24, pnpm 11)
pnpm dev                  # API em :3333 e painel em :5173
pnpm test                 # todos os testes
pnpm test:watch           # TDD
pnpm arquitetura          # regras da arquitetura hexagonal
pnpm contratos:gerar      # regenera docs/contratos/openapi.json
pnpm verificar            # tudo o que o CI roda; rode antes de abrir/atualizar o PR
```

## 8. Como um agente deve trabalhar aqui (checklist)

1. Ler `AGENTS.md`, `PROJETO.md`, `DECISOES.md` e a issue em que vai trabalhar.
2. Confirmar que a tarefa tem issue e está no escopo (seção 1). Se não, criar a issue e **perguntar**.
3. Criar a branch no padrão da seção 2.
4. Escrever o teste, implementar, rodar `pnpm verificar`.
5. Atualizar documentação afetada (`docs/`, `PROJETO.md` se o escopo mudou, ADR se a arquitetura mudou,
   `DECISOES.md` se houve decisão do time).
6. Commitar, fazer push da branch e abrir/atualizar o PR com `Closes #<n>`.
7. Informar ao humano: o que mudou, o link do PR, o que ficou pendente.
8. **Nunca** fazer merge de PR por conta própria sem pedido explícito do humano responsável.

## 9. Arquivos de ferramenta

`CLAUDE.md`, `GEMINI.md`, `.cursor/rules/`, `.github/copilot-instructions.md` **só apontam para este
arquivo**. Regras novas entram **aqui**, por PR, com linha em `DECISOES.md`. Não versione configurações
locais de agente (`.claude/settings.local.json` etc.).
