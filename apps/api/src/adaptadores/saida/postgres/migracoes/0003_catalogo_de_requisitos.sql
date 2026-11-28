-- 0002 — catálogo de requisitos e modelos de checklist.
-- Mesmo desenho das fichas: o objeto inteiro em `documento` (JSONB) e colunas derivadas só para
-- filtrar. O checklist de cada ficha NÃO mora aqui: é copiado para dentro do documento da ficha
-- (`fichas.documento -> 'checklist'`), então mudar o catálogo nunca altera uma ficha existente.

create table requisitos (
  id          text primary key,
  situacao    text not null,
  camada      smallint not null,
  documento   jsonb not null,
  criado_em   timestamptz not null,
  revisado_em timestamptz not null
);
create index requisitos_por_situacao_e_camada on requisitos (situacao, camada);

create table modelos_de_checklist (
  id          text primary key,
  situacao    text not null,
  uf          char(2) not null,
  documento   jsonb not null,
  criado_em   timestamptz not null,
  revisado_em timestamptz not null
);
create index modelos_por_uf_e_situacao on modelos_de_checklist (uf, situacao);
