# Registros de decisão de arquitetura (ADR)

Um arquivo por decisão: `NNNN-titulo-curto.md`, com **Contexto**, **Decisão**, **Consequências** e
**Status** (`proposta`, `aceita`, `substituída por NNNN`). ADRs não são editados depois de aceitos; uma
decisão nova substitui a antiga. Crie um ADR quando mudar camada, pacote, regra de dependência,
contrato incompatível ou tecnologia central.

| ADR                                                          | Decisão                                                                                                        |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| [0001](0001-monorepo-typescript.md)                          | Monorepo TypeScript com pnpm workspaces                                                                        |
| [0002](0002-arquitetura-hexagonal.md)                        | Arquitetura hexagonal verificada por ferramenta                                                                |
| [0003](0003-contratos-zod-openapi.md)                        | Contratos em Zod, OpenAPI gerado e versionado                                                                  |
| [0004](0004-tdd-e-cobertura.md)                              | TDD com dublês e cobertura mínima por camada                                                                   |
| [0005](0005-autenticacao-e-visibilidade.md)                  | Login do intermediário, visibilidade por instituição e trilha de acesso (contrato 1.0.0)                       |
| [0006](0006-postgresql-com-pg-e-sql.md)                      | PostgreSQL com `pg` e SQL à mão; ficha como documento JSONB                                                    |
| [0007](0007-painel-de-debug.md)                              | Painel de debug só para desenvolvimento (`apps/debug`, rotas `/debug`)                                         |
| [0008](0008-extracao-de-dados-do-relato.md)                  | Extração de dados do relato: porta, regras por padrão, Claude opcional, marca de revisão                       |
| [0009](0009-webhook-da-evolution-api.md)                     | Webhook e envio pela Evolution API (contrato 2.0.0)                                                            |
| [0010](0010-transcricao-local-faster-whisper.md)             | Transcrição local com faster-whisper (proposta)                                                                |
| [0011](0011-debug-em-porta-propria.md)                       | Debug em porta própria, só em loopback (contrato 2.4.0)                                                        |
| [0012](0012-validador-do-cadastro.md)                        | Validador do cadastro antes do lead: etapa `em-validacao`, regras por padrão, Claude opcional (contrato 2.5.0) |
| [0013](0013-caixas-de-entrada-e-saida-do-whatsapp.md)        | Caixas de entrada e de saída do WhatsApp: idempotência, novas tentativas e recuperação (contrato 2.7.0)        |
| [0014](0014-catalogo-de-requisitos-e-checklist-por-ficha.md) | Catálogo de requisitos e checklist por ficha                                                                   |
| [0015](0015-intencao-com-modelo-local.md)                    | Intenção do agricultor com modelo local, lista fechada e texto curado                                          |
| [0016](0016-atendimento-em-paralelo-por-telefone.md)         | Atendimento em paralelo, com uma fila por telefone                                                             |
| [0017](0017-intencao-com-tucano-2.md)                        | Tucano 2 3.7B no classificador de intenção (proposta)                                                          |
| [0018](0018-roteamento-do-lead.md)                           | Roteamento do lead para a instituição certa (proposta)                                                         |
