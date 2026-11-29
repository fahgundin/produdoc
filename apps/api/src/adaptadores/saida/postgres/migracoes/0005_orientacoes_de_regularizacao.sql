-- 0005 — orientações de regularização por requisito do catálogo (#54).
-- Mesmo desenho do catálogo: o objeto inteiro, com TODAS as versões, em `documento` (JSONB), e
-- colunas derivadas só para filtrar. Versão publicada nunca é reescrita: revisão abre versão nova.
-- Sem chave estrangeira, como os modelos: quem confere que o requisito existe é o caso de uso.

create table orientacoes_de_regularizacao (
  id            text primary key,
  requisito_id  text not null,
  documento     jsonb not null,
  criado_em     timestamptz not null,
  atualizado_em timestamptz not null
);
create index orientacoes_por_requisito on orientacoes_de_regularizacao (requisito_id);
