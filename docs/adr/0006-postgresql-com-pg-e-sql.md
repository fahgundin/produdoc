# 0006 — PostgreSQL com o driver `pg` e SQL escrito à mão

**Status:** aceita (2026-11-28)

## Contexto

A #15 troca os repositórios em memória por persistência real. Precisamos de algo que o time inteiro
entenda, que rode no CI e que não prenda o domínio a um ORM. A ficha é um agregado com partes
aninhadas (documentos, dados cadastrais com histórico, eventos) que mudam a cada issue.

## Decisão

- **PostgreSQL 17** com o driver **`pg`** e SQL escrito à mão nos adaptadores. Sem ORM nem query builder.
- **Ficha como documento JSONB**, com colunas derivadas (`telefone` único, `uf`, `municipio`, `etapa`,
  `instituicao_id`) só para filtro e índice. Usuários e trilha em tabelas normais.
- **Migrations em SQL puro**, versionadas, aplicadas ao subir a API por um executor próprio com
  advisory lock (`migrar.ts`).
- **A mesma bateria de testes de contrato** roda contra a memória e o PostgreSQL; no CI o PostgreSQL é
  um serviço obrigatório.

## Alternativas consideradas

- **ORM (Prisma, TypeORM, Drizzle):** geração de código ou entidades acopladas ao banco, mais uma
  ferramenta para o time aprender, e o agregado viraria muitas tabelas e joins.
- **Tabelas normalizadas para documentos, dados e eventos:** consultas mais ricas, mas cada mudança no
  domínio exigiria migration e mapeamento. Fica para quando alguma consulta precisar, como relatórios
  por documento.

## Consequências

Evoluir a ficha não exige migration enquanto `restaurar` tolerar campos novos opcionais. Consultas
dentro do documento (por exemplo, "todas as fichas com CAR irregular") exigem índice JSONB ou coluna
derivada nova, via migration. Concorrência: a última escrita vence (sem controle otimista no MVP).
