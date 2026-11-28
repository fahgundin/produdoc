-- 0001 — fichas, usuários e trilha de acesso.
-- A ficha é um agregado: guardada inteira em `documento` (JSONB). As colunas ao lado existem
-- só para filtrar e indexar a fila; são sempre derivadas do documento ao salvar.

create table fichas (
  id             text primary key,
  telefone       text not null unique,
  uf             char(2) not null,
  municipio      text not null,
  etapa          text not null,
  instituicao_id text,
  documento      jsonb not null,
  criada_em      timestamptz not null,
  atualizada_em  timestamptz not null
);
create index fichas_por_uf_e_etapa on fichas (uf, etapa);
create index fichas_por_instituicao on fichas (instituicao_id);

create table usuarios (
  id             text primary key,
  nome           text not null,
  email          text not null unique,
  instituicao_id text not null,
  papel          text not null,
  senha_cifrada  text not null,
  ativo          boolean not null
);

-- Append-only. Sem chave estrangeira de propósito: a trilha sobrevive à exclusão da ficha (LGPD).
create table acessos_a_fichas (
  id         bigserial primary key,
  ficha_id   text not null,
  usuario_id text not null,
  acao       text not null,
  em         timestamptz not null
);
create index acessos_por_ficha on acessos_a_fichas (ficha_id, id);
