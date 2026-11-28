# Contratos

Há dois tipos de contrato no projeto, e os dois são documentados e testados.

## 1. Contrato HTTP (API ↔ painel, API ↔ Meta)

- **Fonte da verdade:** schemas Zod em [`packages/contratos/src`](../../packages/contratos/src).
- **Documento gerado:** [`openapi.json`](openapi.json) (OpenAPI 3.1), gerado por `pnpm contratos:gerar`.
  É versionado e **não se edita à mão**; o CI roda `pnpm contratos:verificar` e falha se estiver desatualizado.
- **Garantias por teste:**
  - `apps/api/test/api.test.ts` valida **toda resposta** da API com o schema do contrato;
  - o mesmo arquivo confere que os enums do contrato estão em sincronia com os do domínio;
  - o painel valida toda resposta recebida (`apps/painel/src/servicos/cliente-api.ts`): se a API sair
    do contrato, o painel mostra erro em vez de dado errado.
- **Versão:** `VERSAO_DO_CONTRATO` em `packages/contratos/src/openapi.ts` (semver).

### Rotas (v0.3.0)

| Método | Rota                             | Quem usa       | Descrição                                                          |
| ------ | -------------------------------- | -------------- | ------------------------------------------------------------------ |
| GET    | `/fichas?uf=&municipio=`         | painel         | fila priorizada                                                    |
| POST   | `/fichas`                        | painel         | cria ficha sem WhatsApp (201, 409 telefone repetido, 422 inválido) |
| GET    | `/fichas/{id}`                   | painel         | ficha completa (404)                                               |
| PUT    | `/fichas/{id}/documentos/{tipo}` | painel         | muda situação; avisa o agricultor se o próximo passo mudar         |
| GET    | `/webhooks/whatsapp`             | Meta           | verificação (`hub.challenge`)                                      |
| POST   | `/webhooks/whatsapp`             | Meta           | mensagens recebidas; responde sempre 200                           |
| GET    | `/saude`                         | infraestrutura | `{ ok: true }`                                                     |

Erros seguem sempre `{ "codigo": "...", "mensagem": "..." }`. Códigos estáveis: `FICHA_NAO_ENCONTRADA`,
`TELEFONE_JA_CADASTRADO`, `ENTRADA_INVALIDA`, `CPF_INVALIDO`, `TELEFONE_INVALIDO`, `NOME_INVALIDO`,
`UF_INVALIDA`, `OBSERVACAO_OBRIGATORIA`, `ERRO_INTERNO` e, dos dados cadastrais, `CAMPO_VAZIO`,
`CAMPO_CONFERIDO_PELO_INTERMEDIARIO`, `AREA_INVALIDA`, `RENDA_INVALIDA`, `TEXTO_VAZIO`,
`TIPO_DE_POSSE_INVALIDO`, `ATIVIDADES_VAZIAS`, `ATIVIDADE_INVALIDA`, `PARENTESCO_INVALIDO`,
`IDADE_INVALIDA`, `DATA_INVALIDA`, `MAIS_DE_UM_RESPONSAVEL` e, do acompanhamento,
`TRANSICAO_INVALIDA`, `MOTIVO_OBRIGATORIO`, `PENDENCIAS_ABERTAS`, `INSTITUICAO_OBRIGATORIA`,
`AUTOR_OBRIGATORIO`.

### Acompanhamento do cadastro

`FichaResumo` traz `etapa`, `instituicaoId` e `intermediarioId`; `FichaDetalhe` traz `eventos`, a linha do
tempo (`ficha-criada`, `etapa-alterada`, `ficha-atribuida`), do mais antigo ao mais novo.
Enquanto não houver login (#16, pós-MVP), `autor` vem no corpo; depois passa a ser o usuário da sessão.

### Dados cadastrais (`FichaDetalhe.dadosCadastrais`)

Campos: `comunidade`, `areaHectares`, `tipoDePosse`, `atividades`, `rendaAnualEstimada`, `membros`.
Só aparecem os já informados. Cada um tem `valor`, `origem` (`audio`, `texto`, `foto`, `intermediario`),
`confirmacao` (`rascunho`, `confirmado-pelo-agricultor`, `confirmado-pelo-intermediario`),
`registradoEm`, `confirmadoEm` e `historico` (versões anteriores, com `substituidoEm`).
Membros saem com `cpfMascarado`; o CPF aberto só é aceito na entrada.

**Dados pessoais:** CPF (do responsável e dos membros) só sai mascarado (`cpfMascarado`). Nunca acrescente CPF aberto a um contrato.

### Como mudar a API

1. Altere o schema em `packages/contratos`.
2. `pnpm contratos:gerar` e confira o diff do `openapi.json`.
3. Escreva/ajuste o teste de contrato em `apps/api/test` (ele deve falhar).
4. Implemente a rota/caso de uso até passar.
5. **Mudança compatível** (campo novo opcional na entrada, campo novo na saída, rota nova): sobe a minor.
   **Incompatível** (remover/renomear campo, mudar tipo, novo obrigatório na entrada): sobe a major,
   escreve ADR e coloca o label `contrato-incompativel` no PR.

## 2. Contratos internos (portas)

As interfaces em [`packages/aplicacao/src/portas`](../../packages/aplicacao/src/portas) são o contrato
entre o núcleo e a infraestrutura. Cada porta tem um comentário com o que garante.

| Porta                    | Garante                                                                                          | Adaptadores                      |
| ------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------- |
| `RepositorioDeFichas`    | salvar/buscar por id e telefone/listar com filtro; devolve cópias (sem referência compartilhada) | em memória (MVP)                 |
| `Mensageiro`             | envia texto a um telefone no formato `55DDDNÚMERO`                                               | console (dev), espião (teste)    |
| `Transcritor`            | devolve texto de um áudio; o resultado é **rascunho**                                            | indisponível (MVP), fixo (teste) |
| `Relogio`, `GeradorDeId` | tempo e ids injetáveis para testes determinísticos                                               | sistema/UUID, fixo/sequencial    |

Mudar a assinatura de uma porta exige atualizar todos os adaptadores e dublês no mesmo PR.
Para um adaptador novo, escreva testes que rodem a mesma bateria contra o dublê e contra o adaptador real.
