-- 0006 — unidades de atendimento onde a família resolve a pendência de um requisito (#55).
-- Mesmo desenho do catálogo: o objeto inteiro em `documento` (JSONB) e colunas derivadas só para
-- filtrar. Sem chave estrangeira para os requisitos: quem confere que existem é o caso de uso.

create table unidades_de_atendimento (
  id           text primary key,
  situacao     text not null,
  documento    jsonb not null,
  criada_em    timestamptz not null,
  atualizada_em timestamptz not null
);
create index unidades_por_situacao on unidades_de_atendimento (situacao);
create index unidades_por_servico on unidades_de_atendimento using gin ((documento -> 'servicos'));
